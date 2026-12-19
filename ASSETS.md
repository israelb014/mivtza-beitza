# Art — מבצע ביצה

All art comes from the supplied asset pack (`assets/source/`, 20 images at 1344×756). Nothing is drawn by hand
in code except text, the dotted aim line, the stretched band, the HUD plates behind numbers and particle motion.

## How the pack was turned into game files
The pack arrived as magenta sprite sheets plus mockups (no ready PNGs), so the sheets are cut by scripts:

| Script | What it does | Output |
|---|---|---|
| `scripts/art/cut_sheets.py` | chroma-keys the magenta sheets, groups each sprite, names it by grid position | `public/assets/sprites/*.png` (103 sprites + `band_strip.png`) |
| `scripts/art/cut_mockups.py` | GrabCut on hand-placed outlines: pause / complete / failed panels, wooden round buttons, map nodes, world tabs | `public/assets/ui/*.png`, `src/data/mockup-boxes.json` |
| `scripts/art/backgrounds.py` | copies the 3 world backgrounds, detects each one's ground line, builds the raised slingshot ground (a warp of the picture's own ground), the world-map backdrop and the sky strips | `public/assets/bg/*`, `src/data/ground.json` |
| `scripts/art/manifest.mjs` | lists the art for the loader | `src/data/manifest.json` |

Python: Blender's bundled 3.11 with numpy / scipy / opencv / pillow from `~/work/_tools/pylibs_env`.

## Sprite names
- Birds: `sparrow|chicks|hummingbird|owl|goose` + `_normal|_flying|_hurt`, `chick_single_flying`
- Cats: `cat_small|medium|helmet|large|boss` + `_normal|_hurt|_defeated`
- Blocks: `glass|ice|wood|stone` + `_square|_plank|_triangle|_circle` + `_intact|_cracked|_broken`, `crate`
- Props: `slingshot`, `pouch`, `band_strip`, `egg`, `nest`
- FX: `fx_feathers`, `fx_dust`, `fx_wood`, `fx_stone`, `fx_ice`, `fx_glass`, `fx_explosion`, `star_gold`, `star_empty`
- Buttons: `btn_play|pause|restart|menu|next|map|lock|sound_on|sound_off`; from mockups: `btn_settings`, `btn_home`, `btn_back`, `btn_music`, `btn_gear`
- Backgrounds: `bg_meadow`, `bg_desert`, `bg_snow`, `mound_*`, `sky_*`, `map_bg`

## Mockups
`assets/mockups/01_title … 08_pause.jpg` are the target screens (kept out of the build).
