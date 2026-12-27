# gap.py <the court's folder> : run once after quad.py, before sky.py. What lies behind the limes goes on under the far tree as in a mirror, so its crown drew in again and the sky stood under it, a pale streak for whoever stands aside of the camera's place. It has a hedge at its foot instead, of its own leaves, which ends behind the limes: under them one sees the wall.
import sys, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
D=sys.argv[1].rstrip('/')+'/'; rng=np.random.default_rng(3)
for f in ('behind.webp','small/behind.webp'):
    i=Image.open(D+f).convert('RGB'); w,h=i.size; k=w/2048; a=np.asarray(i,np.float32); y,x=np.mgrid[0:h,0:w]/k
    rough=gaussian_filter(rng.standard_normal((h,w)),(2.2*k,2.2*k)); rough=rough/rough.std()*4+3*np.sin(x/7)+2*np.sin(x/3.1)
    top=np.interp(x,[380,430,480,520,545,560],[352,342,330,318,312,300]); inside=np.clip((y-top-rough)/1.6+.5,0,1)*(x>380)*(x<575)*np.clip((560-x)/18,0,1)*np.clip((450-y)/20,0,1)
    fro=np.clip(552+np.abs(np.mod(552-x,150)-75),0,2047); src=a[np.clip((np.clip(y,316,352+np.mod(y,20))*k).astype(int),0,h-1),(fro*k).astype(int)]*.8
    a=a*(1-inside[...,None])+src*inside[...,None]; o=Image.fromarray(a.clip(0,255).astype(np.uint8)); o.save(D+f,quality=78,method=6); print(f,i.size)
    if len(sys.argv)>2 and '/' not in f: o.crop((380,230,780,430)).resize((1200,600),3).save(sys.argv[2])
