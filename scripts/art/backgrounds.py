"""Backgrounds: copy the three world backgrounds, detect each one's ground line, build the raised slingshot mound
from the background's own ground, and copy the mockups (kept out of the build) to assets/mockups/.

Ground detection: in the lower part of the picture we look for the strongest wide horizontal edge (the front
grass/snow/sand ridge that runs across the whole picture). The physics ground is placed a fixed distance in
front of it, where things in the mockups stand.
Run: python3.11 -I scripts/art/backgrounds.py <src_dir> <project_root>
"""
import sys, os, json, shutil
sys.path.insert(0, os.path.expanduser('~/work/_tools/pylibs_env'))
import numpy as np
import cv2
from PIL import Image, ImageFilter

SRC, ROOT = sys.argv[1], sys.argv[2]
BG = {'meadow': 'asset_20_input_file_9.jpg', 'desert': 'asset_03_input_file_10.jpg', 'snow': 'asset_04_input_file_11.jpg'}
MOCK = {'01_title': 'asset_01_input_file_0.jpg', '02_map': 'asset_02_input_file_1.jpg', '03_game_meadow': 'asset_13_input_file_2.jpg',
        '04_game_desert': 'asset_14_input_file_3.jpg', '05_game_snow': 'asset_15_input_file_4.jpg', '06_complete': 'asset_16_input_file_5.jpg',
        '07_failed': 'asset_17_input_file_6.jpg', '08_pause': 'asset_18_input_file_7.jpg'}
bgdir = os.path.join(ROOT, 'public/assets/bg'); os.makedirs(bgdir, exist_ok=True)
mdir = os.path.join(ROOT, 'assets/mockups'); os.makedirs(mdir, exist_ok=True)
for k, f in MOCK.items():
    shutil.copy(os.path.join(SRC, f), os.path.join(mdir, k + '.jpg'))

ground = {}
for name, f in BG.items():
    img = cv2.imread(os.path.join(SRC, f))
    h, w = img.shape[:2]
    shutil.copy(os.path.join(SRC, f), os.path.join(bgdir, f'bg_{name}.jpg'))
    gray = cv2.GaussianBlur(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype(np.float32), (5, 5), 0)
    gy = np.abs(cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3))
    # an edge counts for a row when it is strong in most columns (a ridge across the picture, not a rock)
    lo, hi = int(h * 0.72), int(h * 0.92)
    strong = (gy[lo:hi] > 12).astype(np.float32)
    # allow the ridge to wobble +-6px: max over a vertical window, then the share of columns hit
    win = np.array([strong[max(0, i - 6):i + 7].max(0).mean() for i in range(hi - lo)])
    ridge = lo + int(np.argmax(win))
    g = min(h - 40, ridge + 38)
    ground[name] = {'ridge': ridge, 'ground': g, 'top': [int(v) for v in img[0:4].reshape(-1, 3).mean(0)[::-1]]}
    # top strip used to extend the sky above the picture when the camera zooms out
    Image.open(os.path.join(SRC, f)).crop((0, 0, w, 4)).save(os.path.join(bgdir, f'sky_{name}.png'))

    # raised mound: the picture's own ground lifted by a smooth per-column warp (seamless at the right edge)
    RISE, MW, P1 = 72, 760, 400
    top = g - 26
    src = np.asarray(Image.open(os.path.join(SRC, f)).convert('RGB')).astype(np.float32)
    r = np.array([RISE if x <= P1 else RISE * (0.5 + 0.5 * np.cos(np.pi * min(1, (x - P1) / (MW - P1)))) for x in range(MW)])
    oh = h - (top - RISE)
    ys, xs = np.mgrid[0:oh, 0:MW].astype(np.float32)
    dy = ys + (top - RISE)
    start = top - r[None, :]
    sy = top + (dy - start) * (h - top) / (h - start)
    mapx, mapy = xs, np.clip(sy, 0, h - 1).astype(np.float32)
    warped = cv2.remap(src, mapx, mapy, cv2.INTER_LINEAR)
    alpha = np.clip((dy - start) + 0.5, 0, 1) * 255
    # darker lip along the lifted edge so the step reads (only where it is lifted)
    lift = (r / RISE)[None, :]
    lipd = np.clip(dy - start, 0, 10) / 10
    shade = 1 - 0.35 * (1 - lipd) * lift
    warped = warped * shade[..., None]
    out = np.dstack([np.clip(warped, 0, 255), alpha]).astype(np.uint8)
    Image.fromarray(out, 'RGBA').save(os.path.join(bgdir, f'mound_{name}.png'), optimize=True)
    top = top - RISE
    ground[name]['plateau'] = g - RISE
    ground[name]['plateauEnd'] = P1
    ground[name]['moundTop'] = top
json.dump(ground, open(os.path.join(ROOT, 'src/data/ground.json'), 'w'), indent=1)
print(json.dumps(ground))

# world map backdrop: the three backgrounds side by side, 900 px of each, cross-faded over 240 px
SEG, FADE = 900, 240
names = ['meadow', 'desert', 'snow']
total = SEG * 3
acc = np.zeros((756, total, 3), np.float32); wsum = np.zeros((756, total, 1), np.float32)
for i, n in enumerate(names):
    im = np.asarray(Image.open(os.path.join(bgdir, f'bg_{n}.jpg')).convert('RGB')).astype(np.float32)
    x0 = i * SEG - FADE // 2; x1 = (i + 1) * SEG + FADE // 2
    sx = (1344 - (x1 - x0)) // 2  # centre of the picture
    for x in range(max(0, x0), min(total, x1)):
        wgt = 1.0
        if i > 0 and x < i * SEG + FADE // 2: wgt = (x - x0) / FADE
        if i < 2 and x > (i + 1) * SEG - FADE // 2: wgt = min(wgt, (x1 - x) / FADE)
        acc[:, x] += im[:, sx + (x - x0)] * wgt
        wsum[:, x] += wgt
Image.fromarray((acc / np.maximum(wsum, 1e-3)).astype(np.uint8)).save(os.path.join(bgdir, 'map_bg.jpg'), quality=88)
print('map_bg', total)
