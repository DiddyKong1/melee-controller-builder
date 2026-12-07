import { PRODUCTS, STORES, FETCHED_AT } from './products.js';
import { PLATFORMS, OWN_CONTROLLER, SLOTS, TABS, STOCK_LOOKS, PART_LABELS, PART_SLOT, PRESETS } from './catalog.js';
import { ControllerViewer } from './controller3d.js';

const $ = (sel, el = document) => el.querySelector(sel);
const money = (n) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ALL = [OWN_CONTROLLER, ...PRODUCTS];
const byId = Object.fromEntries(ALL.map((p) => [p.id, p]));
const slotById = Object.fromEntries(SLOTS.map((s) => [s.id, s]));
const productsIn = (slot) => ALL.filter((p) => p.slot === slot);
const STORE_KEY = 'controller-forge-build-v2';
// order in which slots recolor the model: later ones win
const PAINT_ORDER = ['base', 'shell', 'buttons', 'dpad', 'triggers', 'sticks', 'gates', 'cable'];

// ---------------- state ----------------
// picks[slot] = { p: productId, o: [option value names] } for single slots,
// picks[slot] = { [productId]: [option value names] } for multi slots.
const blank = () => ({ name: '', picks: { base: { p: 'own', o: [] } } });
let state = blank();
let ui = { tab: 'controller' };

// ---------------- product helpers ----------------
const indicesFor = (prod, names = []) => prod.options.map((opt, i) => Math.max(0, opt.values.findIndex((v) => v.name === names[i])));
const namesFor = (prod, idx) => prod.options.map((opt, i) => opt.values[idx[i]]?.name);
function variantFor(prod, idx) {
  const eq = (v) => v.o.every((x, i) => x === idx[i]);
  return prod.variants.find(eq) || prod.variants.find((v) => v.o[0] === idx[0]) || prod.variants[0];
}
// default choice: the first in-stock variant
function defaultNames(prod) {
  const v = prod.variants.find((x) => !x.soldOut) || prod.variants[0];
  return namesFor(prod, v.o);
}
const priceRange = (prod) => {
  const ps = prod.variants.map((v) => v.price);
  const lo = Math.min(...ps), hi = Math.max(...ps);
  return lo === hi ? money(lo) : `${money(lo)} – ${money(hi)}`;
};
const allSoldOut = (prod) => prod.variants.every((v) => v.soldOut);
const variantLabel = (prod, names) => names.filter(Boolean).join(' · ');

function platform() {
  return byId[state.picks.base?.p]?.platform || 'oem';
}
const fits = (prod) => prod.fits.includes(platform());

// Every chosen item as a cart line.
function lines() {
  const out = [];
  for (const slot of SLOTS) {
    const pick = state.picks[slot.id];
    if (!pick) continue;
    const entries = slot.multi ? Object.entries(pick).map(([p, o]) => ({ p, o })) : [pick];
    for (const { p, o } of entries) {
      const prod = byId[p];
      if (!prod) continue;
      const idx = indicesFor(prod, o);
      const v = variantFor(prod, idx);
      out.push({
        slot: slot.id, slotLabel: slot.label, prod, names: namesFor(prod, idx), variant: v,
        price: v.price, url: v.url || prod.url, img: v.img || prod.img, store: prod.store,
      });
    }
  }
  return out;
}
const total = () => lines().reduce((s, l) => s + l.price, 0);

// Resolve what color every 3D part shows, and where that color came from.
function resolveLooks() {
  const looks = Object.fromEntries(Object.entries(STOCK_LOOKS).map(([k, v]) => [k, { ...v }]));
  let gatesPainted = false;
  for (const slotId of PAINT_ORDER) {
    const pick = state.picks[slotId];
    if (!pick?.p) continue;
    const prod = byId[pick.p];
    if (!prod) continue;
    const idx = indicesFor(prod, pick.o);
    prod.options.forEach((opt, i) => {
      if (!opt.paints) return;
      const val = opt.values[idx[i]];
      if (!val?.hex) return;
      for (const part of opt.paints) {
        looks[part] = { hex: val.hex, finish: val.finish, name: `${val.name} (${prod.name})` };
        if (part === 'gates') gatesPainted = true;
      }
    });
    if (prod.look) for (const part of prod.look.paints) looks[part] = { hex: prod.look.hex, finish: prod.look.finish, name: prod.name };
  }
  // On an original controller the stick gates are molded into the face shell.
  if (!gatesPainted) looks.gates = { ...looks.shellFront, name: looks.shellFront.name };
  return looks;
}

