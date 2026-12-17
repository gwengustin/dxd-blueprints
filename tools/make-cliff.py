import os, random
from PIL import Image, ImageDraw, ImageFilter, ImageChops
random.seed(7)
SRC=os.path.join(os.path.dirname(__file__),'../../Hollow Knight sprites 1.5.12459/Architecture & Environment/Area specfic architecture/Howling Cliffs/')
OUT=os.path.join(os.path.dirname(__file__),'../public/v4/bench/places/cliff/cliff-montage.png')
W,H=1600,1000; TOP=int(.5*H); EDGE=int(.56*W)
def L(n):
    # keep only the main shape: other sprites' slivers on the cut-out's edges are not connected to it
    im=Image.open(SRC+n).convert('RGBA'); a=im.split()[3]
    m=a.point(lambda v:255 if v>30 else 0)
    cx,cy=im.width//2,im.height//2
    # seed: the opaque pixel nearest the centre
    seed=None
    for r in range(0,max(cx,cy)):
        for dx,dy in ((r,0),(-r,0),(0,r),(0,-r)):
            x,y=cx+dx,cy+dy
            if 0<=x<im.width and 0<=y<im.height and m.getpixel((x,y))==255: seed=(x,y);break
        if seed:break
    ImageDraw.floodfill(m,seed,128)
    keep=m.point(lambda v:255 if v==128 else 0).filter(ImageFilter.MaxFilter(5))
    im.putalpha(ImageChops.multiply(a,keep)); return im
def tint(im,col,k):
    r,g,b,a=im.split(); c=Image.new('RGB',im.size,col)
    rgb=Image.blend(Image.merge('RGB',(r,g,b)),c,k); return Image.merge('RGBA',(*rgb.split(),a))
def sc(im,s): return im.resize((max(1,int(im.width*s)),max(1,int(im.height*s))),Image.LANCZOS)
# sky: soft blue, lighter in the middle
bg=Image.new('RGBA',(W,H))
d=ImageDraw.Draw(bg)
for y in range(H):
    t=y/H; m=1-abs(t-.42)*1.9
    c=tuple(int(a+(b-a)*max(0,m)) for a,b in zip((24,32,52),(104,124,158)))
    d.line([(0,y),(W,y)],fill=c+(255,))
glow=Image.new('L',(W,H),0); ImageDraw.Draw(glow).ellipse((W*.1,H*.05,W*.75,H*.85),fill=60)
glow=glow.filter(ImageFilter.GaussianBlur(160))
bg=Image.composite(Image.new('RGBA',(W,H),(170,190,220,255)),bg,glow)
big=['cliffs_layered_0003_a.png','cliffs_layered_0000_a.png','cliffs_layered_0002_a.png','cliffs_layered_04_0002_a.png','cliffs_layered_03_0002_a.png','cliffs_layered_04_0003_a.png','cliffs_layered_04_0000_a.png']
# far layer: big pale shapes in the fog
for i in range(9):
    p=sc(L(random.choice(big)),random.uniform(1.6,2.6))
    p=tint(p,(92,110,145),.78); a=p.split()[3].point(lambda v:v*.55); p.putalpha(a)
    bg.alpha_composite(p,(int(random.uniform(-.2,.9)*W),int(random.uniform(-.1,.75)*H)))
bg=bg.filter(ImageFilter.GaussianBlur(3))
# mid layer behind the cliff
for i in range(6):
    p=sc(L(random.choice(big)),random.uniform(1.0,1.5))
    p=tint(p,(70,88,122),.5)
    bg.alpha_composite(p,(int(random.uniform(.5,.95)*W),int(random.uniform(.15,.55)*H)))
# the cliff: dark rounded pieces piled from the top line down
pieces=[f'cliffs_layered_{g}_000{i}_a.png' for g,n in (('02',7),('03',5),('04',5)) for i in range(n)]
dark=Image.new('RGBA',(W,H))
cl=ImageDraw.Draw(dark); cl.polygon([(EDGE+60,TOP+40),(W,TOP+40),(W,H),(EDGE+140,H)],fill=(10,12,20,255))
for y in range(TOP-20,H,70):
    x=EDGE-30+ (y-TOP)*.18
    while x<W:
        p=sc(L(random.choice(pieces)),random.uniform(.55,.85))
        dark.alpha_composite(p,(int(x),int(y+random.uniform(-15,15))))
        x+=p.width*.6
# lamp on top
lamp=sc(L('cliffs_lamp.png'),.95)
bg.alpha_composite(lamp,(int(W*.82),TOP-lamp.height+18))
bg.alpha_composite(dark)
# walkable top: flat slabs along the top line
slabs=['dunes_0000_a.png','dunes_0001_a.png','dunes_0002_a.png','dunes_0003_a.png','cliffs_layered_06_0004_a.png']
x=EDGE-10
while x<W:
    p=sc(L(random.choice(slabs)),.7); bg.alpha_composite(p,(int(x),TOP-int(p.height*.45))); x+=p.width*.75
bg.convert('RGB').save(OUT)
print('ok',OUT)
