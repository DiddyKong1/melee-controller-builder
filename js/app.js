import { SWATCHES, FINISHES, COLOR_SLOTS, BASES, CABLES, MODS, EXTRAS, TABS, PRESETS, CURRENCY } from './catalog.js';
import { ControllerViewer } from './controller3d.js';

const $ = (sel, el = document) => el.querySelector(sel);
const money = (n) => new Intl.NumberFormat('en-US', { style: 'currency', currency: CURRENCY, maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const swatchById = Object.fromEntries(SWATCHES.map((s) => [s.id, s]));
const slotById = Object.fromEntries(COLOR_SLOTS.map((s) => [s.id, s]));
const modById = Object.fromEntries(MODS.map((m) => [m.id, m]));
const STORE_KEY = 'controller-forge-build-v1';

// ---------------- state ----------------
const blank = () => ({ name: '', base: 'byo', colors: {}, cable: 'stock', mods: new Set(), extras: new Set() });
let state = blank();
let ui = { tab: 'shell', openSlot: 'shellFront' };

function serialize(s = state) {
  return { n: s.name, b: s.base, c: s.colors, cb: s.cable, m: [...s.mods], e: [...s.extras] };
}
function deserialize(o) {
  const s = blank();
  if (!o || typeof o !== 'object') return s;
  if (typeof o.n === 'string') s.name = o.n.slice(0, 40);
  if (BASES.some((b) => b.id === o.b)) s.base = o.b;
  if (CABLES.some((c) => c.id === o.cb)) s.cable = o.cb;
  for (const [slot, sw] of Object.entries(o.c || {})) if (slotById[slot] && swatchById[sw]) s.colors[slot] = sw;
  (o.m || []).forEach((id) => modById[id] && s.mods.add(id));
  (o.e || []).forEach((id) => EXTRAS.some((x) => x.id === id) && s.extras.add(id));
  return s;
}
const encode = (o) => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const decode = (str) => JSON.parse(decodeURIComponent(escape(atob(str.replace(/-/g, '+').replace(/_/g, '/')))));

function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(serialize())); } catch { /* private mode */ }
}
function load() {
  const m = location.hash.match(/b=([\w-]+)/);
  if (m) {
    try { return deserialize(decode(m[1])); } catch { /* bad link, fall through */ }
  }
  try { return deserialize(JSON.parse(localStorage.getItem(STORE_KEY))); } catch { return blank(); }
}

// ---------------- pricing ----------------
function lookFor(slotId) {
  const sw = swatchById[state.colors[slotId]];
  return sw ? { hex: sw.hex, finish: sw.finish } : { hex: slotById[slotId].stock.hex, finish: 'solid' };
}
const priceFor = (slot, sw) => (sw ? slot.prices[sw.finish] : 0);
const cableIsCustom = () => state.cable !== 'stock';

function cartLines() {
  const lines = [];
  const base = BASES.find((b) => b.id === state.base);
  lines.push({ key: 'base', tab: 'base', cat: 'Controller', name: base.name, price: base.price, fixed: true });
  for (const slot of COLOR_SLOTS) {
    const sw = swatchById[state.colors[slot.id]];
    if (!sw) continue;
    if (slot.needsCustomCable && !cableIsCustom()) continue;
    lines.push({
      key: 'color:' + slot.id, tab: slot.group, slot: slot.id, cat: slot.label,
      name: sw.name, tag: FINISHES[sw.finish], hex: sw.hex,
      price: priceFor(slot, sw), included: slot.needsCustomCable,
    });
  }
  const cable = CABLES.find((c) => c.id === state.cable);
  if (cable.price) lines.push({ key: 'cable', tab: 'cable', cat: 'Cable', name: cable.name, price: cable.price });
  for (const mod of MODS) if (state.mods.has(mod.id)) lines.push({ key: 'mod:' + mod.id, tab: 'mods', cat: 'Mod', name: mod.name, price: mod.price });
  for (const x of EXTRAS) if (state.extras.has(x.id)) lines.push({ key: 'extra:' + x.id, tab: 'extras', cat: 'Extra', name: x.name, price: x.price });
  return lines;
}
const total = () => cartLines().reduce((s, l) => s + l.price, 0);