// ---------------- persistence ----------------
const serialize = () => ({ v: 2, n: state.name, p: state.picks });
function deserialize(o) {
  const s = blank();
  if (!o || o.v !== 2) return s;
  if (typeof o.n === 'string') s.name = o.n.slice(0, 40);
  for (const slot of SLOTS) {
    const pick = o.p?.[slot.id];
    if (!pick) continue;
    if (slot.multi) {
      const m = {};
      for (const [pid, names] of Object.entries(pick)) if (byId[pid]?.slot === slot.id) m[pid] = Array.isArray(names) ? names : [];
      if (Object.keys(m).length) s.picks[slot.id] = m;
    } else if (byId[pick.p]?.slot === slot.id) {
      s.picks[slot.id] = { p: pick.p, o: Array.isArray(pick.o) ? pick.o : [] };
    }
  }
  if (!s.picks.base) s.picks.base = { p: 'own', o: [] };
  return s;
}
const encode = (o) => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const decode = (str) => JSON.parse(decodeURIComponent(escape(atob(str.replace(/-/g, '+').replace(/_/g, '/')))));
function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(serialize())); } catch { /* storage unavailable */ } }
function load() {
  const m = location.hash.match(/b=([\w-]+)/);
  if (m) { try { return deserialize(decode(m[1])); } catch { /* bad link */ } }
  try { return deserialize(JSON.parse(localStorage.getItem(STORE_KEY))); } catch { return blank(); }
}

// ---------------- mutations ----------------
function choose(slotId, pid) {
  const slot = slotById[slotId], prod = byId[pid];
  if (slot.multi) {
    const m = (state.picks[slotId] ||= {});
    if (m[pid]) delete m[pid];
    else m[pid] = defaultNames(prod);
    if (!Object.keys(m).length) delete state.picks[slotId];
  } else if (state.picks[slotId]?.p === pid && !slot.required) {
    delete state.picks[slotId];
  } else {
    state.picks[slotId] = { p: pid, o: defaultNames(prod) };
  }
  if (slotId === 'base') dropIncompatible();
  flashSlot(slotId);
  commit();
}
function setOption(slotId, pid, optIndex, valueName) {
  const slot = slotById[slotId];
  const names = slot.multi ? state.picks[slotId][pid] : state.picks[slotId].o;
  names[optIndex] = valueName;
  flashSlot(slotId);
  commit();
}
function removePick(slotId, pid) {
  if (slotById[slotId].required) return;
  if (slotById[slotId].multi) {
    delete state.picks[slotId][pid];
    if (!Object.keys(state.picks[slotId]).length) delete state.picks[slotId];
  } else delete state.picks[slotId];
  commit();
}
function dropIncompatible() {
  const removed = [];
  for (const l of lines()) if (!l.prod.fits.includes(platform())) { removed.push(l.prod.name); removePickSilently(l.slot, l.prod.id); }
  if (removed.length) toast(`Removed ${removed.length} part${removed.length > 1 ? 's' : ''} that don't fit the ${PLATFORMS[platform()].name}`);
}
function removePickSilently(slotId, pid) {
  if (slotById[slotId].multi) {
    delete state.picks[slotId][pid];
    if (!Object.keys(state.picks[slotId]).length) delete state.picks[slotId];
  } else delete state.picks[slotId];
}
function applyPreset(id) {
  const preset = PRESETS.find((x) => x.id === id);
  if (!preset) return;
  const s = blank();
  s.name = preset.name;
  for (const [slotId, pid, opts = {}] of preset.picks) {
    const prod = byId[pid];
    if (!prod) { console.warn('preset product missing', pid); continue; }
    const names = defaultNames(prod);
    prod.options.forEach((opt, i) => {
      if (opts[opt.name] && opt.values.some((v) => v.name === opts[opt.name])) names[i] = opts[opt.name];
      else if (opts[opt.name]) console.warn('preset option missing', pid, opt.name, opts[opt.name]);
    });
    if (slotById[slotId].multi) (s.picks[slotId] ||= {})[pid] = names;
    else s.picks[slotId] = { p: pid, o: names };
  }
  state = s;
  $('#buildName').value = state.name;
  toast(`Loaded “${preset.name}”`);
  commit();
}

