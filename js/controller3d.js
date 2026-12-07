// A procedural 3D GameCube-style controller. Every colorable part is its own mesh,
// tagged with userData.part so clicks in the viewport map back to the builder's parts.
import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';
import { MarchingCubes } from '../vendor/MarchingCubes.js';
import { RoomEnvironment } from '../vendor/RoomEnvironment.js';

// Layout of the face, in model units (about 1 unit = 1 cm). x right, y up, z toward the viewer.
const POD = { x: 3.9, y: 0.95 };          // centers of the two big lobes (stick / A cluster)
const MOUND = { x: 1.95, y: -1.35 };      // lower lobes that hold the D-pad and C-stick
const A = { x: 3.95, y: 0.95 };
const STICK = { x: -3.9, y: 1.0 };

// ---------- signed distance helpers (used once to sculpt the body) ----------
const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const sdEllipsoid = (x, y, z, rx, ry, rz) => {
  const k0 = Math.hypot(x / rx, y / ry, z / rz);
  const k1 = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return (k0 * (k0 - 1)) / k1;
};
const sdRoundBox = (x, y, z, bx, by, bz, r) => {
  const qx = Math.abs(x) - bx + r, qy = Math.abs(y) - by + r, qz = Math.abs(z) - bz + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
};
const sdCapsule = (x, y, z, ax, ay, az, bx, by, bz, ra, rb) => {
  const px = x - ax, py = y - ay, pz = z - az;
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const h = Math.min(Math.max((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz), 0), 1);
  return Math.hypot(px - dx * h, py - dy * h, pz - dz * h) - (ra + (rb - ra) * h);
};

function bodySDF(x, y, z) {
  const ax = Math.abs(x); // the body is mirror-symmetric
  // center bridge, a little thinner than the pods
  let d = sdRoundBox(x, y - 1.15, z + 0.15, 2.7, 1.45, 1.15, 1.0);
  // big lobes around the main stick and the A cluster
  d = smin(d, sdEllipsoid(ax - POD.x, y - POD.y, z, 2.7, 2.6, 1.72), 0.9);
  // lower lobes for D-pad and C-stick
  d = smin(d, sdEllipsoid(ax - MOUND.x, y - MOUND.y, z + 0.05, 1.5, 1.4, 1.3), 0.9);
  // handles: fat, angled down, out and back toward the palms
  d = smin(d, sdCapsule(ax, y, z, POD.x + 0.55, POD.y - 1.2, -0.25, POD.x + 1.55, -3.75, -1.45, 1.7, 1.42), 1.1);
  return d;
}

function buildBodyGeometry() {
  const N = 112, HALF = 8; // grid resolution and world half-extent of the grid
  const mc = new MarchingCubes(N, new THREE.MeshBasicMaterial(), false, false, 260000);
  mc.isolation = 0;
  const f = mc.field, hs = N / 2;
  for (let k = 0; k < N; k++) {
    const z = ((k - hs) / hs) * HALF;
    for (let j = 0; j < N; j++) {
      const y = ((j - hs) / hs) * HALF;
      for (let i = 0; i < N; i++) {
        const x = ((i - hs) / hs) * HALF;
        f[k * N * N + j * N + i] = -bodySDF(x, y, z);
      }
    }
  }
  mc.update();
  const count = mc.count;
  const g = new THREE.BufferGeometry();
  const pos = mc.positionArray.slice(0, count * 3);
  for (let i = 0; i < pos.length; i++) pos[i] *= HALF;
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(mc.normalArray.slice(0, count * 3), 3));
  g.computeBoundingSphere();
  mc.geometry.dispose();
  return g;
}

// ---------- small part geometries ----------
function domedButton(r, h, dome = 0.25, seg = 48) {
  const pts = [new THREE.Vector2(0, h)];
  for (let i = 1; i <= 10; i++) {
    const t = i / 10;
    pts.push(new THREE.Vector2(r * Math.sin((t * Math.PI) / 2) * 0.96, h - dome * (1 - Math.cos((t * Math.PI) / 2))));
  }
  pts.push(new THREE.Vector2(r, h - dome - 0.04), new THREE.Vector2(r, 0), new THREE.Vector2(0, 0));
  const g = new THREE.LatheGeometry(pts.reverse(), seg); // bottom-to-top so faces point outward
  g.rotateX(Math.PI / 2); // lathe axis Y -> Z (button faces the viewer)
  return g;
}

