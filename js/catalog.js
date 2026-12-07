// Everything the builder can sell lives in this file.
// Prices are placeholder estimates in USD: change them here and the whole site follows.

export const CURRENCY = 'USD';

// Colors any colorable part can take. `finish` sets both the look in 3D and the price tier.
export const SWATCHES = [
  { id: 'white',      name: 'White',          hex: '#f1f1f3', finish: 'solid' },
  { id: 'black',      name: 'Black',          hex: '#1c1c22', finish: 'solid' },
  { id: 'gray',       name: 'Slate Gray',     hex: '#8e909b', finish: 'solid' },
  { id: 'indigo',     name: 'Indigo',         hex: '#4a4aa0', finish: 'solid' },
  { id: 'purple',     name: 'Purple',         hex: '#6c3fbd', finish: 'solid' },
  { id: 'pink',       name: 'Pink',           hex: '#f07cb2', finish: 'solid' },
  { id: 'red',        name: 'Crimson',        hex: '#cc2233', finish: 'solid' },
  { id: 'orange',     name: 'Orange',         hex: '#f27a1c', finish: 'solid' },
  { id: 'yellow',     name: 'Yellow',         hex: '#f5c518', finish: 'solid' },
  { id: 'lime',       name: 'Lime',           hex: '#8fd13f', finish: 'solid' },
  { id: 'green',      name: 'Green',          hex: '#1f9e57', finish: 'solid' },
  { id: 'teal',       name: 'Teal',           hex: '#14a3a0', finish: 'solid' },
  { id: 'sky',        name: 'Sky Blue',       hex: '#45abf5', finish: 'solid' },
  { id: 'blue',       name: 'Royal Blue',     hex: '#2449c6', finish: 'solid' },
  { id: 'clear',      name: 'Crystal Clear',  hex: '#e4eef4', finish: 'clear' },
  { id: 'smoke',      name: 'Clear Smoke',    hex: '#4b4b58', finish: 'clear' },
  { id: 'emerald',    name: 'Clear Emerald',  hex: '#1fb46b', finish: 'clear' },
  { id: 'ruby',       name: 'Clear Ruby',     hex: '#d8314d', finish: 'clear' },
  { id: 'ice',        name: 'Clear Ice Blue', hex: '#6fc8f2', finish: 'clear' },
  { id: 'grape',      name: 'Clear Grape',    hex: '#8c5cd8', finish: 'clear' },
  { id: 'gold',       name: 'Gold',           hex: '#d6a838', finish: 'metal' },
  { id: 'chrome',     name: 'Chrome',         hex: '#cdd2da', finish: 'metal' },
  { id: 'rosegold',   name: 'Rose Gold',      hex: '#d99a86', finish: 'metal' },
  { id: 'glow',       name: 'Glow in the Dark', hex: '#c4f7a8', finish: 'glow' },
];

export const FINISHES = {
  solid: 'Solid',
  clear: 'Translucent',
  metal: 'Metallic',
  glow:  'Glow',
};

// Price tiers by finish, reused by the slots below.
const SHELL  = { solid: 18, clear: 22, metal: 38, glow: 28 };
const BUTTON = { solid: 3,  clear: 4,  metal: 7,  glow: 5 };
const TRIG   = { solid: 5,  clear: 6,  metal: 10, glow: 7 };
const CAP    = { solid: 4,  clear: 5,  metal: 9,  glow: 6 };
const DPAD   = { solid: 4,  clear: 5,  metal: 8,  glow: 6 };

