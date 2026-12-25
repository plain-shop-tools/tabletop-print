# Renders the PDF at 254 dpi (10 px = 1 mm) and rebuilds the map from its pages.
import subprocess, sys, glob, os
from PIL import Image, ImageChops, ImageStat
os.makedirs('/tmp/tp-pdf/r', exist_ok=True)
for f in glob.glob('/tmp/tp-pdf/r/*'): os.remove(f)
subprocess.run(['pdftoppm','-r','254','-png','/tmp/tp-pdf/map.pdf','/tmp/tp-pdf/r/p'],check=True)
pages=[Image.open(f).convert('RGB') for f in sorted(glob.glob('/tmp/tp-pdf/r/p*.png'))]
print('pages',len(pages),pages[0].size)
src=Image.open('/tmp/tp-img/crypt 30x20.jpg').convert('RGB'); W,H=pages[0].size
land=W>H; pw,ph=(297,210) if land else (210,297); room=lambda a:int((a-16-8)//25.4)*25.4
sx,sy=room(pw),room(ph); mw,mh=30*25.4,20*25.4
import math
cols=math.ceil((mw-8)/sx-1e-6); rows=math.ceil((mh-8)/sy-1e-6); print('grid',cols,rows)
full=src.resize((round(mw*10),round(mh*10)),Image.LANCZOS); i=1; worst=0
for r in range(rows):
  for c in range(cols):
    if (c,r)==(1,1): continue
    w=min(sx+8,mw-c*sx); h=min(sy+8,mh-r*sy); pg=pages[i]; i+=1
    # compare the middle, away from the dashed glue lines
    box=(80+20,80+20,round(80+min(w,sx)*10)-20,round(80+min(h,sy)*10)-20); got=pg.crop(box)
    ox,oy=round(c*sx*10)+20,round(r*sy*10)+20; want=full.crop((ox,oy,ox+got.width,oy+got.height))
    d=ImageStat.Stat(ImageChops.difference(got,want)).mean; shift=ImageStat.Stat(ImageChops.difference(got,full.crop((ox+10,oy,ox+10+got.width,oy+got.height)))).mean
    worst=max(worst,max(d)); 
    if c==0 and r==0: print('diff',[round(x,2) for x in d],'if 1 mm off',[round(x,2) for x in shift])
print('worst page difference',round(worst,2),'pages used',i,'of',len(pages))
