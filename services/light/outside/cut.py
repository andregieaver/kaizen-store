# cut.py <panorama.hdr> <middle yaw> <flip> <W> <H> <out.npy> : the seen part of a large panorama in the page's own bend, light as it is (float16)
import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
import numpy as np, subprocess, pano, bend, gc
from scipy.ndimage import map_coordinates
path,mid,flip,W,H,out=sys.argv[1],float(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]),int(sys.argv[5]),sys.argv[6]
w,h=pano.size_of(path); per=w/360
a,p=bend.angles(W*2,H*2)                     # two looks a dot each way
yaw=(mid-a) if flip else (mid+a)
x=(yaw+180)*per-.5; y=(90-p)*per-.5
x0,x1=int(np.floor(x.min()))-2,int(np.ceil(x.max()))+3; y0,y1=int(y.min())-2,int(y.max())+3
roll=0
def load(cx,cy,cw,ch):
    raw=subprocess.run(['ffmpeg','-v','error','-threads','2','-i',path,'-vf',f'crop={cw}:{ch}:{cx}:{cy}:exact=1','-f','rawvideo','-pix_fmt','gbrpf32le','-'],stdout=subprocess.PIPE,check=True).stdout
    b=np.frombuffer(raw,dtype='<f4').reshape(3,ch,cw); return [b[2],b[0],b[1]]
y0=max(0,y0); y1=min(h,y1); print('cut',x0,x1,y0,y1,'of',w,h)
def columns(c0,c1):
    """The columns c0..c1, which may run over the panorama's seam."""
    if c0>=0 and c1<=w: return load(c0,y0,c1-c0,y1-y0)
    if c0<0: l,r=load(w+c0,y0,-c0,y1-y0),load(0,y0,c1,y1-y0)
    else: l,r=load(c0,y0,w-c0,y1-y0),load(0,y0,c1-w,y1-y0)
    return [np.concatenate(z,1) for z in zip(l,r)]
src=columns(x0,x1); res=np.empty((H,W,3),np.float16)
for c in range(3):
    s=np.asarray(src[c]); s=np.sqrt(np.maximum(s,0)/(1+np.maximum(s,0))).astype(np.float32); src[c]=None
    for r in range(0,2*H,512):
        V,U=np.meshgrid(y[r:r+512]-y0,x-x0,indexing='ij')
        z=map_coordinates(s,[V,U],order=1,mode='nearest'); z=z.reshape(z.shape[0]//2,2,W,2).mean((1,3)); z=np.minimum(z*z,.9995)
        res[r//2:r//2+z.shape[0],:,c]=z/(1-z)
    del s; gc.collect()
np.save(out,res); print(res.shape, 'grey', np.exp(np.mean(np.log(res[int(H*.55):].astype(np.float32).mean(-1)+1e-4))))
