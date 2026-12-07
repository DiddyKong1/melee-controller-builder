#!/usr/bin/env python3
"""Fetch live prices for every part in the builder and write js/products.js.

Every store here runs Shopify, which serves each product as JSON at /products/<handle>.js,
so this script reads real names, variants, prices, stock and photos straight from the stores.

    python3 tools/build_catalog.py

To add a part, add an entry to PRODUCTS below and run the script again.
"""
import datetime
import json
import re
import sys
import time
import urllib.request
from pathlib import Path

STORES = {
    'hhl': {'name': 'Hand Held Legend', 'base': 'https://handheldlegend.com'},
    'exr': {'name': 'eXtremeRate', 'base': 'https://extremerate.com'},
    'bbc': {'name': 'Battle Beaver Customs', 'base': 'https://battlebeavercustoms.com'},
}

SHELLS = ['shellFront', 'shellBack']
BUTTONS = ['a', 'b', 'x', 'y', 'start', 'z', 'zl', 'l', 'r', 'dpad']
STICKS = ['stick', 'cstick']

# fits: 'oem' = original GameCube controller, 'gcu' = GC Ultimate.
# paints: which 3D parts the product's color option recolors (per option index when a dict).
# group: several single-variant store listings shown as one product with a color per listing.
PRODUCTS = [
    # ---------- controller ----------
    dict(id='mto-exr', slot='base', store='hhl', handle='made-to-order-extremerate-gamecube-controller',
         name='Made-to-order eXtremeRate GameCube Controller', fits=['oem'], platform='oem',
         paints={0: SHELLS + BUTTONS},
         note='A complete OEM-style controller in an eXtremeRate shell, built to order.'),
    dict(id='gcu-kit', slot='base', store='hhl', handle='gc-ultimate-controller',
         name='GC Ultimate Controller Kit', fits=['gcu'], platform='gcu',
         paints={0: ['gates'], 1: SHELLS},
         note='DIY kit with everything needed to build a GC Ultimate. Torx T6/T8 drivers and the USB-C cable are sold separately.'),

    # ---------- shell ----------
    dict(id='exr-shell', slot='shell', store='exr', name='eXtremeRate Faceplate & Backplate with Buttons', fits=['oem'],
         paints={0: SHELLS + BUTTONS}, group=[
            'extremerate-replacement-faceplate-backplate-with-buttons-for-nintendo-gamecube-controller-ngc-clear',
            'extremerate-replacement-faceplate-backplate-with-buttons-for-nintendo-gamecube-controller-ngc-clear-black',
            'extremerate-replacement-faceplate-backplate-with-buttons-for-nintendo-gamecube-controller-ngc-clear-atomic-purple',
            'extremerate-replacement-faceplate-backplate-with-buttons-for-nintendo-gamecube-controller-ngc-clear-lime-green',
            'extremerate-replacement-faceplate-backplate-with-buttons-for-nintendo-gamecube-controller-ngc-gradient-translucent-bluebell',
            'black-replacement-faceplate-backplate-with-buttons-for-nintendo-gamecube-controller-gcnp3005',
            'extremerate-replacement-faceplate-backplate-with-buttons-for-nintendo-gamecube-controller-ngc-white',
            'extremerate-replacement-faceplate-backplate-with-buttons-for-nintendo-gamecube-controller-ngc-cherry-blossoms-pink',
            'chameleon-purple-blue-replacement-faceplate-backplate-with-buttons-for-nintendo-gamecube-controller-gcnp3004',
         ], note='Full housing plus a matching button set.'),
    dict(id='hhl-exr-shell', slot='shell', store='hhl', handle='gamecube-controller-shell-kit-extremerate',
         name='eXtremeRate GameCube Shell Kit', fits=['oem'], paints={0: SHELLS}),
    dict(id='hhl-gc-shell', slot='shell', store='hhl', handle='transparent-shells-for-gamecube',
         name='GameCube Shells', fits=['oem'], paints={0: SHELLS}),
    dict(id='gcu-shell', slot='shell', store='hhl', handle='gc-ultimate-shell-kit',
         name='GC Ultimate Shell Kit', fits=['gcu'], paints={0: SHELLS}),

    # ---------- buttons ----------
    dict(id='bald-abxy', slot='buttons', store='hhl', handle='bald-abxy-button-set-gamecube-controller-gc-ultimate',
         name='Bald ABXY Button Set', fits=['oem', 'gcu'], paints={0: ['a', 'b', 'x', 'y']},
         note='Rounded, lower-profile A, B, X and Y.'),
    dict(id='exr-buttons', slot='buttons', store='exr', name='eXtremeRate Full Button & Thumbstick Set', fits=['oem'],
         paints={0: BUTTONS + STICKS}, group=[
            'extremerate-scarlet-red-repair-abxy-d-pad-z-l-r-keys-for-nintendo-gamecube-controller-diy-replacement-full-set-buttons-thumbsticks-tools-for-nintendo-gamecube-controller-controller-not-included-gcnj2001',
            'white-repair-abxy-d-pad-z-l-r-keys-for-nintendo-gamecube-controller-diy-replacement-full-set-buttons-thumbsticks-tools-for-nintendo-gamecube-controller-controller-not-included-gcnj2002',
            'chameleon-purple-blue-repair-abxy-d-pad-z-l-r-keys-for-nintendo-gamecube-controller-diy-replacement-full-set-buttons-thumbsticks-for-nintendo-gamecube-controller-controller-not-included-gcnj2003',
         ], note='ABXY, Start, D-pad, Z, L, R and both sticks.'),
    dict(id='hhl-exr-buttons', slot='buttons', store='hhl', handle='gamecube-controller-button-set-extremerate',
         name='eXtremeRate GameCube Button Set', fits=['oem'], paints={0: BUTTONS}),
    dict(id='bbc-parts-kit', slot='buttons', store='bbc', handle='3rd-party-gamecube-parts-kit',
         name='3rd Party GameCube Parts Kit', fits=['oem'], paints={0: BUTTONS + STICKS},
         note='A, B, X, Y, Start, D-pad, Z, L, R and both sticks, tested before shipping.'),
    dict(id='lab15-resin', slot='buttons', store='hhl', handle='resin-gamecube-buttons-lab-fifteen-copy',
         name='Lab Fifteen Custom Resin Buttons', fits=['oem'], paints={0: ['a', 'b', 'x', 'y', 'start']}),
    dict(id='split-dpad', slot='dpad', store='hhl', handle='split-dpad-set-gamecube-controller-gc-ultimate',
         name='Split D-Pad Set', fits=['oem', 'gcu'], paints={0: ['dpad']}, note='Four separate D-pad pieces.'),
    dict(id='ergo-triggers', slot='triggers', store='hhl', handle='gamecube-triggers-clear',
         name='Ergonomic Triggers & Z Set', fits=['oem', 'gcu'], paints={0: ['l', 'r', 'z', 'zl']}),

    # ---------- sticks ----------
    dict(id='bbc-sticks', slot='sticks', store='bbc', handle='stock-gamecube-thumbstick-c-stick-pair',
         name='Stock Thumbstick & C-Stick Pair', fits=['oem'], paints={}),
    dict(id='clear-sticks', slot='sticks', store='hhl', handle='clear-transparent-gamecube-thumbsticks',
         name='Clear GameCube Joysticks', fits=['oem'], paints={'all': STICKS}, fixed_color='Clear'),
    dict(id='hhl-thumbstick', slot='sticks', store='hhl', handle='gamecube-thumbstick-replacements',
         name='GameCube Thumbstick Replacement', fits=['oem'], paints={}),
    dict(id='gcu-caps', slot='sticks', store='hhl', handle='gc-style-joystick-cap-set-pro-controller-gc-ultimate',
         name='GC-Style Joystick Cap Set', fits=['gcu'], paints={0: STICKS}),
    dict(id='hybrid-sticks', slot='sticks', store='hhl', handle='hybrid-pro-sticks',
         name='Hybrid Pro Sticks', fits=['gcu'], paints={0: STICKS}),
    dict(id='gcu-gates', slot='gates', store='hhl', handle='gc-ultimate-gate-plate-set',
         name='Gate Plate Set', fits=['gcu'], paints={0: ['gates']}),

    # ---------- motherboard ----------
    dict(id='phob', slot='board', store='bbc', handle='gamecube-phob-drop-in-board',
         name='Phob Drop-In Board', fits=['oem'], board='phob',
         note='Pre-calibrated PhobGCC with Hall-effect sticks and tuned snapback. Only a tri-wing driver needed.'),
    dict(id='oem-board', slot='board', store='bbc', handle='stock-gamecube-motherboard',
         name='Stock OEM GameCube Motherboard', fits=['oem']),
    dict(id='gcu-board', slot='board', store='hhl', handle='gc-ultimate-motherboard',
         name='GC Ultimate Motherboard', fits=['gcu']),

    # ---------- internals (pick any number) ----------
    dict(id='nr-snapback', slot='internals', store='hhl', handle='no-reset-snapback-mod-for-the-gamecube-controller-hand-held-legend',
         name='No Reset Snapback Mod', fits=['oem']),
    dict(id='bbc-snapback', slot='internals', store='bbc', handle='gcc-snapback-module', name='Snapback Module', fits=['oem']),
    dict(id='hhl-tactile-z', slot='internals', store='hhl', handle='gamecube-tactile-z-button', name='Tactile Z Button', fits=['oem']),
    dict(id='bbc-tactile-z', slot='internals', store='bbc', handle='replacement-gamecube-tactile-z-switch', name='Tactile Z-Switch', fits=['oem']),
    dict(id='precision-pads', slot='internals', store='hhl', handle='precision-pads-for-gamecube-controller-and-gc-ultimate',
         name='Precision Pads', fits=['oem', 'gcu']),
    dict(id='bbc-pads', slot='internals', store='bbc', handle='battle-beaver-gamecube-contact-pads', name='Button Rubber Contact Pads', fits=['oem']),
    dict(id='membranes', slot='internals', store='hhl', handle='gamecube-controller-silicone-pads', name='Silicone Button Membranes', fits=['oem', 'gcu']),
    dict(id='trigger-springs', slot='internals', store='hhl', handle='gamecube-light-trigger-spring-set', name='Trigger Spring Set', fits=['oem', 'gcu']),
    dict(id='stickbox', slot='internals', store='bbc', handle='gamecube-replacement-thumbstick-mechanism', name='Stickbox Mechanism', fits=['oem']),
    dict(id='pots', slot='internals', store='bbc', handle='gcc-stickbox-potentiometers', name='Stickbox Potentiometers', fits=['oem']),
    dict(id='star-boards', slot='internals', store='bbc', handle='gamecube-star-trigger-boards', name='"Star" Trigger Board Pair', fits=['oem']),
    dict(id='phob-magnets', slot='internals', store='bbc', handle='gcc-phob-magnets', name='Phob Mounted Magnets', fits=['oem'], note='For Phob boards.'),
    dict(id='phob-ribbon', slot='internals', store='bbc', handle='gamecube-phob-6-pin-ribbon-cable', name='Phob 6-Pin Ribbon Cable', fits=['oem'], note='For Phob boards.'),
    dict(id='gcu-mech-trig', slot='internals', store='hhl', handle='mechanical-trigger-pcb-set-gc-ultimate', name='Mechanical Trigger PCB Set', fits=['gcu']),
    dict(id='gcu-analog-trig', slot='internals', store='hhl', handle='analog-trigger-pcb-set-gc-ultimate', name='Analog Trigger PCB Set', fits=['gcu']),
    dict(id='gcu-tactile', slot='internals', store='hhl', handle='tactile-button-kit-for-gc-ultimate', name='Tactile Button Kit', fits=['gcu']),
    dict(id='gcu-cstick-pcb', slot='internals', store='hhl', handle='c-stick-pcb-gc-ultimate', name='C-Stick PCB', fits=['gcu']),
    dict(id='gcu-haptics', slot='internals', store='hhl', handle='switch-pro-controller-rumble-motors-progcc', name='Haptic Actuator Set', fits=['gcu']),
    dict(id='gcu-battery', slot='internals', store='hhl', handle='gc-ultimate-battery-replacement', name='GC Ultimate Battery', fits=['gcu']),

    # ---------- cable ----------
    dict(id='paracord', slot='cable', store='bbc', handle='gcc-paracord-cable', name='Paracord Cable', fits=['oem'],
         paints={1: ['cable']}, cable='braided', note='Refurbished OEM cable sleeved in paracord. Soldering required.'),
    dict(id='xyab-cable', slot='cable', store='hhl', handle='nintendo-gamecube-controller-replacement-cable-xyab',
         name='Replacement Controller Cable', fits=['oem'], paints={0: ['cable']}, cable='plain'),
    dict(id='usbc-cable', slot='cable', store='hhl', handle='retro-c-gamecube-cable-usb-c-to-gamecube-cable',
         name='USB-C to GameCube Cable', fits=['gcu'], paints={0: ['cable']}, cable='usbc'),

    # ---------- accessories (pick any number) ----------
    dict(id='hard-case', slot='accessories', store='hhl', handle='controller-hard-case-for-nintendo-switch-pro-and-gamecube', name='Controller Hard Case', fits=['oem', 'gcu']),
    dict(id='bbc-case', slot='accessories', store='bbc', handle='gamecube-protective-case', name='GameCube Protective Case', fits=['oem', 'gcu']),
    dict(id='adapter', slot='accessories', store='hhl', handle='gamecube-controller-adapter-for-nintendo-switch', name='GameCube Adapter for Switch & PC', fits=['oem', 'gcu']),
    dict(id='gc-pocket', slot='accessories', store='hhl', handle='4-port-gc-pocket-adapter-gamecube-to-usb-c-controller-adapter-diy-kit', name='GC Pocket+ 4-Port Adapter Kit', fits=['oem', 'gcu']),
    dict(id='extension', slot='accessories', store='hhl', handle='6-foot-extension-cable-for-gamecube-controller', name='6 ft Extension Cable', fits=['oem', 'gcu']),
    dict(id='torx-kit', slot='accessories', store='hhl', handle='torx-screw-kit-gamecube-controller', name='Torx Screw Kit', fits=['oem']),
    dict(id='gcu-screws', slot='accessories', store='hhl', handle='gc-ultimate-screw-set-screws-light-springs', name='Steel Screw Kit', fits=['gcu']),
    dict(id='gcu-gate-screws', slot='accessories', store='hhl', handle='colorway-gateplate-screws-gc-ultimate', name='Colored Gate Plate Screws', fits=['gcu']),
    dict(id='gcu-stand', slot='accessories', store='hhl', handle='gc-ultimate-stand', name='GC Ultimate Stand', fits=['gcu']),
]