// Each colorable part of the controller. `stock` is what an unmodified controller ships with ($0).
export const COLOR_SLOTS = [
  { id: 'shellFront', label: 'Front shell',  group: 'shell',   stock: { name: 'Indigo', hex: '#4a4aa0' }, prices: SHELL },
  { id: 'shellBack',  label: 'Back shell',   group: 'shell',   stock: { name: 'Indigo', hex: '#4a4aa0' }, prices: SHELL },
  { id: 'a',          label: 'A button',     group: 'buttons', stock: { name: 'Green',  hex: '#21a35c' }, prices: BUTTON },
  { id: 'b',          label: 'B button',     group: 'buttons', stock: { name: 'Red',    hex: '#d0283a' }, prices: BUTTON },
  { id: 'x',          label: 'X button',     group: 'buttons', stock: { name: 'Light Gray', hex: '#c9c9d1' }, prices: BUTTON },
  { id: 'y',          label: 'Y button',     group: 'buttons', stock: { name: 'Light Gray', hex: '#c9c9d1' }, prices: BUTTON },
  { id: 'start',      label: 'Start button', group: 'buttons', stock: { name: 'Light Gray', hex: '#c9c9d1' }, prices: BUTTON },
  { id: 'z',          label: 'Z button',     group: 'buttons', stock: { name: 'Purple', hex: '#6a4bc4' }, prices: BUTTON },
  { id: 'l',          label: 'L trigger',    group: 'buttons', stock: { name: 'Light Gray', hex: '#c9c9d1' }, prices: TRIG },
  { id: 'r',          label: 'R trigger',    group: 'buttons', stock: { name: 'Light Gray', hex: '#c9c9d1' }, prices: TRIG },
  { id: 'dpad',       label: 'D-pad',        group: 'buttons', stock: { name: 'Light Gray', hex: '#c9c9d1' }, prices: DPAD },
  { id: 'stick',      label: 'Control stick cap', group: 'sticks', stock: { name: 'Light Gray', hex: '#c9c9d1' }, prices: CAP },
  { id: 'cstick',     label: 'C-stick cap',  group: 'sticks',  stock: { name: 'Yellow', hex: '#f2c21b' }, prices: CAP },
  { id: 'cable',      label: 'Cable color',  group: 'cable',   stock: { name: 'Indigo', hex: '#3d3d86' }, prices: { solid: 0, clear: 0, metal: 0, glow: 0 }, needsCustomCable: true },
];

// Where the controller comes from.
export const BASES = [
  { id: 'byo',   name: 'Send in your own controller', price: 0,  desc: 'Mail your OEM controller in and every part below gets fitted to it.' },
  { id: 'refurb', name: 'Refurbished OEM controller', price: 45, desc: 'Cleaned, tested original controller with fresh stick boxes.' },
  { id: 'new',   name: 'New-old-stock OEM controller', price: 75, desc: 'Unused original controller, tightest sticks available.' },
];

export const CABLES = [
  { id: 'stock',   name: 'Stock cable',            price: 0,  desc: 'The original 2 m cable.' },
  { id: 'braided', name: 'Braided cable',          price: 24, desc: 'Paracord-style braid in the color of your choice.', look: 'braided' },
  { id: 'long',    name: 'Extra-long 3 m cable',   price: 16, desc: 'Reaches the TV from the back row of a setup.', look: 'plain' },
  { id: 'usbc',    name: 'Detachable USB-C mod',   price: 42, desc: 'USB-C port in the shell plus a matching braided cable. Easy to replace and pack.', look: 'usbc' },
];

// Performance and feel mods. `requires` adds parts automatically, `conflicts` removes them.
export const MODS = [
  { id: 'notches',  name: 'Stick notches',               price: 25, desc: 'Notches cut into the gate for consistent angles (shield drops, up-B and Firefox angles).' },
  { id: 'phob',     name: 'PhOB motherboard',            price: 95, desc: 'Open-source replacement board: calibration, snapback filtering and remappable triggers.', conflicts: ['snapback'] },
  { id: 'hall',     name: 'Hall-effect stick sensors',   price: 38, desc: 'Magnetic sensors that never wear out the way potentiometers do.', requires: ['phob'] },
  { id: 'snapback', name: 'Snapback capacitor mod',      price: 15, desc: 'Damps stick snapback on an OEM board.', conflicts: ['phob'] },
  { id: 'plugL',    name: 'Trigger plug (L)',            price: 8,  desc: 'Removes analog travel so the trigger clicks right away.' },
  { id: 'plugR',    name: 'Trigger plug (R)',            price: 8,  desc: 'Removes analog travel so the trigger clicks right away.' },
  { id: 'tactileZ', name: 'Tactile Z',                   price: 12, desc: 'Mouse-click switch under Z for a crisp, short press.' },
  { id: 'rumble',   name: 'Rumble removal',              price: 5,  desc: 'Takes the rumble motor out to make the controller lighter.' },
  { id: 'springs',  name: 'Custom stick springs',        price: 10, desc: 'Lighter or stiffer stick tension to taste.' },
  { id: 'stickbox', name: 'New stick boxes',             price: 20, desc: 'Fresh potentiometer boxes for both sticks.' },
];

