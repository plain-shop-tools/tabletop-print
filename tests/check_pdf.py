# Run after npm test; needs Pillow and poppler. Renders the PDF at 254 dpi (10 px = 1 mm) and rebuilds the map from its pages.
import subprocess, sys, glob, os
from PIL import Image, ImageChops, ImageStat
HERE=os.path.dirname(os.path.abspath(__file__)); T=os.path.join(HERE,'..','build','test'); R=os.path.join(T,'r'); os.makedirs(R, exist_ok=True)
for f in glob.glob(R+'/*'): os.remove(f)
subprocess.run(['pdftoppm','-r','254','-png',T+'/map.pdf',R+'/p'],check=True)
pages=[Image.open(f).convert('RGB') for f in sorted(glob.glob(R+'/p*.png'))]
print('pages',len(pages),pages[0].size)
src=Image.open(HERE+'/images/crypt 30x20.jpg').convert('RGB'); W,H=pages[0].size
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

# Measures the printed lines at 20 px to the millimetre: the box on the plan and the ruler on a page.
subprocess.run(['pdftoppm','-r','508','-gray','-png','-f','1','-l','2',T+'/map.pdf',R+'/big'],check=True)
plan,page=[Image.open(f).convert('L') for f in sorted(glob.glob(R+'/big*.png'))]
def runs(im,box,least):
  """Longest dark run in each pixel row of the box, in mm."""
  a=im.crop([round(v*20) for v in box]).point(lambda v:255 if v<128 else 0); w,h=a.size; px=a.load(); best=0
  for y in range(h):
    run=0
    for x in range(w):
      run=run+1 if px[x,y] else 0; best=max(best,run)
  return best/20
box=runs(plan,(10,15,45,70),20); line=runs(page,(5,ph-8,150,ph-4),50)
print('box on the plan, mm',box,'ruler on a page, mm',line)
assert abs(box-25.4)<0.35 and abs(line-100)<0.35, 'printed size is wrong'
assert worst<6, 'a page does not match the map'