# Color names used by the stores, mapped to a render color and finish.
COLORS = {
    'indigo': '#4a4aa0', 'emerald blue': '#178f99', 'fire red': '#d42a2a', 'spice orange': '#ea7a2c',
    'bone white': '#e8e2d2', 'symphonic green': '#9cc83f', 'charcoal black': '#2b2b30',
    'black': '#1d1d22', 'jet black': '#17171b', 'dyed black': '#1a1a1e', 'white': '#f0f0f2', 'light gray': '#c9c9d1', 'light grey': '#c9c9d1',
    'dark grey': '#55565e', 'platinum silver': '#c6c9d0', 'platinum': '#c6c9d0', 'black & silver': '#2a2a30',
    'warm red': '#c63c3c', 'red': '#cc2233', 'scarlet red': '#c8202f', 'blue': '#2449c6', 'green': '#1f9e57',
    'orange': '#f27a1c', 'yellow': '#f5c518', 'purple': '#6c3fbd', 'pink': '#f39ac0', 'cherry blossom pink': '#f4b5c7',
    'cherry blossoms pink': '#f4b5c7', 'atomic purple': '#7a4fc4', 'emerald green': '#1fb46b', 'lime green': '#8fd13f',
    'teal': '#20b2aa', 'light blue': '#6fc8f2', 'bluebell': '#7d8fe8', 'chameleon purple blue': '#6a5cd8',
    'chrome gold': '#d6a838', 'chrome silver': '#cdd2da', 'midnight opal': '#2b2f5a', 'cool opal': '#a9d6e5',
    'solar system': '#2a2050', 'cosmic purple': '#5a2d91', 'grape candy': '#8c4fd0', 'blueberry candy': '#4a6ee0',
    'strawberry candy': '#f0708a', 'glow in the dark': '#c4f7a8', 'clear': '#e4eef4', 'transparent': '#e4eef4',
}