function commit() {
  save();
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  render();
}

// ---------------- rendering ----------------
function swatchStyle(v) {
  return `--c:${v.hex}`;
}

function optionPicker(slotId, prod, names) {
  const idx = indicesFor(prod, names);
  return prod.options.map((opt, i) => {
    const isColor = opt.values.some((v) => v.hex);
    const items = opt.values.map((val, j) => {
      // is this value available with the other options as chosen?
      const tryIdx = idx.slice(); tryIdx[i] = j;
      const v = prod.variants.find((x) => x.o.every((n, k) => n === tryIdx[k]));
      const sold = !v || v.soldOut;
      const on = idx[i] === j;
      const priceNote = v && v.price !== variantFor(prod, idx).price ? ` (${money(v.price)})` : '';
      const title = `${val.name}${priceNote}${sold ? ' — sold out' : ''}`;
      return isColor
        ? `<button class="swatch fin-${val.finish}${on ? ' on' : ''}${sold ? ' sold' : ''}" style="${swatchStyle(val)}" data-opt="${slotId}|${prod.id}|${i}" data-val="${esc(val.name)}" title="${esc(title)}" aria-label="${esc(title)}"></button>`
        : `<button class="chip${on ? ' on' : ''}${sold ? ' sold' : ''}" data-opt="${slotId}|${prod.id}|${i}" data-val="${esc(val.name)}" title="${esc(title)}">${esc(val.name)}${priceNote}</button>`;
    }).join('');
    return `<div class="opt"><div class="opt-head">${esc(opt.name)}: <strong>${esc(opt.values[idx[i]].name)}</strong></div><div class="${isColor ? 'swatches' : 'chips'}">${items}</div></div>`;
  }).join('');
}

function productCard(slot, prod) {
  const pick = state.picks[slot.id];
  const names = slot.multi ? pick?.[prod.id] : pick?.p === prod.id ? pick.o : null;
  const on = !!names;
  const v = on ? variantFor(prod, indicesFor(prod, names)) : null;
  const store = prod.store ? STORES[prod.store] : null;
  const img = (v && v.img) || prod.img;
  const fitsTag = prod.fits.length > 1 ? 'Fits both' : PLATFORMS[prod.fits[0]].name + ' only';
  const priceHtml = on ? `<strong>${money(v.price)}</strong>` : priceRange(prod);
  return `<div class="card${on ? ' on' : ''}">
    <button class="card-pick" data-pick="${slot.id}|${prod.id}" aria-pressed="${on}">
      ${img ? `<img src="${esc(img)}" alt="" loading="lazy" onerror="this.classList.add('broken')">` : '<span class="noimg">✓</span>'}
      <span class="card-main">
        <span class="card-title">${esc(prod.name)}</span>
        <span class="card-meta">${store ? `<span class="store">${esc(store.name)}</span>` : ''}<span class="fit">${fitsTag}</span>${allSoldOut(prod) ? '<span class="sold-tag">Sold out</span>' : ''}</span>
        ${prod.note ? `<span class="card-desc">${esc(prod.note)}</span>` : ''}
      </span>
      <span class="card-price">${priceHtml}${slot.multi ? `<span class="check">${on ? '✓ Added' : '+ Add'}</span>` : ''}</span>
    </button>
    ${on && prod.options.length ? `<div class="card-opts">${optionPicker(slot.id, prod, names)}</div>` : ''}
    ${on && v?.soldOut ? '<p class="warn">This option is sold out right now.</p>' : ''}
    ${on && (v.url || prod.url) ? `<a class="store-link" href="${esc(v.url || prod.url)}" target="_blank" rel="noopener">View at ${esc(store.name)} ↗</a>` : ''}
  </div>`;
}