// ---------------- mutations ----------------
function setColor(slotId, swId) {
  if (swId === 'stock') delete state.colors[slotId];
  else state.colors[slotId] = swId;
  viewer?.flash(slotId);
  commit();
}
function toggleMod(id) {
  const mod = modById[id];
  const notes = [];
  if (state.mods.has(id)) {
    state.mods.delete(id);
    // drop anything that needed it
    for (const other of MODS) if (other.requires?.includes(id) && state.mods.delete(other.id)) notes.push(`Removed ${other.name} (needs ${mod.name})`);
  } else {
    state.mods.add(id);
    for (const req of mod.requires || []) if (!state.mods.has(req)) { state.mods.add(req); notes.push(`Added ${modById[req].name}, which ${mod.name} needs`); }
    for (const c of mod.conflicts || []) if (state.mods.delete(c)) notes.push(`Removed ${modById[c].name}: it does not go with ${mod.name}`);
  }
  notes.forEach(toast);
  commit();
}
function removeLine(key) {
  const [kind, id] = key.split(':');
  if (kind === 'color') setColor(id, 'stock');
  else if (kind === 'mod') toggleMod(id);
  else if (kind === 'extra') { state.extras.delete(id); commit(); }
  else if (kind === 'cable') { state.cable = 'stock'; commit(); }
}
function applyPreset(id) {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) return;
  const b = p.build;
  state = deserialize({ n: p.id === 'stock' ? '' : p.name, b: b.base || 'byo', c: b.colors || {}, cb: b.cable || 'stock', m: b.mods || [], e: b.extras || [] });
  $('#buildName').value = state.name;
  toast(`Loaded “${p.name}”`);
  commit();
}

function commit() {
  save();
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  render();
}

// ---------------- rendering ----------------
function renderTabs() {
  $('#tabs').innerHTML = TABS.map((t) => {
    const n = countForTab(t.id);
    return `<button role="tab" class="tab${ui.tab === t.id ? ' active' : ''}" data-tab="${t.id}" aria-selected="${ui.tab === t.id}">${t.label}${n ? `<span class="badge">${n}</span>` : ''}</button>`;
  }).join('');
}
function countForTab(tab) {
  return cartLines().filter((l) => l.tab === tab && !l.fixed).length + (tab === 'base' && state.base !== 'byo' ? 1 : 0);
}

function slotRow(slot) {
  const sw = swatchById[state.colors[slot.id]];
  const open = ui.openSlot === slot.id;
  const disabled = slot.needsCustomCable && !cableIsCustom();
  const look = lookFor(slot.id);
  const price = disabled ? '' : sw ? (slot.needsCustomCable ? 'included' : money(priceFor(slot, sw))) : 'stock';
  let body = '';
  if (open && !disabled) {
    const groups = Object.keys(FINISHES).map((f) => {
      const items = SWATCHES.filter((s) => s.finish === f);
      const tierPrice = slot.needsCustomCable ? '' : `<span>+${money(slot.prices[f])}</span>`;
      return `<div class="finish-group"><div class="finish-head">${FINISHES[f]} ${tierPrice}</div><div class="swatches">${items.map((s) =>
        `<button class="swatch fin-${s.finish}${state.colors[slot.id] === s.id ? ' on' : ''}" style="--c:${s.hex}" data-color="${slot.id}" data-sw="${s.id}" title="${esc(s.name)}" aria-label="${esc(s.name)}"></button>`).join('')}</div></div>`;
    }).join('');
    body = `<div class="slot-body">
      <button class="stock-chip${sw ? '' : ' on'}" data-color="${slot.id}" data-sw="stock"><i style="--c:${slot.stock.hex}"></i>Stock ${esc(slot.stock.name)} <span>included</span></button>
      ${groups}</div>`;
  }
  return `<div class="slot${open ? ' open' : ''}${disabled ? ' disabled' : ''}">
    <button class="slot-head" data-slot="${slot.id}" ${disabled ? 'disabled' : ''} aria-expanded="${open}">
      <i class="dot fin-${look.finish}" style="--c:${look.hex}"></i>
      <span class="slot-label">${slot.label}</span>
      <span class="slot-value">${disabled ? 'Pick a custom cable first' : esc(sw ? sw.name : 'Stock ' + slot.stock.name)}</span>
      <span class="slot-price">${price}</span>
    </button>${body}</div>`;
}

function optionCard({ id, name, price, desc }, { type, group, checked, note }) {
  return `<label class="card${checked ? ' on' : ''}">
    <input type="${type}" name="${group}" value="${id}" ${checked ? 'checked' : ''} data-group="${group}">
    <span class="card-main"><span class="card-title">${esc(name)}</span><span class="card-desc">${esc(desc)}</span>${note ? `<span class="card-note">${note}</span>` : ''}</span>
    <span class="card-price">${price ? money(price) : 'Free'}</span></label>`;
}

