// A procedural 3D GameCube-style controller. Every colorable part is its own mesh,
// tagged with userData.part so clicks in the viewport map back to catalog slots.
import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';
import { MarchingCubes } from '../vendor/MarchingCubes.js';
import { RoomEnvironment } from '../vendor/RoomEnvironment.js';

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
  let d = sdRoundBox(x, y - 0.95, z + 0.05, 3.1, 2.15, 1.2, 0.95);
  d = smin(d, sdEllipsoid(ax - 3.75, y - 0.8, z, 2.6, 2.5, 1.65), 1.1);
  d = smin(d, sdCapsule(ax, y, z, 4.2, 0.1, -0.15, 5.25, -3.35, -0.6, 1.6, 1.3), 1.3);
  // slim the middle a little so the start button sits in a valley
  d += 0.12 * Math.exp(-(x * x) / 1.5) * Math.max(0, 1 - Math.abs(y - 0.6) / 3);
  return d;
}

function buildBodyGeometry() {
  const N = 110, HALF = 8; // grid resolution and world half-extent of the grid
  const mc = new MarchingCubes(N, new THREE.MeshBasicMaterial(), false, false, 250000);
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
  const pts = [new THREE.Vector2(0, h - 0.08)];
  for (let i = 1; i <= 8; i++) {
    const t = i / 8;
    pts.push(new THREE.Vector2(r * 0.82 * t, h - 0.08 + 0.08 * t * t));
  }
  pts.push(new THREE.Vector2(r * 0.95, h + 0.02), new THREE.Vector2(r, h - 0.06), new THREE.Vector2(r, 0.05), new THREE.Vector2(r * 0.4, 0), new THREE.Vector2(0, 0));
  const g = new THREE.LatheGeometry(pts.reverse(), ridged ? 40 : 48);
  if (ridged) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), rad = Math.hypot(x, z);
      if (rad > r * 0.97 && p.getY(i) < h - 0.07 && p.getY(i) > 0.06) {
        const a = Math.atan2(z, x), bump = 1 + 0.035 * Math.cos(a * 20);
        p.setX(i, x * bump); p.setZ(i, z * bump);
      }
    }
    g.computeVertexNormals();
  }
  g.rotateX(Math.PI / 2);
  return g;
}

function kidney(radius, tube, startDeg, arcDeg) {
  const g = new THREE.TorusGeometry(radius, tube, 20, 40, THREE.MathUtils.degToRad(arcDeg));
  // round the ends with spheres so the button looks molded
  const capA = new THREE.SphereGeometry(tube, 20, 14);
  const capB = capA.clone();
  const a1 = THREE.MathUtils.degToRad(arcDeg);
  capA.translate(radius, 0, 0);
  capB.translate(radius * Math.cos(a1), radius * Math.sin(a1), 0);
  const merged = mergeSimple([g, capA, capB]);
  merged.rotateZ(THREE.MathUtils.degToRad(startDeg));
  merged.scale(1, 1, 0.75);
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
  // look: { hex, finish }
  const color = new THREE.Color(look.hex);
  const base = { color, ...extra };
  switch (look.finish) {
    case 'clear':
      return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.42, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide, depthWrite: false });
    case 'metal':
      return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.22, metalness: 1, clearcoat: 0.6 });
    case 'glow':
      return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.4, emissive: color, emissiveIntensity: 0.45 });
    default:
      return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.42, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.4 });
  }
}