function slotSection(slot) {
  const all = productsIn(slot.id);
  const shown = all.filter(fits);
  if (!shown.length) return '';
  const hidden = all.length - shown.length;
  const has = !!state.picks[slot.id];
  return `<section class="slot-sec" id="slot-${slot.id}">
    <div class="slot-title"><h3>${slot.label}</h3>
      <span class="muted">${slot.required ? 'pick one' : slot.multi ? 'add any' : 'optional · pick one'}</span>
      ${has && !slot.required ? `<button class="link" data-clear="${slot.id}">${slot.multi ? 'Clear all' : 'Keep stock'}</button>` : ''}
    </div>
    ${shown.map((p) => productCard(slot, p)).join('')}
    ${hidden ? `<p class="muted small">${hidden} more fit${hidden > 1 ? '' : 's'} the ${platform() === 'oem' ? 'GC Ultimate' : 'original GameCube controller'} only.</p>` : ''}
  </section>`;
}

function renderTabs() {
  const counts = {};
  for (const l of lines()) if (l.prod.id !== 'own') counts[slotById[l.slot].tab] = (counts[slotById[l.slot].tab] || 0) + 1;
  $('#tabs').innerHTML = TABS.map((t) => `<button role="tab" class="tab${ui.tab === t.id ? ' active' : ''}" data-tab="${t.id}" aria-selected="${ui.tab === t.id}">${t.label}${counts[t.id] ? `<span class="badge">${counts[t.id]}</span>` : ''}</button>`).join('');
}

function renderPanel() {
  const intro = ui.tab === 'controller'
    ? `<p class="lead">Start from a controller you own, or buy one complete. Everything after this only shows parts that fit it.</p>` : '';
  $('#panel').innerHTML = intro + SLOTS.filter((s) => s.tab === ui.tab).map(slotSection).join('');
}

function renderCart() {
  const ls = lines();
  const groups = {};
  for (const l of ls) (groups[l.store || 'own'] ||= []).push(l);
  const order = Object.keys(groups).sort((a, b) => (a === 'own' ? -1 : b === 'own' ? 1 : 0));
  const count = ls.filter((l) => l.prod.id !== 'own').length;
  $('#cartCount').textContent = count ? `${count} item${count > 1 ? 's' : ''}` : 'No parts yet';
  $('#cartList').innerHTML = order.map((g) => {
    const items = groups[g];
    const sub = items.reduce((s, l) => s + l.price, 0);
    const head = g === 'own' ? 'Already owned' : STORES[g].name;
    return `<li class="group"><div class="group-head"><span>${esc(head)}</span>${g === 'own' ? '' : `<span>${money(sub)}</span>`}</div><ul>${items.map((l) => `
      <li class="line" data-jump="${l.slot}">
        ${l.img ? `<img src="${esc(l.img)}" alt="" loading="lazy" onerror="this.classList.add('broken')">` : '<span class="noimg">✓</span>'}
        <span class="line-main">
          <span class="line-cat">${esc(l.slotLabel)}</span>
          <span class="line-name">${esc(l.prod.name)}</span>
          ${l.names.length ? `<span class="line-var">${esc(variantLabel(l.prod, l.names))}</span>` : ''}
          ${l.variant.soldOut ? '<span class="sold-tag">Sold out</span>' : ''}
        </span>
        <span class="line-end">
          <span class="line-price">${l.price ? money(l.price) : '—'}</span>
          ${l.url ? `<a class="buy" href="${esc(l.url)}" target="_blank" rel="noopener" aria-label="Open ${esc(l.prod.name)} at the store">Buy ↗</a>` : ''}
        </span>
        ${slotById[l.slot].required ? '<span class="rm-spacer"></span>' : `<button class="rm" data-rm="${l.slot}|${l.prod.id}" aria-label="Remove ${esc(l.prod.name)}">×</button>`}
      </li>`).join('')}</ul></li>`;
  }).join('');
  const t = money(total());
  $('#cartTotal').textContent = t;
  $('#mobileTotalValue').textContent = t;
  $('#mobileCount').textContent = `${count} item${count === 1 ? '' : 's'}`;
  const stores = order.filter((g) => g !== 'own').length;
  $('#cartNote').textContent = `${stores ? `${stores} store${stores > 1 ? 's' : ''} · ` : ''}Prices from store listings on ${new Date(FETCHED_AT + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}. Shipping and tax not included.`;
}

