"""Cut the magenta sprite sheets in assets/source/ into trimmed transparent PNGs in public/assets/sprites/.

Run: python3 -I scripts/art/cut_sheets.py <src_dir> <out_dir>
Needs numpy / scipy / pillow from ~/work/_tools/pylibs_env.
"""
import sys, os, json
sys.path.insert(0, os.path.expanduser('~/work/_tools/pylibs_env'))
import numpy as np
from PIL import Image
from scipy import ndimage

SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)

# sheet file -> rows of names (row-major, left to right)
SHEETS = {
    'asset_05_input_file_12.jpg': [['owl_normal', 'owl_flying', 'owl_hurt'],
                                   ['goose_normal', 'goose_flying', 'goose_hurt'],
                                   ['slingshot', 'pouch', 'band_loop']],
    'asset_06_input_file_13.jpg': [['cat_helmet_normal', 'cat_helmet_hurt', 'cat_helmet_defeated'],
                                   ['cat_boss_normal', 'cat_boss_hurt', 'cat_boss_defeated'],
                                   ['egg', 'nest', 'crate']],
    'asset_07_input_file_14.jpg': [['cat_small_normal', 'cat_small_hurt', 'cat_small_defeated'],
                                   ['cat_medium_normal', 'cat_medium_hurt', 'cat_medium_defeated'],
                                   ['cat_large_normal', 'cat_large_hurt', 'cat_large_defeated']],
    'asset_08_input_file_15.jpg': [['sparrow_normal', 'sparrow_flying', 'sparrow_hurt'],
                                   ['chicks_normal', 'chicks_flying', 'chicks_hurt'],
                                   ['hummingbird_normal', 'hummingbird_flying', 'hummingbird_hurt', 'chick_single_flying']],
    'asset_19_input_file_8.jpg': [['fx_feathers', 'fx_dust', 'fx_wood', 'fx_stone'],
                                  ['fx_ice', 'fx_glass', 'fx_explosion', 'star_gold', 'star_empty'],
                                  ['btn_play', 'btn_pause', 'btn_restart', 'btn_menu', 'btn_next', 'btn_map', 'btn_lock', 'btn_sound_on', 'btn_sound_off']],
}
for f, mat in [('asset_09_input_file_16.jpg', 'glass'), ('asset_10_input_file_17.jpg', 'stone'),
               ('asset_11_input_file_18.jpg', 'ice'), ('asset_12_input_file_19.jpg', 'wood')]:
    SHEETS[f] = [[f'{mat}_{shape}_{st}' for st in ('intact', 'cracked', 'broken')]
                 for shape in ('square', 'plank', 'triangle', 'circle')]


def key_out(img):
    a = np.asarray(img.convert('RGB')).astype(np.float32)
    h, w, _ = a.shape
    border = np.concatenate([a[:6].reshape(-1, 3), a[-6:].reshape(-1, 3), a[:, :6].reshape(-1, 3), a[:, -6:].reshape(-1, 3)])
    bg = np.median(border, axis=0)
    # "magenta-ness": high R and B, low G. Distance in a chroma-weighted space.
    d = np.sqrt(((a - bg) ** 2 * np.array([1.0, 1.4, 1.0])).sum(-1))
    lo, hi = 70.0, 150.0
    alpha = np.clip((d - lo) / (hi - lo), 0, 1)
    # pixels whose hue is still magenta (R,B >> G) get extra transparency (JPEG fringe)
    mag = np.minimum(a[..., 0], a[..., 2]) - a[..., 1]
    alpha = np.where((mag > 120) & (alpha < 1), alpha * 0.5, alpha)
    # un-premultiply the background colour out of the semi-transparent edge
    sa = np.maximum(alpha, 1e-3)[..., None]
    fg = (a - (1 - sa) * bg) / sa
    fg = np.clip(fg, 0, 255)
    # remaining spill on opaque-ish edge pixels: pull G up toward min(R,B)
    edge = (alpha < 0.98) | (ndimage.binary_erosion(alpha > 0.5, iterations=2) == 0)
    spill = edge & (mag > 40)
    m = np.minimum(fg[..., 0], fg[..., 2])
    fg[..., 0] = np.where(spill, np.minimum(fg[..., 0], fg[..., 1] + 40), fg[..., 0])
    fg[..., 2] = np.where(spill, np.minimum(fg[..., 2], fg[..., 1] + 40), fg[..., 2])
    # shrink the alpha by ~1px to drop the last fringe
    hard = alpha > 0.5
    alpha = np.where(ndimage.binary_erosion(hard, iterations=1), alpha, alpha * 0.6)
    return fg, alpha