def color_for(name):
    raw = name.lower()
    finish = 'solid'
    if re.search(r'clear|transparent|translucent|crystal|atomic', raw) and not raw.endswith(' / clear'):
        finish = 'clear'
    if re.search(r'chrome|chameleon|opal|gold', raw):
        finish = 'metal'
    if 'glow' in raw:
        finish = 'glow'
    key = re.sub(r'\(.*?\)', '', raw)
    key = re.sub(r'\b(clear|transparent|translucent|crystal|gradient)\b', '', key).strip(' /-')
    key = key.split(' / ')[0].strip()
    hexv = COLORS.get(key) or COLORS.get(raw.split(' / ')[0].strip())
    if not hexv:
        for k in sorted(COLORS, key=len, reverse=True):
            if k in raw:
                hexv = COLORS[k]
                break
    if finish == 'clear' and re.search(r'(clear|crystal) black', raw):
        hexv = '#3a3a46'
    if not hexv and finish == 'clear':
        hexv = COLORS['clear']
    return hexv, finish


def fetch(store, handle):
    url = f"{STORES[store]['base']}/products/{handle}.js"
    req = urllib.request.Request(url, headers={'User-Agent': 'controller-forge-catalog/1.0', 'Accept': 'application/json'})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except Exception as e:  # network hiccup: back off and retry
            if attempt == 3:
                raise RuntimeError(f'{url}: {e}')
            time.sleep(2 ** attempt)


