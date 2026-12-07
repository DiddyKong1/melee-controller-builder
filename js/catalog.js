// How the builder is organized. Product data (names, prices, stock, photos) lives in
// products.js, generated from the stores by tools/build_catalog.py.

export const PLATFORMS = {
  oem: { name: 'GameCube controller' },
  gcu: { name: 'GC Ultimate' },
};

// Not a store item: you start from a controller you already own.
export const OWN_CONTROLLER = {
  id: 'own', slot: 'base', name: 'I already have a GameCube controller', fits: ['oem'], platform: 'oem',
  options: [], variants: [{ o: [], price: 0 }],
  note: 'Start from an original controller you own and add parts to it.',
};

// Slots are like PC Part Picker's categories. Single slots hold one product; multi slots hold any number.
export const SLOTS = [
  { id: 'base',        tab: 'controller',  label: 'Controller', required: true },
  { id: 'shell',       tab: 'shell',       label: 'Shell' },
  { id: 'buttons',     tab: 'buttons',     label: 'Button set' },
  { id: 'dpad',        tab: 'buttons',     label: 'D-pad' },
  { id: 'triggers',    tab: 'buttons',     label: 'Triggers & Z' },
  { id: 'sticks',      tab: 'sticks',      label: 'Sticks' },
  { id: 'gates',       tab: 'sticks',      label: 'Gate plates' },
  { id: 'board',       tab: 'internals',   label: 'Motherboard' },
  { id: 'internals',   tab: 'internals',   label: 'Mods & internal parts', multi: true },
  { id: 'cable',       tab: 'cable',       label: 'Cable' },
  { id: 'accessories', tab: 'accessories', label: 'Accessories', multi: true },
];

export const TABS = [
  { id: 'controller',  label: 'Controller' },
  { id: 'shell',       label: 'Shell' },
  { id: 'buttons',     label: 'Buttons' },
  { id: 'sticks',      label: 'Sticks' },
  { id: 'internals',   label: 'Internals' },
  { id: 'cable',       label: 'Cable' },
  { id: 'accessories', label: 'Accessories' },
];

// Colors of an unmodified controller. Products recolor these parts.
export const STOCK_LOOKS = {
  shellFront: { hex: '#4a4aa0', finish: 'solid', name: 'Stock Indigo' },
  shellBack:  { hex: '#4a4aa0', finish: 'solid', name: 'Stock Indigo' },
  a:      { hex: '#21a35c', finish: 'solid', name: 'Stock green' },
  b:      { hex: '#d0283a', finish: 'solid', name: 'Stock red' },
  x:      { hex: '#c9c9d1', finish: 'solid', name: 'Stock gray' },
  y:      { hex: '#c9c9d1', finish: 'solid', name: 'Stock gray' },
  start:  { hex: '#c9c9d1', finish: 'solid', name: 'Stock gray' },
  z:      { hex: '#6a4bc4', finish: 'solid', name: 'Stock purple' },
  zl:     { hex: '#6a4bc4', finish: 'solid', name: 'Stock purple' },
  l:      { hex: '#c9c9d1', finish: 'solid', name: 'Stock gray' },
  r:      { hex: '#c9c9d1', finish: 'solid', name: 'Stock gray' },
  dpad:   { hex: '#c9c9d1', finish: 'solid', name: 'Stock gray' },
  stick:  { hex: '#c9c9d1', finish: 'solid', name: 'Stock gray' },
  cstick: { hex: '#f2c21b', finish: 'solid', name: 'Stock yellow' },
  cable:  { hex: '#3d3d86', finish: 'solid', name: 'Stock cable' },
};

export const PART_LABELS = {
  shellFront: 'Front shell', shellBack: 'Back shell', gates: 'Stick gates', a: 'A button', b: 'B button',
  x: 'X button', y: 'Y button', start: 'Start', z: 'Z button', zl: 'Left Z', l: 'L trigger', r: 'R trigger',
  dpad: 'D-pad', stick: 'Control stick', cstick: 'C-stick', cable: 'Cable',
};

// Which slot opens when a part is clicked in 3D.
export const PART_SLOT = {
  shellFront: 'shell', shellBack: 'shell', a: 'buttons', b: 'buttons', x: 'buttons', y: 'buttons', start: 'buttons',
  dpad: 'dpad', l: 'triggers', r: 'triggers', z: 'triggers', zl: 'triggers', stick: 'sticks', cstick: 'sticks',
  gates: 'gates', cable: 'cable',
};

// Ready-made starting points built only from real products: [slot, productId, {option name: value}]
export const PRESETS = [
  {
    id: 'phob', name: 'Phob tournament build',
    picks: [
      ['base', 'own'],
      ['buttons', 'bald-abxy', { Color: 'Transparent (Clear)' }],
      ['dpad', 'split-dpad', { Color: 'Transparent' }],
      ['triggers', 'ergo-triggers', { Color: 'Dark Grey' }],
      ['board', 'phob'],
      ['internals', 'precision-pads'],
      ['internals', 'trigger-springs', { Strength: 'Light Performance' }],
      ['cable', 'paracord', { Length: '3-Meter', 'Plug color': 'Emerald Blue (off-color)' }],
      ['accessories', 'hard-case'],
    ],
  },
  {
    id: 'budget', name: 'Budget color swap',
    picks: [
      ['base', 'own'],
      ['buttons', 'bbc-parts-kit', { Color: 'Crystal Blue' }],
      ['internals', 'hhl-tactile-z'],
      ['internals', 'membranes', { Color: 'Clear' }],
      ['accessories', 'torx-kit'],
    ],
  },
  {
    id: 'clear', name: 'Clear shell refresh',
    picks: [
      ['base', 'own'],
      ['shell', 'exr-shell', { Color: 'Clear' }],
      ['buttons', 'bald-abxy', { Color: 'Translucent Emerald Green' }],
      ['dpad', 'split-dpad', { Color: 'Translucent Red' }],
      ['internals', 'nr-snapback'],
      ['cable', 'xyab-cable', { Color: 'Indigo' }],
    ],
  },
  {
    id: 'gcu', name: 'GC Ultimate wireless',
    picks: [
      ['base', 'gcu-kit', { 'Gate plate color': 'Charcoal Black', 'Shell color': 'Emerald Blue' }],
      ['board', 'gcu-board', { Version: 'Wireless Edition' }],
      ['buttons', 'bald-abxy', { Color: 'Atomic Purple' }],
      ['dpad', 'split-dpad', { Color: 'Atomic Purple' }],
      ['sticks', 'hybrid-sticks', { Color: 'White' }],
      ['internals', 'gcu-mech-trig'],
      ['cable', 'usbc-cable', { Color: 'Emerald Blue' }],
      ['accessories', 'hard-case'],
    ],
  },
  {
    id: 'mto', name: 'Ready-made eXtremeRate',
    picks: [
      ['base', 'mto-exr', { Color: 'Chameleon Purple Blue', Snapback: 'Snapback' }],
      ['accessories', 'adapter'],
      ['accessories', 'hard-case'],
    ],
  },
];