def components(alpha, grow):
    mask = alpha > 0.35
    mask = ndimage.binary_opening(mask, iterations=1)
    grown = ndimage.binary_dilation(mask, iterations=grow)
    lab, n = ndimage.label(grown)
    out = []
    for i, sl in enumerate(ndimage.find_objects(lab)):
        if sl is None:
            continue
        sub = (lab[sl] == i + 1) & mask[sl]
        area = sub.sum()
        if area < 900:
            continue
        out.append((sl, i + 1, area))
    return lab, mask, out


report = {}
for f, rows in SHEETS.items():
    img = Image.open(os.path.join(SRC, f))
    fg, alpha = key_out(img)
    grow = 14 if 'asset_19' in f or 'asset_07' in f or 'asset_06' in f else 8
    lab, mask, comps = components(alpha, grow)
    # cluster into rows by centre y
    items = []
    for sl, idx, area in comps:
        cy = (sl[0].start + sl[0].stop) / 2
        cx = (sl[1].start + sl[1].stop) / 2
        items.append((cy, cx, sl, idx))
    # split wide blobs (two touching buttons) at the emptiest column
    nxt = lab.max() + 1
    fixed = []
    for cy, cx, sl, idx in items:
        h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        if "asset_19" in f and w > 1.7 * h and h > 100:
            col = (mask[sl] & (lab[sl] == idx)).sum(0)
            mid = w // 2
            cut = int(np.argmin(col[mid - w // 6: mid + w // 6]) + mid - w // 6)
            sub = lab[sl]
            region = sub == idx
            right = np.zeros_like(region); right[:, cut:] = True
            sub[region & right] = nxt
            for j, (a0, a1) in enumerate([(0, cut), (cut, w)]):
                nsl = (sl[0], slice(sl[1].start + a0, sl[1].start + a1))
                fixed.append((cy, (nsl[1].start + nsl[1].stop) / 2, nsl, idx if j == 0 else nxt))
            nxt += 1
        else:
            fixed.append((cy, cx, sl, idx))
    items = sorted(fixed)
    clusters = []
    for it in items:
        if clusters and abs(it[0] - np.mean([c[0] for c in clusters[-1]])) < 60:
            clusters[-1].append(it)
        else:
            clusters.append([it])
    got = [len(c) for c in clusters]
    want = [len(r) for r in rows]
    report[f] = {'got': got, 'want': want}
    if got != want:
        print('MISMATCH', f, got, want)
        for c in clusters:
            print('   row', [(int(i[0]), int(i[1]), i[2][0].stop - i[2][0].start, i[2][1].stop - i[2][1].start) for i in c])
        continue
    for names, cl in zip(rows, clusters):
        cl.sort(key=lambda t: t[1])
        for name, (cy, cx, sl, idx) in zip(names, cl):
            y0, y1, x0, x1 = sl[0].start, sl[0].stop, sl[1].start, sl[1].stop
            sel = (lab[y0:y1, x0:x1] == idx)
            a = alpha[y0:y1, x0:x1] * sel
            rgba = np.dstack([fg[y0:y1, x0:x1], a * 255]).astype(np.uint8)
            im = Image.fromarray(rgba, 'RGBA')
            bb = im.getbbox()
            im = im.crop(bb)
            im.save(os.path.join(OUT, name + '.png'), optimize=True)
print(json.dumps(report))