def image(src, width=240):
    if not src:
        return None
    src = src if src.startswith('http') else 'https:' + src
    return src + ('&' if '?' in src else '?') + f'width={width}'


def build_product(cfg):
    store = cfg['store']
    base = STORES[store]['base']
    out = {k: cfg[k] for k in ('id', 'slot', 'store', 'name', 'fits') if k in cfg}
    for k in ('note', 'platform', 'board', 'cable'):
        if k in cfg:
            out[k] = cfg[k]

    if 'group' in cfg:  # several listings -> one product, one color per listing
        values, variants = [], []
        for i, handle in enumerate(cfg['group']):
            p = fetch(store, handle)
            v = p['variants'][0]
            label = p['title'].split(' - ')[-1].strip()
            hexv, finish = color_for(label)
            values.append({'name': label, 'hex': hexv, 'finish': finish})
            variants.append({'o': [i], 'price': v['price'] / 100, 'was': (v['compare_at_price'] or 0) / 100 or None,
                             'soldOut': not v['available'], 'url': f'{base}/products/{handle}',
                             'img': image(p.get('featured_image'))})
        out['options'] = [{'name': 'Color', 'values': values, 'paints': cfg['paints'][0]}]
        out['variants'] = variants
        out['url'] = variants[0]['url']
        out['img'] = variants[0]['img']
        return out

    p = fetch(store, cfg['handle'])
    out['url'] = f"{base}/products/{cfg['handle']}"
    out['img'] = image(p.get('featured_image'))
    paints = cfg.get('paints', {})
    options = []
    keep = []  # indices of options with more than one value
    for i, opt in enumerate(p['options']):
        if len(opt['values']) < 2:
            continue
        keep.append(i)
        label = {'Gate Plate Set - GC Ultimate (Color)': 'Gate plate color', 'Shell Kit - GC Ultimate (Color)': 'Shell color',
                 'Cable-End Plug': 'Plug color'}.get(opt['name'], opt['name'].strip())
        o = {'name': label, 'values': []}
        is_color = i in paints
        for val in opt['values']:
            entry = {'name': val}
            if is_color:
                entry['hex'], entry['finish'] = color_for(val)
            o['values'].append(entry)
        if is_color:
            o['paints'] = paints[i]
        options.append(o)
    out['options'] = options
    if 'all' in paints:  # single-color product
        hexv, finish = color_for(cfg.get('fixed_color', ''))
        out['look'] = {'hex': hexv, 'finish': finish, 'paints': paints['all']}

    variants = []
    for v in p['variants']:
        vals = [v.get(f'option{i + 1}') for i in range(3)]
        o = [p['options'][i]['values'].index(vals[i]) for i in keep]
        img = image((v.get('featured_image') or {}).get('src'))
        variants.append({'o': o, 'price': v['price'] / 100, 'was': (v['compare_at_price'] or 0) / 100 or None,
                         'soldOut': not v['available'], **({'img': img} if img else {})})
    # drop "was" prices that are not real discounts
    for v in variants:
        if not v['was'] or v['was'] <= v['price']:
            v.pop('was')
    out['variants'] = variants
    return out