export const EXTRAS = [
  { id: 'assembly', name: 'Assembly & install service', price: 35, desc: 'We put it all together and test it. Skip it if you are building yourself.' },
  { id: 'adapter',  name: 'GC to USB adapter',          price: 24, desc: 'Plays on PC with 1000 Hz overclocking support.' },
  { id: 'case',     name: 'Hard carry case',            price: 18, desc: 'Molded case with room for the cable.' },
  { id: 'spares', name: 'Spare parts kit',            price: 12, desc: 'Spare trigger plugs, springs and screws.' },
];

export const TABS = [
  { id: 'base',    label: 'Base' },
  { id: 'shell',   label: 'Shell' },
  { id: 'buttons', label: 'Buttons' },
  { id: 'sticks',  label: 'Sticks' },
  { id: 'mods',    label: 'Mods' },
  { id: 'cable',   label: 'Cable' },
  { id: 'extras',  label: 'Extras' },
];

// Ready-made starting points. Colors list only the slots that change from stock.
export const PRESETS = [
  { id: 'stock', name: 'Stock Indigo', build: {} },
  {
    id: 'comp', name: 'Tournament Clear',
    build: {
      colors: { cable: 'smoke', shellFront: 'clear', shellBack: 'clear', a: 'emerald', b: 'ruby', z: 'grape' },
      mods: ['notches', 'phob', 'plugR'], cable: 'usbc', extras: ['assembly'],
    },
  },
  {
    id: 'midnight', name: 'Midnight',
    build: {
      colors: { cable: 'red', shellFront: 'black', shellBack: 'black', a: 'red', b: 'white', x: 'gray', y: 'gray', start: 'red', z: 'red', l: 'black', r: 'black', dpad: 'black', stick: 'black', cstick: 'red' },
      mods: ['snapback', 'plugL', 'plugR'], cable: 'braided',
    },
  },
  {
    id: 'emerald', name: 'Emerald Glow',
    build: {
      colors: { cable: 'green', shellFront: 'emerald', shellBack: 'smoke', a: 'glow', b: 'white', x: 'white', y: 'white', start: 'glow', z: 'gold', l: 'smoke', r: 'smoke', cstick: 'gold', stick: 'white' },
      mods: ['notches', 'tactileZ', 'rumble'], cable: 'braided',
    },
  },
  {
    id: 'platinum', name: 'Platinum',
    build: {
      colors: { cable: 'white', shellFront: 'chrome', shellBack: 'white', a: 'gold', b: 'gray', x: 'white', y: 'white', start: 'gold', z: 'gold', l: 'white', r: 'white', dpad: 'white', stick: 'white', cstick: 'gold' },
      mods: ['phob', 'hall', 'notches'], cable: 'usbc', extras: ['assembly', 'case'],
    },
  },
  {
    id: 'ice', name: 'Glacier',
    build: {
      colors: { cable: 'sky', shellFront: 'ice', shellBack: 'white', a: 'sky', b: 'pink', x: 'white', y: 'white', z: 'purple', start: 'pink', cstick: 'pink', stick: 'white', l: 'white', r: 'white' },
      mods: ['plugL', 'snapback'], cable: 'long',
    },
  },
];