// ---------- the viewer ----------
export class ControllerViewer {
  constructor(container, { onPick, onHover } = {}) {
    this.container = container;
    this.onPick = onPick;
    this.onHover = onHover;
    this.parts = {}; // slotId -> [meshes]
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
    this.camera.position.set(0, 2.5, 27);
    const c = (this.controls = new OrbitControls(this.camera, r.domElement));
    c.target.set(0, 0.6, 0);
    c.enableDamping = true;
    c.minDistance = 10;
    c.maxDistance = 38;
    c.enablePan = false;
    c.autoRotateSpeed = 1.4;

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.model = new THREE.Group();
    this.scene.add(this.model);
    this.build();

    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(16, 9), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -5.2;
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

  // -- scene construction --
  build() {
    const m = this.model;
    const body = buildBodyGeometry();
    this.bodyGeom = body;

    // Same sculpted body drawn twice, clipped at z=0: the front half and the back half.
    this.clipFront = [new THREE.Plane(new THREE.Vector3(0, 0, 1), 0)];
    this.clipBack = [new THREE.Plane(new THREE.Vector3(0, 0, -1), 0)];
    const front = new THREE.Mesh(body, new THREE.MeshStandardMaterial());
    const back = new THREE.Mesh(body, new THREE.MeshStandardMaterial());
    front.userData.part = 'shellFront';
    back.userData.part = 'shellBack';
    front.renderOrder = back.renderOrder = 2;
    m.add(front, back);
    this.parts.shellFront = [front];
    this.parts.shellBack = [back];
    this.shellMeshes = [front, back];

    const surf = (x, y) => this.surfaceZ(front, x, y);
    const add = (part, geom, x, y, zOff = 0, rot) => {
      const mesh = new THREE.Mesh(geom, new THREE.MeshStandardMaterial());
      mesh.position.set(x, y, surf(x, y) + zOff);
      if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
      mesh.userData.part = part;
      m.add(mesh);
      (this.parts[part] ||= []).push(mesh);
      return mesh;
    };

    // dark plastic bits that are not customizable
    const dark = new THREE.MeshPhysicalMaterial({ color: 0x15151b, roughness: 0.6 });
    const darkAt = (geom, x, y, zOff) => {
      const mesh = new THREE.Mesh(geom, dark);
      mesh.position.set(x, y, surf(x, y) + zOff);
      m.add(mesh);
      return mesh;
    };

    // Face buttons: right lobe
    const A = { x: 3.65, y: 0.95 };
    add('a', domedButton(0.82, 0.42, 0.14), A.x, A.y, -0.12);
    add('b', domedButton(0.48, 0.38, 0.1), A.x - 1.45, A.y - 0.95, -0.12);
    add('x', kidney(1.42, 0.33, -62, 92), A.x, A.y, -0.05).position.set(A.x, A.y, surf(A.x + 1.1, A.y) - 0.02);
    add('y', kidney(1.42, 0.33, 92, 80), A.x, A.y, -0.05).position.set(A.x, A.y, surf(A.x - 0.2, A.y + 1.35) - 0.02);
    add('start', domedButton(0.32, 0.3, 0.08), 0, 0.95, -0.1);

    // Control stick: left lobe
    const S = { x: -3.7, y: 1.0 };
    darkAt(new THREE.CylinderGeometry(1.15, 1.15, 0.3, 8).rotateX(Math.PI / 2).rotateZ(Math.PI / 8), S.x, S.y, -0.12);
    darkAt(new THREE.CylinderGeometry(0.28, 0.32, 0.9, 20).rotateX(Math.PI / 2), S.x, S.y, 0.3);
    add('stick', stickCap(0.85, 0.36, true), S.x, S.y, 0.58);

    // C-stick: lower right
    const C = { x: 1.95, y: -1.75 };
    darkAt(new THREE.CylinderGeometry(0.85, 0.85, 0.3, 8).rotateX(Math.PI / 2).rotateZ(Math.PI / 8), C.x, C.y, -0.14);
    darkAt(new THREE.CylinderGeometry(0.18, 0.22, 0.8, 16).rotateX(Math.PI / 2), C.x, C.y, 0.25);
    add('cstick', stickCap(0.5, 0.42, false), C.x, C.y, 0.5);

    // D-pad: lower left
    const D = { x: -1.95, y: -1.75 };
    darkAt(new THREE.CylinderGeometry(0.98, 0.98, 0.2, 32).rotateX(Math.PI / 2), D.x, D.y, -0.1);
    const armH = new RoundedBoxGeometry(1.5, 0.48, 0.32, 3, 0.08);
    const armV = new RoundedBoxGeometry(0.48, 1.5, 0.32, 3, 0.08);
    add('dpad', mergeSimple([armH, armV]), D.x, D.y, 0.05);

    // Shoulder triggers and Z
    const tilt = 0.2;
    const L = new THREE.Mesh(new RoundedBoxGeometry(2.5, 0.95, 2.0, 4, 0.4), new THREE.MeshStandardMaterial());
    L.position.set(-3.8, 3.2, -0.45); L.rotation.z = tilt;
    L.userData.part = 'l';
    const R = new THREE.Mesh(L.geometry, new THREE.MeshStandardMaterial());
    R.position.set(3.8, 3.2, -0.45); R.rotation.z = -tilt;
    R.userData.part = 'r';
    const Z = new THREE.Mesh(new RoundedBoxGeometry(2.0, 0.55, 0.85, 4, 0.22), new THREE.MeshStandardMaterial());
    Z.position.set(3.75, 3.28, 0.95); Z.rotation.z = -tilt;
    Z.userData.part = 'z';
    m.add(L, R, Z);
    this.parts.l = [L]; this.parts.r = [R]; this.parts.z = [Z];

    // Cable and its strain relief / USB-C port
    this.cableGroup = new THREE.Group();
    m.add(this.cableGroup);
    this.braid = braidTexture();

    // Internals, only visible through a translucent shell
    this.internals = new THREE.Group();
    const pcb = new THREE.Mesh(new RoundedBoxGeometry(7.4, 3.6, 0.12, 2, 0.05), new THREE.MeshStandardMaterial({ color: 0x1d6b3a, roughness: 0.5 }));
    pcb.position.set(0, 1.0, -0.25);
    this.pcb = pcb;
    const chip = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 0.18), new THREE.MeshStandardMaterial({ color: 0x111111 }));
    chip.position.set(0, 0.4, -0.12);
    this.rumbleMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.4, 24), new THREE.MeshStandardMaterial({ color: 0xb9bcc4, metalness: 0.8, roughness: 0.3 }));
    this.rumbleMotor.position.set(4.7, -2.2, -0.3);
    this.rumbleMotor.rotation.z = -0.3;
    const potMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.5 });
    const potL = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.0, 0.8), potMat);
    potL.position.set(-3.7, 1.0, 0.25);
    const potR = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 0.7), potMat);
    potR.position.set(1.95, -1.75, 0.15);
    this.internals.add(pcb, chip, this.rumbleMotor, potL, potR);
    this.internals.visible = false;
    m.add(this.internals);
  }

  surfaceZ(mesh, x, y) {
    this.raycaster.set(new THREE.Vector3(x, y, 20), new THREE.Vector3(0, 0, -1));
    const hit = this.raycaster.intersectObject(mesh, false)[0];
    return hit ? hit.point.z : 1.5;
  }

  buildCable(type, look) {
    const g = this.cableGroup;
    g.children.slice().forEach((ch) => { g.remove(ch); ch.geometry?.dispose(); });
    const long = type === 'long';
    const pts = [
      new THREE.Vector3(0, 3.05, -0.75),
      new THREE.Vector3(0, 3.9, -1.2),
      new THREE.Vector3(0.4, 4.5, -2.6),
      new THREE.Vector3(1.6, 4.2, -4.6),
      new THREE.Vector3(3.8, 2.6, -6.2),
      new THREE.Vector3(long ? 7.5 : 6.2, 0.4, -7.2),
      new THREE.Vector3(long ? 11 : 8.5, -1.8, -9),
      new THREE.Vector3(long ? 13 : 10, -4.6, -10.5),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    const thick = type === 'braided' || type === 'usbc' ? 0.2 : 0.17;
    const mat = makeMaterial(look.finish === 'clear' ? { ...look, finish: 'solid' } : look,
      type === 'braided' || type === 'usbc' ? { map: this.braid } : {});
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 160, thick, 14, false), mat);
    tube.userData.part = 'cable';
    g.add(tube);
    this.parts.cable = [tube];

    if (type === 'usbc') {
      const port = new THREE.Mesh(new RoundedBoxGeometry(0.95, 0.5, 0.4, 3, 0.12), new THREE.MeshStandardMaterial({ color: 0xcfd3da, metalness: 1, roughness: 0.25 }));
      port.position.set(0, 3.12, -0.75);
      port.rotation.x = -0.5;
      g.add(port);
    } else {
      const relief = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.9, 16), makeMaterial({ hex: '#22222a', finish: 'solid' }));
      relief.position.set(0, 3.3, -0.85);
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

  apply({ looks, cable, cableLook, mods }) {
    const cableKey = cable + cableLook.hex + cableLook.finish;
    if (this.cableKey !== cableKey) {
      this.cableKey = cableKey;
      this.buildCable(cable, cableLook);
      delete this.looks.cable;
    }
    for (const [part, look] of Object.entries(looks)) if (part !== 'cable') this.setLook(part, look);
    const clear = looks.shellFront.finish === 'clear' || looks.shellBack.finish === 'clear';
    this.internals.visible = clear;
    this.pcb.material.color.set(mods.has('phob') ? 0x2b1a4a : 0x1d6b3a);
    this.rumbleMotor.visible = !mods.has('rumble');
  }

  // -- highlight / pulse a part when chosen from the panel --
  flash(part) {
    this.flashPart = part;
    this.flashT = 0;
  }

  // -- camera presets --
  view(name) {
    const d = this.camera.position.distanceTo(this.controls.target);
    const dirs = {
      front: new THREE.Vector3(0, 0.12, 1),
      back: new THREE.Vector3(0, 0.15, -1),
      top: new THREE.Vector3(0, 1, 0.35),
      angle: new THREE.Vector3(-0.7, 0.45, 0.8),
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
    for (const h of hits) {
      const part = h.object.userData.part;
      // the two shell halves share one mesh shape, so split by which side of the seam was hit
      if (part === 'shellFront' || part === 'shellBack') return h.point.z >= 0 ? 'shellFront' : 'shellBack';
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
    // keep the whole controller in frame on narrow screens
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
    // hover + flash glow
    if (this.flashPart) {
      this.flashT += dt;
      if (this.flashT > 0.7) this.flashPart = null;
    }
    for (const [part, meshes] of Object.entries(this.parts)) {
      let glow = part === this.hovered ? 0.12 : 0;
      if (part === this.flashPart) {
        glow = Math.max(glow, 0.35 * Math.max(0, 1 - this.flashT / 0.7) * (0.5 + 0.5 * Math.cos(this.flashT * 18)));
      }
      meshes.forEach((mesh) => {
        const mat = mesh.material;
        if (!mat.emissive) return;
        if (mat.userData.baseEmissive === undefined) mat.userData.baseEmissive = mat.emissiveIntensity;
        if (glow > 0 || mat.userData.glowing) {
          if (glow > 0) {
            mat.emissive.set(mat.userData.baseEmissive > 0 ? mat.color : 0xffffff);
            mat.emissiveIntensity = mat.userData.baseEmissive + glow;
          } else {
            mat.emissive.set(mat.userData.baseEmissive > 0 ? mat.color : 0x000000);
            mat.emissiveIntensity = mat.userData.baseEmissive;
          }
          mat.userData.glowing = glow > 0;
        }
      });
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