function stickCap(r, h, ridged) {
  // concave top with a raised rim
  const pts = [new THREE.Vector2(0, h - 0.1)];
  for (let i = 1; i <= 8; i++) {
    const t = i / 8;
    pts.push(new THREE.Vector2(r * 0.82 * t, h - 0.1 + 0.1 * t * t));
  }
  pts.push(new THREE.Vector2(r * 0.95, h + 0.02), new THREE.Vector2(r, h - 0.06), new THREE.Vector2(r, 0.05), new THREE.Vector2(r * 0.4, 0), new THREE.Vector2(0, 0));
  const g = new THREE.LatheGeometry(pts.reverse(), 64);
  if (ridged) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), rad = Math.hypot(x, z);
      if (rad > r * 0.97 && p.getY(i) < h - 0.07 && p.getY(i) > 0.06) {
        const a = Math.atan2(z, x), bump = 1 + 0.03 * Math.cos(a * 24);
        p.setX(i, x * bump); p.setZ(i, z * bump);
      }
    }
    g.computeVertexNormals();
  }
  g.rotateX(Math.PI / 2);
  return g;
}

// C-stick: a small cap with a rounded nub, like the OEM part
function cStickCap(r, h) {
  const pts = [new THREE.Vector2(0, h + 0.12)];
  for (let i = 1; i <= 10; i++) {
    const t = i / 10;
    pts.push(new THREE.Vector2(r * 0.55 * Math.sin((t * Math.PI) / 2), h + 0.12 - 0.14 * (1 - Math.cos((t * Math.PI) / 2))));
  }
  pts.push(new THREE.Vector2(r * 0.9, h), new THREE.Vector2(r, h - 0.08), new THREE.Vector2(r, 0.05), new THREE.Vector2(0, 0));
  const g = new THREE.LatheGeometry(pts.reverse(), 48);
  g.rotateX(Math.PI / 2);
  return g;
}

// Octagon ring: the gate around a stick
function octagonRing(outer, inner, depth) {
  const oct = (r, rot) => {
    const pts = [];
    for (let i = 0; i < 8; i++) {
      const a = rot + (i * Math.PI) / 4;
      pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
    }
    return pts;
  };
  const shape = new THREE.Shape(oct(outer, Math.PI / 8));
  shape.holes.push(new THREE.Path(oct(inner, Math.PI / 8)));
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 3 });
  g.translate(0, 0, -depth);
  return g;
}

// Curved band (annular sector) extruded along z: the shape of the shoulder triggers and Z
function arcBand(cx, cy, r0, r1, a0, a1, depth, bevel = 0.22) {
  const s = new THREE.Shape();
  const A0 = THREE.MathUtils.degToRad(a0), A1 = THREE.MathUtils.degToRad(a1);
  s.absarc(cx, cy, r1, A0, A1, false);
  s.absarc(cx, cy, r0, A1, A0, true);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 5, curveSegments: 40 });
  g.translate(0, 0, -depth / 2);
  g.computeVertexNormals();
  return g;
}

function kidney(radius, tube, startDeg, arcDeg) {
  const g = new THREE.TorusGeometry(radius, tube, 24, 48, THREE.MathUtils.degToRad(arcDeg));
  const capA = new THREE.SphereGeometry(tube, 24, 16);
  const capB = capA.clone();
  const a1 = THREE.MathUtils.degToRad(arcDeg);
  capA.translate(radius, 0, 0);
  capB.translate(radius * Math.cos(a1), radius * Math.sin(a1), 0);
  const merged = mergeSimple([g, capA, capB]);
  merged.rotateZ(THREE.MathUtils.degToRad(startDeg));
  merged.scale(1, 1, 0.62);
  return merged;
}

