# sky.py <the court's folder of public/showroom/photographed> : how much of each dot is sky, into the alpha of mattes.webp (and of small/mattes.webp). By dusk that much of it is given another sky, and an edge told in the browser by a hue would be a lump.
# Leaves and tiles are dark in blue before any sky, clouds too, so there it is told by the photograph itself, dot by dot. The pale houses are as light as a cloud, but straight: their outlines are measured by hand.
import sys, numpy as np
from PIL import Image, ImageDraw
D=sys.argv[1].rstrip('/')+'/'; W,H=4096,1536
def read(f,size=None): i=Image.open(D+f).convert('RGB'); return np.asarray(i.resize(size,Image.BICUBIC) if size else i,np.float32)/255
light=lambda s: np.where(s<=.04045,s/12.92,((s+.055)/1.055)**2.4)
near=np.asarray(Image.open(D+'mattes.webp').convert('RGB').resize((W,H),Image.BICUBIC),np.float32)[...,0]/255
hidden=np.clip((near-.02)/.12,0,1); blue=light(read('colour.webp')[...,2])*(1-hidden)+light(read('behind.webp',(W,H))[...,2])*hidden
z=np.clip((blue-.13)/(.3-.13),0,1); sky=z*z*(3-2*z)
left=[(0,42),(24,45),(42,100),(44,160),(88,162),(138,98),(138,62),(152,62),(152,98),(213,180),(318,197),(368,136),(368,98),(384,98),(384,136),(450,222),(553,246),(608,194),(607,156),(623,156),(623,194),(690,290),(790,312),(794,264),(810,264),(810,305),(842,266),(842,229),(858,229),(858,266),(945,403),(1018,362),(1016,320),(1175,234),(1410,340),(1405,265),(1445,246),(1535,292),(1536,398),(1613,440),(1613,1200),(0,1200)]
right=[(82,222),(130,216),(148,220),(164,292),(340,292),(400,283),(560,279),(600,279),(640,274),(690,280),(760,281),(850,292),(960,311),(1060,338),(1195,386),(1195,900),(78,900),(80,310),(95,250)]
last=[(1416,552),(1440,520),(1472,548),(1472,900),(1416,900)]
SS=3; m=Image.new('L',(W*SS,H*SS)); d=ImageDraw.Draw(m)
for shape,x0,y0 in ((left,0,180),(right,3360,280),(last,3360,280)): d.polygon([((x0+x/2)*SS,(y0+y/2)*SS) for x,y in shape],fill=255)
sky*=1-np.asarray(m.resize((W,H),Image.BOX),np.float32)/255
sky[640:,1450:2230]=0; sky*=np.clip((760-np.arange(H))/40,0,1)[:,None]                                   # under the crowns there is none
for f in ('mattes.webp','small/mattes.webp'):
    try: i=Image.open(D+f).convert('RGB')
    except FileNotFoundError: continue
    a=Image.fromarray((sky*255+.5).astype(np.uint8)).resize(i.size,Image.BOX); i.putalpha(a); i.save(D+f,quality=90,method=6,exact=True,alpha_quality=70)
    print(f,i.size)
    if len(sys.argv)>2 and '/' not in f: a.crop((0,0,i.size[0],420)).save(sys.argv[2])
