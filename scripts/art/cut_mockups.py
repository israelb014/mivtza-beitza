"""Cut UI pieces that only exist inside the mockups (wooden panels, wooden round buttons, map nodes).

GrabCut refines a rough hand-placed polygon so the outline of each piece is kept and the scene behind it dropped.
Run: python3.11 -I scripts/art/cut_mockups.py <src_dir> <out_dir>
"""
import sys, os
sys.path.insert(0, os.path.expanduser('~/work/_tools/pylibs_env'))
import numpy as np
import cv2
from PIL import Image

SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
M = {
    'title': 'asset_01_input_file_0.jpg', 'map': 'asset_02_input_file_1.jpg',
    'complete': 'asset_16_input_file_5.jpg', 'failed': 'asset_17_input_file_6.jpg', 'pause': 'asset_18_input_file_7.jpg',
}


def load(k):
    return cv2.imread(os.path.join(SRC, M[k]))


def grabcut_poly(img, poly, band=10, iters=6, bg_extra=()):
    h, w = img.shape[:2]
    poly = np.array(poly, np.int32)
    inside = np.zeros((h, w), np.uint8)
    cv2.fillPoly(inside, [poly], 1)
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (band * 2 + 1, band * 2 + 1))
    sure_fg = cv2.erode(inside, k)
    maybe = cv2.dilate(inside, k)
    mask = np.full((h, w), cv2.GC_BGD, np.uint8)
    mask[maybe == 1] = cv2.GC_PR_BGD
    mask[inside == 1] = cv2.GC_PR_FGD
    mask[sure_fg == 1] = cv2.GC_FGD
    for p in bg_extra:
        m2 = np.zeros((h, w), np.uint8)
        cv2.fillPoly(m2, [np.array(p, np.int32)], 1)
        mask[m2 == 1] = cv2.GC_BGD
    bgd = np.zeros((1, 65), np.float64); fgd = np.zeros((1, 65), np.float64)
    cv2.grabCut(img, mask, None, bgd, fgd, iters, cv2.GC_INIT_WITH_MASK)
    a = np.where((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
    # keep the biggest blob, fill holes, soften 1px
    n, lab, stats, _ = cv2.connectedComponentsWithStats(a)
    if n > 1:
        big = 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])
        a = np.where(lab == big, 255, 0).astype(np.uint8)
    ff = a.copy(); hm = np.zeros((h + 2, w + 2), np.uint8)
    cv2.floodFill(ff, hm, (0, 0), 255)
    a = a | cv2.bitwise_not(ff)
    a = cv2.GaussianBlur(a, (3, 3), 0)
    return a


def save(img, a, name, box=None):
    rgba = np.dstack([cv2.cvtColor(img, cv2.COLOR_BGR2RGB), a])
    im = Image.fromarray(rgba, 'RGBA')
    bb = box or im.getbbox()
    OFFS[name] = [int(bb[0]), int(bb[1]), int(bb[2] - bb[0]), int(bb[3] - bb[1])]
    im = im.crop(bb)
    im.save(os.path.join(OUT, name + '.png'), optimize=True)
    return im.size


def circle(img, cx, cy, r, name):
    h, w = img.shape[:2]
    a = np.zeros((h * 4, w * 4), np.uint8)
    cv2.circle(a, (cx * 4, cy * 4), r * 4, 255, -1, cv2.LINE_AA)
    a = cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA)
    return save(img, a, name, (cx - r - 1, cy - r - 1, cx + r + 2, cy + r + 2))


def rounded(img, x0, y0, x1, y1, rad, name):
    h, w = img.shape[:2]
    S = 4
    a = np.zeros((h * S, w * S), np.uint8)
    cv2.rectangle(a, ((x0 + rad) * S, y0 * S), ((x1 - rad) * S, y1 * S), 255, -1)
    cv2.rectangle(a, (x0 * S, (y0 + rad) * S), (x1 * S, (y1 - rad) * S), 255, -1)
    for cx, cy in [(x0 + rad, y0 + rad), (x1 - rad, y0 + rad), (x0 + rad, y1 - rad), (x1 - rad, y1 - rad)]:
        cv2.circle(a, (cx * S, cy * S), rad * S, 255, -1, cv2.LINE_AA)
    a = cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA)
    return save(img, a, name, (x0, y0, x1 + 1, y1 + 1))


def ellipse(img, cx, cy, rx, ry, name):
    h, w = img.shape[:2]
    S = 4
    a = np.zeros((h * S, w * S), np.uint8)
    cv2.ellipse(a, (cx * S, cy * S), (rx * S, ry * S), 0, 0, 360, 255, -1, cv2.LINE_AA)
    a = cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA)
    return save(img, a, name, (cx - rx - 1, cy - ry - 1, cx + rx + 2, cy + ry + 2))