function renderPanel() {
  const t = ui.tab;
  let html = '';
  if (t === 'base') {
    html = `<p class="lead">Start from a controller you own, or have one sourced for you.</p>` +
      BASES.map((b) => optionCard(b, { type: 'radio', group: 'base', checked: state.base === b.id })).join('');
  } else if (t === 'shell' || t === 'buttons' || t === 'sticks') {
    const lead = { shell: 'Pick colors for the two halves of the shell. Translucent shells show the board inside.', buttons: 'Every button and trigger can be its own color.', sticks: 'Stick caps. Notches and sensors are under Mods.' }[t];
    const tools = t === 'shell' ? `<button class="link" data-act="match-shell">Copy front color to back</button>`
      : t === 'buttons' ? `<button class="link" data-act="reset-group" data-g="buttons">Reset all buttons to stock</button>` : '';
    html = `<p class="lead">${lead}</p>${tools}` + COLOR_SLOTS.filter((s) => s.group === t).map(slotRow).join('');
  } else if (t === 'mods') {
    html = `<p class="lead">Feel and performance mods. Pick as many as you like.</p>` +
      MODS.map((m) => {
        const note = [m.requires?.length && `Needs ${m.requires.map((r) => modById[r].name).join(', ')}`, m.conflicts?.length && `Replaces ${m.conflicts.map((r) => modById[r].name).join(', ')}`].filter(Boolean).join(' · ');
        return optionCard(m, { type: 'checkbox', group: 'mod', checked: state.mods.has(m.id), note });
      }).join('');
  } else if (t === 'cable') {
    html = `<p class="lead">Choose a cable, then its color.</p>` +
      CABLES.map((c) => optionCard(c, { type: 'radio', group: 'cable', checked: state.cable === c.id })).join('') +
      slotRow(slotById.cable);
  } else if (t === 'extras') {
    html = `<p class="lead">Services and gear to round out the order.</p>` +
      EXTRAS.map((x) => optionCard(x, { type: 'checkbox', group: 'extra', checked: state.extras.has(x.id) })).join('');
  }
  $('#panel').innerHTML = html;
}

function renderCart() {
  const lines = cartLines();
  const custom = lines.filter((l) => !l.fixed).length;
  $('#cartCount').textContent = custom ? `${custom} custom part${custom > 1 ? 's' : ''}` : 'All stock';
  $('#cartList').innerHTML = lines.map((l) => `<li class="line" data-jump="${l.tab}" data-slot="${l.slot || ''}">
      ${l.hex ? `<i class="dot fin-${l.tag ? Object.keys(FINISHES).find((k) => FINISHES[k] === l.tag) : 'solid'}" style="--c:${l.hex}"></i>` : '<i class="dot none"></i>'}
      <span class="line-main"><span class="line-cat">${esc(l.cat)}</span><span class="line-name">${esc(l.name)}${l.tag ? ` <em>${l.tag}</em>` : ''}</span></span>
      <span class="line-price">${l.included ? 'incl.' : l.price ? money(l.price) : '—'}</span>
      ${l.fixed ? '<span class="rm-spacer"></span>' : `<button class="rm" data-rm="${l.key}" aria-label="Remove ${esc(l.cat)}">×</button>`}
    </li>`).join('');
  const t = money(total());
  $('#cartTotal').textContent = t;
  $('#mobileTotalValue').textContent = t;
  $('#mobileCount').textContent = `${lines.length} item${lines.length > 1 ? 's' : ''}`;
}

function render() {
  renderTabs();
  renderPanel();
  renderCart();
  const looks = Object.fromEntries(COLOR_SLOTS.map((s) => [s.id, lookFor(s.id)]));
  viewer?.apply({ looks, cable: state.cable, cableLook: cableIsCustom() ? looks.cable : { hex: slotById.cable.stock.hex, finish: 'solid' }, mods: state.mods });
}

