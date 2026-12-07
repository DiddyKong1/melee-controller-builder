# Controller Forge

Plan a custom GameCube controller for Melee from real parts, the way PC Part Picker works for PCs. You pick a shell, buttons, sticks, a motherboard, mods, a cable and accessories. The 3D controller updates to match, and the cart adds up one total across every store, with a Buy link for each part.

Live site: https://diddykong1.github.io/melee-controller-builder/

## Real parts and prices

Every product, color, price, stock status and photo comes from live store listings:

- [Hand Held Legend](https://handheldlegend.com): GC Ultimate parts, Bald ABXY, split D-pad, ergonomic triggers, shells, cables and more
- [eXtremeRate](https://extremerate.com): faceplate and backplate shells, full button sets
- [Battle Beaver Customs](https://battlebeavercustoms.com): Phob drop-in board, parts kits, paracord cables, stickbox parts

The builder knows which parts fit an original GameCube controller and which fit the GC Ultimate. It only shows parts that fit the controller you start from.

### Refresh prices

All three stores run Shopify, so prices come straight from their product JSON:

```sh
python3 tools/build_catalog.py
```

This rewrites `js/products.js` with today's prices and stock. To add a part, add an entry to `PRODUCTS` in `tools/build_catalog.py` (store, product handle, slot, what it fits, which 3D parts its color applies to), then run the script again.

## Run it locally

It's a static site with no build step. Three.js is included in `vendor/`.

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

## Files

- `index.html`, `css/styles.css`: page and layout
- `js/app.js`: picks, compatibility, cart, presets, share links
- `js/catalog.js`: slots, tabs, stock colors, presets
- `js/products.js`: generated product data (do not edit by hand)
- `js/controller3d.js`: the procedural 3D controller (body sculpted from signed distance fields with marching cubes)
- `tools/build_catalog.py`: fetches the store data
- `vendor/`: three.js r170 (MIT, see `vendor/three-LICENSE`)

Controller Forge is a fan project. It isn't affiliated with Nintendo or with any of the stores.
