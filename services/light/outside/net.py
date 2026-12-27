# net.py <light.npy> <open> <out.png> a0 a1 p0 p1 dots : a piece of the cut photograph with a net of angles over it
import os,sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
import numpy as np, bend, pano
from PIL import Image, ImageDraw
from scipy.ndimage import map_coordinates
L=np.load(sys.argv[1],mmap_mode='r'); op=float(sys.argv[2]); a0,a1,p0,p1,D=[float(v) for v in sys.argv[4:9]]; h,w=L.shape[:2]
W,H=int((a1-a0)*D),int((p1-p0)*D); a=a0+(np.arange(W)+.5)/D; p=p1-(np.arange(H)+.5)/D; x=bend.ACROSS.to(a)*w-.5; y=(1-bend.UP.to(p))*h-.5; y0,y1=max(int(y.min())-2,0),min(int(y.max())+3,h); x0,x1=max(int(x.min())-2,0),min(int(x.max())+3,w); q=np.asarray(L[y0:y1,x0:x1],np.float32); Y,X=np.meshgrid(y-y0,x-x0,indexing='ij')
c=np.stack([map_coordinates(q[...,k],[Y,X],order=1,mode='nearest') for k in range(3)],-1); o=Image.fromarray(pano.film(c,op)); d=ImageDraw.Draw(o); st=5 if (a1-a0)>30 else 2
for g in np.arange(np.ceil(a0/st)*st,a1,st): u=(g-a0)*D; d.line([u,0,u,H],fill=(255,255,0) if g%10==0 else (160,160,0)); d.text((u+2,1),str(int(g)),fill=(255,0,0))
for g in np.arange(np.ceil(p0/st)*st,p1,st): v=(p1-g)*D; d.line([0,v,W,v],fill=(255,255,0) if g%10==0 else (160,160,0)); d.text((1,v+1),str(int(g)),fill=(255,0,0))
o.save(sys.argv[3]); print(o.size)