// minimal geometry merge (non-indexed) so we avoid pulling in BufferGeometryUtils
function mergeSimple(geoms) {
  const parts = geoms.map((g) => (g.index ? g.toNonIndexed() : g));
  let total = 0;
  parts.forEach((g) => (total += g.attributes.position.count));
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3);
  let o = 0;
  parts.forEach((g) => {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    o += g.attributes.position.count;
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}

function braidTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 64);
  x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 6;
  for (let i = -64; i < 128; i += 16) {
    x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 64, 64); x.stroke();
    x.beginPath(); x.moveTo(i + 64, 0); x.lineTo(i, 64); x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(60, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function shadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

// ---------- materials ----------
export function makeMaterial(look, extra = {}) {
  const color = new THREE.Color(look.hex);
  const base = { color, ...extra };
  switch (look.finish) {
    case 'clear':
      return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.45, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide, depthWrite: false });
    case 'metal':
      return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.22, metalness: 0.9, clearcoat: 0.6, iridescence: 0.3 });
    case 'glow':
      return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.4, emissive: color, emissiveIntensity: 0.45 });
    default:
      return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.5, metalness: 0, clearcoat: 0.15, clearcoatRoughness: 0.5 });
  }
}

// ---------- the viewer ----------
export class ControllerViewer {
  constructor(container, { onPick, onHover } = {}) {
    this.container = container;
    this.onPick = onPick;
    this.onHover = onHover;
    this.parts = {}; // part id -> [meshes]
    this.looks = {};

    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }));
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.localClippingEnabled = true;
    container.appendChild(r.domElement);

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(r);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    const key = new THREE.DirectionalLight(0xffffff, 1.3);
    key.position.set(5, 8, 10);
    const rim = new THREE.DirectionalLight(0x9fa8ff, 0.9);
    rim.position.set(-8, 4, -9);
    this.scene.add(key, rim, new THREE.AmbientLight(0xffffff, 0.15));

    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
    this.camera.position.set(0, 4.5, 27);
    const c = (this.controls = new OrbitControls(this.camera, r.domElement));
    c.target.set(0, -0.2, 0);
    c.enableDamping = true;
    c.minDistance = 10;
    c.maxDistance = 40;
    c.enablePan = false;
    c.autoRotateSpeed = 1.4;

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.model = new THREE.Group();
    this.model.rotation.x = 0.12; // tilt the face slightly up, as a controller rests in the hands
    this.scene.add(this.model);
    this.build();

    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(17, 10), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -6.2;
    this.scene.add(shadow);

    this.hovered = null;
    this.downAt = null;
    const el = r.domElement;
    el.addEventListener('pointermove', (e) => this.handleMove(e));
    el.addEventListener('pointerdown', (e) => (this.downAt = [e.clientX, e.clientY]));
    el.addEventListener('pointerup', (e) => this.handleUp(e));
    el.addEventListener('pointerleave', () => this.setHover(null));
    c.addEventListener('start', () => this.cancelTween());

    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
    this.clock = new THREE.Clock();
    r.setAnimationLoop(() => this.tick());
  }

  addPart(part, mesh) {
    mesh.userData.part = part;
    this.model.add(mesh);
    (this.parts[part] ||= []).push(mesh);
    return mesh;
  }

  // -- scene construction --
  build() {
    const m = this.model;
    const body = buildBodyGeometry();

    // The sculpted body is drawn twice, clipped at z=0: the front half and the back half.
    // Clip planes are in world space, so they are rebuilt from the model's tilt each frame.
    this.clipFront = [new THREE.Plane()];
    this.clipBack = [new THREE.Plane()];
    const front = new THREE.Mesh(body, new THREE.MeshStandardMaterial());
    const back = new THREE.Mesh(body, new THREE.MeshStandardMaterial());
    front.renderOrder = back.renderOrder = 2;
    this.addPart('shellFront', front);
    this.addPart('shellBack', back);
    this.bodyMesh = front;

    const surf = (x, y) => this.surfaceZ(x, y);
    const place = (part, geom, x, y, zOff = 0) => {
      const mesh = new THREE.Mesh(geom, new THREE.MeshStandardMaterial());
      mesh.position.set(x, y, surf(x, y) + zOff);
      return this.addPart(part, mesh);
    };
    const dark = new THREE.MeshPhysicalMaterial({ color: 0x141419, roughness: 0.7 });
    const darkAt = (geom, x, y, zOff) => {
      const mesh = new THREE.Mesh(geom, dark);
      mesh.position.set(x, y, surf(x, y) + zOff);
      m.add(mesh);
      return mesh;
    };

    // --- right cluster: A, B, X, Y ---
    place('a', domedButton(0.88, 0.5, 0.16), A.x, A.y, -0.18);
    place('b', domedButton(0.5, 0.42, 0.1), A.x - 1.5, A.y - 1.0, -0.16);
    const xk = place('x', kidney(1.5, 0.36, -52, 88), A.x, A.y, 0);
    xk.position.z = surf(A.x + 1.4, A.y) - 0.1;
    const yk = place('y', kidney(1.5, 0.36, 72, 86), A.x, A.y, 0);
    yk.position.z = surf(A.x - 0.3, A.y + 1.45) - 0.08;
    place('start', domedButton(0.34, 0.3, 0.08), 0, 1.05, -0.14);

    // --- main stick: octagonal gate in the shell, dark well, gray cap ---
    place('gates', octagonRing(1.42, 1.1, 0.3), STICK.x, STICK.y, 0.12);
    darkAt(new THREE.CylinderGeometry(1.12, 1.12, 0.1, 8).rotateX(Math.PI / 2).rotateZ(Math.PI / 8), STICK.x, STICK.y, -0.12);
    darkAt(new THREE.CylinderGeometry(0.3, 0.34, 0.7, 20).rotateX(Math.PI / 2), STICK.x, STICK.y, 0.2);
    place('stick', stickCap(0.92, 0.38, true), STICK.x, STICK.y, 0.42);

    // --- C-stick on the right mound ---
    const C = { x: MOUND.x, y: MOUND.y };
    place('gates', octagonRing(0.98, 0.74, 0.26), C.x, C.y, 0.1);
    darkAt(new THREE.CylinderGeometry(0.76, 0.76, 0.1, 8).rotateX(Math.PI / 2).rotateZ(Math.PI / 8), C.x, C.y, -0.12);
    darkAt(new THREE.CylinderGeometry(0.2, 0.24, 0.6, 16).rotateX(Math.PI / 2), C.x, C.y, 0.15);
    place('cstick', cStickCap(0.56, 0.36), C.x, C.y, 0.36);

    // --- D-pad on the left mound, sitting in a round recess ---
    const D = { x: -MOUND.x, y: MOUND.y };
    darkAt(new THREE.CylinderGeometry(0.98, 0.98, 0.16, 40).rotateX(Math.PI / 2), D.x, D.y, -0.06);
    const armH = new RoundedBoxGeometry(1.55, 0.5, 0.36, 3, 0.1);
    const armV = new RoundedBoxGeometry(0.5, 1.55, 0.36, 3, 0.1);
    place('dpad', mergeSimple([armH, armV]), D.x, D.y, 0.06);

    // --- shoulders: L and R wrap the top-back edge of each pod, Z sits in front of R ---
    const L = new THREE.Mesh(arcBand(-POD.x, POD.y, 2.3, 2.85, 54, 150, 0.95, 0.26), new THREE.MeshStandardMaterial());
    L.position.z = -0.55;
    this.addPart('l', L);
    const R = new THREE.Mesh(arcBand(POD.x, POD.y, 2.3, 2.85, 30, 126, 0.95, 0.26), new THREE.MeshStandardMaterial());
    R.position.z = -0.55;
    this.addPart('r', R);
    const Z = new THREE.Mesh(arcBand(POD.x, POD.y, 2.42, 2.78, 52, 98, 0.4, 0.14), new THREE.MeshStandardMaterial());
    Z.position.z = 0.42;
    this.addPart('z', Z);
    // GC Ultimate has a second Z on the left
    const ZL = new THREE.Mesh(arcBand(-POD.x, POD.y, 2.42, 2.78, 82, 128, 0.4, 0.14), new THREE.MeshStandardMaterial());
    ZL.position.z = 0.42;
    ZL.visible = false;
    this.addPart('zl', ZL);

    // --- cable, built in setCable ---
    this.cableGroup = new THREE.Group();
    m.add(this.cableGroup);
    this.braid = braidTexture();

    // --- internals, only visible through a translucent shell ---
    this.internals = new THREE.Group();
    this.pcb = new THREE.Mesh(new RoundedBoxGeometry(8.2, 3.4, 0.12, 2, 0.05), new THREE.MeshStandardMaterial({ color: 0x1d6b3a, roughness: 0.5 }));
    this.pcb.position.set(0, 0.6, -0.3);
    const chip = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 0.18), new THREE.MeshStandardMaterial({ color: 0x111111 }));
    chip.position.set(0, 0.2, -0.16);
    this.rumbleMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.4, 24), new THREE.MeshStandardMaterial({ color: 0xb9bcc4, metalness: 0.8, roughness: 0.3 }));
    this.rumbleMotor.position.set(4.9, -2.3, -0.7);
    this.rumbleMotor.rotation.z = -0.3;
    const potMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.5 });
    const potL = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.1, 0.9), potMat);
    potL.position.set(STICK.x, STICK.y, 0.2);
    const potR = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 0.8), potMat);
    potR.position.set(C.x, C.y, 0.1);
    this.internals.add(this.pcb, chip, this.rumbleMotor, potL, potR);
    this.internals.visible = false;
    m.add(this.internals);
  }

  surfaceZ(x, y) {
    this.model.updateMatrixWorld(true);
    const inv = this.model.matrixWorld.clone().invert();
    const origin = new THREE.Vector3(x, y, 20).applyMatrix4(this.model.matrixWorld);
    const dir = new THREE.Vector3(0, 0, -1).transformDirection(this.model.matrixWorld);
    this.raycaster.set(origin, dir);
    const hit = this.raycaster.intersectObject(this.bodyMesh, false)[0];
    return hit ? hit.point.clone().applyMatrix4(inv).z : 1.5;
  }

  setCable(type, look) {
    const g = this.cableGroup;
    g.children.slice().forEach((ch) => { g.remove(ch); ch.geometry?.dispose(); });
    const pts = [
      new THREE.Vector3(0, 2.35, -0.55),
      new THREE.Vector3(0, 3.4, -1.1),
      new THREE.Vector3(0.3, 4.2, -2.6),
      new THREE.Vector3(1.4, 4.0, -4.6),
      new THREE.Vector3(3.6, 2.6, -6.2),
      new THREE.Vector3(6.2, 0.4, -7.2),
      new THREE.Vector3(8.5, -1.8, -9),
      new THREE.Vector3(10, -4.6, -10.5),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    const braided = type === 'braided' || type === 'usbc';
    const mat = makeMaterial(look.finish === 'clear' ? { ...look, finish: 'solid' } : look, braided ? { map: this.braid } : {});
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 160, braided ? 0.2 : 0.17, 14, false), mat);
    g.add(tube);
    tube.userData.part = 'cable';
    this.parts.cable = [tube];

    if (type === 'usbc') {
      const port = new THREE.Mesh(new RoundedBoxGeometry(0.95, 0.5, 0.42, 3, 0.12), new THREE.MeshStandardMaterial({ color: 0xcfd3da, metalness: 1, roughness: 0.25 }));
      port.position.set(0, 2.45, -0.55);
      port.rotation.x = -0.5;
      g.add(port);
    } else {
      const relief = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 0.9, 16), makeMaterial({ hex: '#222228', finish: 'solid' }));
      relief.position.set(0, 2.6, -0.7);
      relief.rotation.x = -0.45;
      g.add(relief);
    }
  }

  // -- applying a build --
  setLook(part, look) {
    const key = look.hex + look.finish;
    if (this.looks[part] === key) return;
    this.looks[part] = key;
    (this.parts[part] || []).forEach((mesh) => {
      const old = mesh.material;
      const extra = part === 'shellFront' ? { clippingPlanes: this.clipFront } : part === 'shellBack' ? { clippingPlanes: this.clipBack } : {};
      if (old.map) extra.map = old.map;
      mesh.material = makeMaterial(look, extra);
      old.dispose();
    });
  }

  // looks: part -> {hex, finish}; platform: 'oem' | 'gcu'; cable: 'plain' | 'braided' | 'usbc'; board: 'oem' | 'phob' | 'gcu'
  apply({ looks, platform = 'oem', cable = 'plain', board = 'oem' }) {
    const cableKey = cable + looks.cable.hex + looks.cable.finish;
    if (this.cableKey !== cableKey) {
      this.cableKey = cableKey;
      this.setCable(cable, looks.cable);
      delete this.looks.cable;
    }
    for (const [part, look] of Object.entries(looks)) if (part !== 'cable') this.setLook(part, look);
    this.parts.zl[0].visible = platform === 'gcu';
    const clear = looks.shellFront.finish === 'clear' || looks.shellBack.finish === 'clear';
    this.internals.visible = clear;
    this.pcb.material.color.set(board === 'phob' ? 0x2b1a4a : board === 'gcu' ? 0x15151a : 0x1d6b3a);
    this.rumbleMotor.visible = platform === 'oem';
  }

  flash(part) {
    this.flashPart = part;
    this.flashT = 0;
  }

  // -- camera presets --
  view(name) {
    const d = this.camera.position.distanceTo(this.controls.target);
    const dirs = {
      front: new THREE.Vector3(0, 0.15, 1),
      back: new THREE.Vector3(0, 0.2, -1),
      top: new THREE.Vector3(0, 1, 0.25),
      angle: new THREE.Vector3(-0.7, 0.5, 0.8),
    };
    const to = dirs[name].normalize().multiplyScalar(Math.max(d, 22)).add(this.controls.target);
    this.tween = { from: this.camera.position.clone(), to, t: 0 };
  }
  cancelTween() { this.tween = null; }
  setAutoRotate(on) { this.controls.autoRotate = on; }

  // -- picking --
  pick(e) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const targets = Object.values(this.parts).flat().filter((o) => o.visible);
    const hits = this.raycaster.intersectObjects(targets, false);
    const inv = this.model.matrixWorld.clone().invert();
    for (const h of hits) {
      const part = h.object.userData.part;
      // the two shell halves share one mesh, so split by which side of the seam was hit
      if (part === 'shellFront' || part === 'shellBack') return h.point.clone().applyMatrix4(inv).z >= 0 ? 'shellFront' : 'shellBack';
      return part;
    }
    return null;
  }
  handleMove(e) {
    if (e.buttons) return;
    this.setHover(this.pick(e), e);
  }
  setHover(part, e) {
    if (this.hovered !== part) {
      this.hovered = part;
      this.renderer.domElement.style.cursor = part ? 'pointer' : 'grab';
    }
    this.onHover?.(part, e);
  }
  handleUp(e) {
    if (!this.downAt) return;
    const moved = Math.hypot(e.clientX - this.downAt[0], e.clientY - this.downAt[1]);
    this.downAt = null;
    if (moved > 5) return;
    const part = this.pick(e);
    if (part) this.onPick?.(part);
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 1 ? 32 / Math.max(w / h, 0.55) : 32;
    this.camera.updateProjectionMatrix();
  }

  tick() {
    const dt = this.clock.getDelta();
    if (this.tween) {
      this.tween.t = Math.min(1, this.tween.t + dt * 2.2);
      const k = 1 - Math.pow(1 - this.tween.t, 3);
      this.camera.position.lerpVectors(this.tween.from, this.tween.to, k);
      if (this.tween.t >= 1) this.tween = null;
    }
    // seam clip planes follow the model's tilt
    this.model.updateMatrixWorld();
    const n = new THREE.Vector3(0, 0, 1).transformDirection(this.model.matrixWorld);
    const p = new THREE.Vector3().setFromMatrixPosition(this.model.matrixWorld);
    this.clipFront[0].setFromNormalAndCoplanarPoint(n, p);
    this.clipBack[0].setFromNormalAndCoplanarPoint(n.clone().negate(), p);

    if (this.flashPart) {
      this.flashT += dt;
      if (this.flashT > 0.7) this.flashPart = null;
    }
    for (const [part, meshes] of Object.entries(this.parts)) {
      let glow = part === this.hovered ? 0.12 : 0;
      if (part === this.flashPart) glow = Math.max(glow, 0.35 * Math.max(0, 1 - this.flashT / 0.7) * (0.5 + 0.5 * Math.cos(this.flashT * 18)));
      meshes.forEach((mesh) => {
        const mat = mesh.material;
        if (!mat.emissive) return;
        if (mat.userData.baseEmissive === undefined) mat.userData.baseEmissive = mat.emissiveIntensity;
        if (glow > 0 || mat.userData.glowing) {
          const glowing = mat.userData.baseEmissive > 0;
          mat.emissive.set(glowing ? mat.color : glow > 0 ? 0xffffff : 0x000000);
          mat.emissiveIntensity = mat.userData.baseEmissive + glow;
          mat.userData.glowing = glow > 0;
        }
      });
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