def main():
    root = Path(__file__).resolve().parent.parent
    products = []
    for cfg in PRODUCTS:
        try:
            prod = build_product(cfg)
            for v in prod['variants']:
                if v.get('was') is None:
                    v.pop('was', None)
            products.append(prod)
            prices = sorted({v['price'] for v in prod['variants']})
            print(f"ok  {cfg['id']:<16} {len(prod['variants']):>3} variants  ${prices[0]:.2f}-{prices[-1]:.2f}")
        except Exception as e:
            print(f'ERR {cfg["id"]}: {e}', file=sys.stderr)
        time.sleep(0.3)
    missing = [p['id'] for p in products for o in p['options'] for v in o['values'] if 'paints' in o and not v.get('hex')]
    if missing:
        print('colors without a hex mapping in:', sorted(set(missing)), file=sys.stderr)
    stamp = datetime.date.today().isoformat()
    js = (
        '// Generated by tools/build_catalog.py from live store data. Do not edit by hand: run the script again.\n'
        f'export const FETCHED_AT = {json.dumps(stamp)};\n'
        f'export const STORES = {json.dumps({k: {"name": v["name"], "url": v["base"]} for k, v in STORES.items()}, indent=2)};\n'
        f'export const PRODUCTS = {json.dumps(products, indent=1)};\n'
    )
    (root / 'js' / 'products.js').write_text(js)
    print(f'wrote {len(products)} products to js/products.js')


if __name__ == '__main__':
    main()