// ---------------- events ----------------
function goTo(tab, slot) {
  ui.tab = tab;
  if (slot) ui.openSlot = slot;
  render();
  if (slot) $(`.slot-head[data-slot="${slot}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

$('#tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tab]');
  if (!b) return;
  const tab = b.dataset.tab;
  const first = COLOR_SLOTS.find((s) => s.group === tab);
  goTo(tab, first && !COLOR_SLOTS.some((s) => s.group === tab && s.id === ui.openSlot) ? first.id : null);
});

$('#panel').addEventListener('click', (e) => {
  const head = e.target.closest('.slot-head');
  if (head) {
    ui.openSlot = ui.openSlot === head.dataset.slot ? null : head.dataset.slot;
    if (ui.openSlot) viewer?.flash(ui.openSlot);
    renderPanel();
    return;
  }
  const sw = e.target.closest('[data-sw]');
  if (sw) return setColor(sw.dataset.color, sw.dataset.sw);
  const act = e.target.closest('[data-act]');
  if (act?.dataset.act === 'match-shell') {
    if (state.colors.shellFront) state.colors.shellBack = state.colors.shellFront;
    else delete state.colors.shellBack;
    viewer?.flash('shellBack');
    commit();
  } else if (act?.dataset.act === 'reset-group') {
    COLOR_SLOTS.filter((s) => s.group === act.dataset.g).forEach((s) => delete state.colors[s.id]);
    commit();
  }
});

$('#panel').addEventListener('change', (e) => {
  const input = e.target;
  const g = input.dataset.group;
  if (g === 'base') state.base = input.value;
  else if (g === 'cable') {
    const wasStock = state.cable === 'stock';
    state.cable = input.value;
    if (wasStock && state.cable !== 'stock') ui.openSlot = 'cable';
  } else if (g === 'mod') return toggleMod(input.value);
  else if (g === 'extra') input.checked ? state.extras.add(input.value) : state.extras.delete(input.value);
  commit();
});

$('#cartList').addEventListener('click', (e) => {
  const rm = e.target.closest('[data-rm]');
  if (rm) return removeLine(rm.dataset.rm);
  const li = e.target.closest('[data-jump]');
  if (li) {
    goTo(li.dataset.jump, li.dataset.slot || null);
    if (li.dataset.slot) viewer?.flash(li.dataset.slot);
    if (window.matchMedia('(max-width: 900px)').matches) $('.config').scrollIntoView({ behavior: 'smooth' });
  }
});

$('#buildName').addEventListener('input', (e) => { state.name = e.target.value; save(); });

$('#presetSelect').innerHTML = `<option value="">Presets…</option>` + PRESETS.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
$('#presetSelect').addEventListener('change', (e) => { applyPreset(e.target.value); e.target.value = ''; });

$('#resetBtn').addEventListener('click', () => {
  if (!confirm('Start over with a stock controller?')) return;
  state = blank();
  $('#buildName').value = '';
  commit();
});

$('#shareBtn').addEventListener('click', async () => {
  const url = `${location.origin}${location.pathname}#b=${encode(serialize())}`;
  try {
    await navigator.clipboard.writeText(url);
    toast('Share link copied');
  } catch {
    prompt('Copy this link:', url);
  }
});

$('#copyList').addEventListener('click', async () => {
  const lines = cartLines();
  const w = Math.max(...lines.map((l) => (l.cat + ': ' + l.name + (l.tag ? ` (${l.tag})` : '')).length));
  const text = [
    state.name ? `${state.name}` : 'Custom controller build',
    '='.repeat(30),
    ...lines.map((l) => (l.cat + ': ' + l.name + (l.tag ? ` (${l.tag})` : '')).padEnd(w + 2) + (l.included ? 'incl.' : money(l.price))),
    '-'.repeat(30),
    'Total'.padEnd(w + 2) + money(total()),
  ].join('\n');
  try { await navigator.clipboard.writeText(text); toast('Parts list copied'); } catch { prompt('Copy this list:', text); }
});

$('#mobileTotal').addEventListener('click', () => $('#cart').scrollIntoView({ behavior: 'smooth' }));

document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => viewer?.view(b.dataset.view)));
$('#spinToggle').addEventListener('change', (e) => viewer?.setAutoRotate(e.target.checked));

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

// ---------------- boot ----------------
const tip = $('#tip');
let viewer = null;
state = load();
$('#buildName').value = state.name;
render(); // panel first, so the page is usable while the 3D model is sculpted

requestAnimationFrame(() => setTimeout(() => {
  try {
    viewer = new ControllerViewer($('#viewport'), {
      onPick: (part) => {
        const slot = slotById[part];
        if (!slot) return;
        if (slot.needsCustomCable && !cableIsCustom()) return goTo('cable');
        goTo(slot.group, part);
        viewer.flash(part);
      },
      onHover: (part, e) => {
        if (!part || !e) { tip.classList.remove('show'); return; }
        const slot = slotById[part];
        const sw = swatchById[state.colors[part]];
        tip.innerHTML = `<strong>${slot.label}</strong><span>${esc(sw ? sw.name : 'Stock ' + slot.stock.name)}</span>`;
        const r = $('#viewport').getBoundingClientRect();
        tip.style.left = `${e.clientX - r.left + 14}px`;
        tip.style.top = `${e.clientY - r.top + 14}px`;
        tip.classList.add('show');
      },
    });
    viewer.setAutoRotate($('#spinToggle').checked);
    render();
    $('.stage').classList.add('ready');
  } catch (err) {
    console.error(err);
    $('.stage').classList.add('failed');
  }
}, 30));
