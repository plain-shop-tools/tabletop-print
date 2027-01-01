# Draws the pictures in tests/images (needs Pillow): a floor map with a known grid, a phone-style rotated photo, and token art.
import sys, random, os
from PIL import Image, ImageDraw
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'images'); os.makedirs(out, exist_ok=True); random.seed(4)
def floor(cols, rows, px, line, name, noise=True):
    im = Image.new('RGB', (cols*px, rows*px), (120, 108, 92)); d = ImageDraw.Draw(im)
    if noise:
        for _ in range(cols*rows*3):
            x, y, r = random.randrange(im.width), random.randrange(im.height), random.randrange(2, px//3)
            c = random.randrange(80, 150); d.ellipse((x-r, y-r, x+r, y+r), fill=(c, c-10, c-24))
    for _ in range(cols//3):
        x, y = random.randrange(cols-4)*px, random.randrange(rows-4)*px
        d.rectangle((x, y, x+3*px, y+3*px), fill=(66, 58, 50), outline=(30, 26, 22), width=5)
    if line:
        for c in range(cols+1): d.line((c*px, 0, c*px, im.height), fill=(40, 36, 32), width=line)
        for r in range(rows+1): d.line((0, r*px, im.width, r*px), fill=(40, 36, 32), width=line)
    # Corner markers show whether anything is cut off or turned round.
    for i, c in enumerate([(220, 30, 30), (30, 170, 60), (40, 80, 230), (240, 200, 20)]):
        x = 0 if i % 2 == 0 else im.width-px; y = 0 if i < 2 else im.height-px
        d.rectangle((x+8, y+8, x+px-8, y+px-8), fill=c)
    im.save(f'{out}/{name}', quality=90); return im
floor(30, 20, 70, 2, 'crypt 30x20.jpg'); floor(24, 36, 50, 1, 'tower.png'); floor(20, 20, 64, 0, 'no grid.jpg')
im = floor(12, 8, 60, 2, 'x.jpg'); e = Image.Exif(); e[0x0112] = 6
im.rotate(90, expand=True).save(f'{out}/turned.jpg', exif=e); os.remove(f'{out}/x.jpg')
for i, c in enumerate([(170, 40, 40), (50, 120, 60), (60, 70, 160)]):
    t = Image.new('RGBA', (400, 520), (0, 0, 0, 0)); d = ImageDraw.Draw(t)
    d.ellipse((130, 10, 270, 150), fill=(230, 190, 150)); d.polygon([(200, 140), (60, 510), (340, 510)], fill=c); d.rectangle((300, 60, 316, 500), fill=(110, 80, 40))
    t.save(f'{out}/hero{i+1}.png')