def gc_box(img, x0, y0, x1, y1, name, iters=5):
    """GrabCut a small object inside a box (rect init)."""
    mask = np.zeros(img.shape[:2], np.uint8)
    bgd = np.zeros((1, 65), np.float64); fgd = np.zeros((1, 65), np.float64)
    cv2.grabCut(img, mask, (x0, y0, x1 - x0, y1 - y0), bgd, fgd, iters, cv2.GC_INIT_WITH_RECT)
    a = np.where((mask == 1) | (mask == 3), 255, 0).astype(np.uint8)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(a)
    if n > 1:
        big = 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])
        a = np.where(lab == big, 255, 0).astype(np.uint8)
    a = cv2.GaussianBlur(a, (3, 3), 0)
    return save(img, a, name)


OFFS = {}
job = sys.argv[3] if len(sys.argv) > 3 else 'all'
sizes = {}
if job in ('all', 'buttons'):
    t = load('title'); mp = load('map'); pz = load('pause')
    sizes['btn_settings'] = circle(t, 71, 72, 46, 'btn_settings')
    sizes['btn_home'] = rounded(mp, 21, 21, 81, 81, 14, 'btn_home')
    sizes['btn_back'] = rounded(mp, 97, 21, 157, 81, 14, 'btn_back')
    sizes['btn_music'] = circle(pz, 672, 582, 52, 'btn_music')
    sizes['btn_gear'] = circle(pz, 803, 582, 52, 'btn_gear')
    sizes['node_wood'] = ellipse(mp, 174, 343, 39, 31, 'node_wood')
    sizes['node_gold'] = ellipse(mp, 256, 617, 40, 33, 'node_gold')
if job in ('all', 'panels'):
    pz = load('pause')
    sizes['panel_pause'] = save(pz, grabcut_poly(pz, [
        (404, 168), (448, 150), (470, 118), (598, 100), (610, 72), (672, 54), (734, 72), (746, 100), (874, 118), (896, 150), (940, 168),
        (940, 700), (404, 700)], band=12, bg_extra=[[(0, 0), (402, 0), (402, 756), (0, 756)], [(944, 0), (1344, 0), (1344, 756), (944, 756)]]), 'panel_pause')
    cp = load('complete')
    sizes['panel_complete'] = save(cp, grabcut_poly(cp, [
        (246, 392), (318, 352), (330, 322), (470, 300), (600, 292), (750, 292), (880, 300), (1015, 320), (1025, 352), (1098, 392),
        (1048, 470), (990, 448), (1000, 610), (1030, 628), (1030, 676), (312, 676), (312, 628), (345, 610), (352, 448), (296, 470)],
        band=14), 'panel_complete')
    fl = load('failed')
    sizes['panel_failed'] = save(fl, grabcut_poly(fl, [
        (372, 100), (420, 88), (510, 60), (672, 44), (835, 60), (925, 88), (972, 100), (972, 215), (1050, 285), (1000, 352), (972, 340),
        (972, 668), (372, 668), (372, 340), (345, 352), (292, 285), (372, 215)], band=14), 'panel_failed')
for k, v in sizes.items():
    print(k, v)

# ---- post fixes ----
if job in ('all', 'panels'):
    p = os.path.join(OUT, 'panel_pause.png'); im = np.array(Image.open(p))
    im[170:330, :31] = im[400:560, :31]   # peeking sparrow wing over the left post: copy clean post from below
    Image.fromarray(im).save(p, optimize=True)
    p = os.path.join(OUT, 'panel_failed.png'); im = np.array(Image.open(p))
    im[560:, 600:, 3] = np.where(im[560:, 600:, 0] > 200, 0, im[560:, 600:, 3])  # hummingbird beak tip
    Image.fromarray(im).save(p, optimize=True)
    # complete panel: paint out the baked check marks so the real egg count can go there
    p = os.path.join(OUT, 'panel_complete.png'); im = np.array(Image.open(p))
    rgb = cv2.cvtColor(im[..., :3], cv2.COLOR_RGB2BGR)
    m = np.zeros(rgb.shape[:2], np.uint8); m[208:254, 508:632] = 255
    rgb = cv2.inpaint(rgb, m, 9, cv2.INPAINT_TELEA)
    im[..., :3] = cv2.cvtColor(rgb, cv2.COLOR_BGR2RGB)
    Image.fromarray(im).save(p, optimize=True)
if job in ('all', 'buttons'):
    mp = load('map')
    sizes['map_tabs'] = rounded(mp, 455, 0, 889, 104, 18, 'map_tabs')
    print('map_tabs', sizes['map_tabs'])

import json
lay = os.path.join(os.path.dirname(OUT.rstrip('/')), '..', '..', 'src', 'data', 'mockup-boxes.json')
old = json.load(open(lay)) if os.path.exists(lay) else {}
old.update(OFFS)
json.dump(old, open(lay, 'w'), indent=1)
