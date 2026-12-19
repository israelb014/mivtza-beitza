import sys, os, glob
sys.path.insert(0, os.path.expanduser('~/work/_tools/pylibs_env'))
from PIL import Image, ImageDraw
d, out = sys.argv[1], sys.argv[2]
bgc = tuple(int(x) for x in (sys.argv[3] if len(sys.argv) > 3 else '40,90,60').split(','))
fs = sorted(glob.glob(d + '/*.png'))
cell = 150; cols = 9
rows = (len(fs) + cols - 1) // cols
sheet = Image.new('RGB', (cols * cell, rows * cell), bgc)
dr = ImageDraw.Draw(sheet)
for i, f in enumerate(fs):
    im = Image.open(f); im.thumbnail((cell - 10, cell - 22))
    x, y = (i % cols) * cell, (i // cols) * cell
    sheet.paste(im, (x + (cell - im.width) // 2, y + 18), im)
    dr.text((x + 3, y + 2), os.path.basename(f)[:-4][:22], fill=(255, 255, 255))
sheet.save(out)