let looks = resolveLooks();
function render() {
  renderTabs();
  renderPanel();
  renderCart();
  looks = resolveLooks();
  const cablePick = byId[state.picks.cable?.p];
  const boardPick = byId[state.picks.board?.p];
  viewer?.apply({
    looks,
    platform: platform(),
    cable: cablePick?.cable || (platform() === 'gcu' ? 'usbc' : 'plain'),
    board: boardPick?.board || (platform() === 'gcu' ? 'gcu' : 'oem'),
  });
}

function flashSlot(slotId) {
  const part = Object.keys(PART_SLOT).find((k) => PART_SLOT[k] === slotId);
  if (part) viewer?.flash(part);
}

// ---------------- events ----------------
function goTo(slotId) {
  const slot = slotById[slotId];
  if (!slot) return;
  ui.tab = slot.tab;
  render();
  document.getElementById(`slot-${slotId}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
}

$('#tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tab]');
  if (!b) return;
  ui.tab = b.dataset.tab;
  render();
  $('#panel').scrollTop = 0;
});

$('#panel').addEventListener('click', (e) => {
  const pick = e.target.closest('[data-pick]');
  if (pick) { const [s, p] = pick.dataset.pick.split('|'); return choose(s, p); }
  const opt = e.target.closest('[data-opt]');
  if (opt) { const [s, p, i] = opt.dataset.opt.split('|'); return setOption(s, p, +i, opt.dataset.val); }
  const clear = e.target.closest('[data-clear]');
  if (clear) { delete state.picks[clear.dataset.clear]; commit(); }
});

$('#cartList').addEventListener('click', (e) => {
  if (e.target.closest('a')) return;
  const rm = e.target.closest('[data-rm]');
  if (rm) { const [s, p] = rm.dataset.rm.split('|'); return removePick(s, p); }
  const li = e.target.closest('[data-jump]');
  if (li) {
    goTo(li.dataset.jump);
    flashSlot(li.dataset.jump);
    if (window.matchMedia('(max-width: 900px)').matches) $('.config').scrollIntoView({ behavior: 'smooth' });
  }
});

$('#buildName').addEventListener('input', (e) => { state.name = e.target.value; save(); });
$('#presetSelect').innerHTML = `<option value="">Presets…</option>` + PRESETS.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
$('#presetSelect').addEventListener('change', (e) => { applyPreset(e.target.value); e.target.value = ''; });
$('#resetBtn').addEventListener('click', () => {
  if (!confirm('Clear every part and start over?')) return;
  state = blank();
  $('#buildName').value = '';
  commit();
});
$('#shareBtn').addEventListener('click', async () => {
  const url = `${location.origin}${location.pathname}#b=${encode(serialize())}`;
  try { await navigator.clipboard.writeText(url); toast('Share link copied'); } catch { prompt('Copy this link:', url); }
});
$('#copyList').addEventListener('click', async () => {
  const ls = lines();
  const text = [
    state.name || 'GameCube controller build',
    '',
    ...ls.map((l) => `${l.slotLabel}: ${l.prod.name}${l.names.length ? ` (${variantLabel(l.prod, l.names)})` : ''} — ${l.price ? money(l.price) : 'owned'}${l.store ? ` — ${STORES[l.store].name}` : ''}${l.variant.soldOut ? ' [sold out]' : ''}${l.url ? `\n  ${l.url}` : ''}`),
    '',
    `Total: ${money(total())} (before shipping and tax, prices as of ${FETCHED_AT})`,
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
  toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
}

// ---------------- boot ----------------
const tip = $('#tip');
let viewer = null;
state = load();
$('#buildName').value = state.name;
render(); // panels first, so the page is usable while the 3D model is sculpted

requestAnimationFrame(() => setTimeout(() => {
  try {
    viewer = new ControllerViewer($('#viewport'), {
      onPick: (part) => {
        let slot = PART_SLOT[part];
        if (slot === 'gates' && platform() === 'oem') slot = 'shell';
        goTo(slot);
        viewer.flash(part);
      },
      onHover: (part, e) => {
        if (!part || !e) { tip.classList.remove('show'); return; }
        tip.innerHTML = `<strong>${PART_LABELS[part]}</strong><span>${esc(looks[part]?.name || '')}</span>`;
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
