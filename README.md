# Controller Forge

A website for Melee players to design a custom GameCube controller. Your controller is shown in 3D, and each part you pick goes into a cart with a running total, much like PC Part Picker.

- **3D preview**: drag to rotate, scroll to zoom, and click any part (shell half, A/B/X/Y, Z, L/R, D-pad, stick caps, cable) to open its options.
- **Customize**: front and back shell colors, every button and trigger, stick caps, mods (notches, PhOB, Hall-effect sensors, trigger plugs, snapback, tactile Z, rumble removal…), cables, and extras. Colors come in solid, translucent, metallic and glow finishes. A translucent shell shows the board inside.
- **Cart**: every custom part becomes a priced line item. Remove a line to put that part back to stock. Copy the whole parts list as text.
- **Presets, saving and sharing**: start from a preset, name your build, and share it as a link. Your build is also saved in your browser.

## Run it

It's a static site with no build step. Three.js is included in `vendor/`.

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

Any static host works, GitHub Pages included.

## Change parts and prices

Everything for sale is defined in `js/catalog.js`: swatches, price tiers per finish, mods (with `requires` / `conflicts`), cables, extras and presets. The prices there are placeholders.

## Files

- `index.html`, `css/styles.css`: page and layout
- `js/app.js`: state, panels, cart, share links
- `js/controller3d.js`: the procedural 3D controller (body sculpted from signed distance fields with marching cubes)
- `vendor/`: three.js r170 (MIT, see `vendor/three-LICENSE`)
