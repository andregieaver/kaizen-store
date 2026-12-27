# grass.py <the scan's textures folder> <out file> <a look at it> : five tufts out of a scan of a lawn (Poly Haven, grass_medium_01, CC0), each in a cell of its own. In colour they hold how much
# lighter or darker than its own mean a dot is, for the lawn they stand in gives them its colour; in alpha what is blade.
import sys, numpy as np
from PIL import Image
D,O,LOOK=sys.argv[1:4]; W,H,ACROSS,DOWN=256,160,3,2
d=np.asarray(Image.open(D+'/grass_medium_01_diff_1k.jpg').convert('RGB')).astype(np.float32)/255; d=np.where(d<=.04045,d/12.92,((d+.055)/1.055)**2.4); a=np.asarray(Image.open(D+'/grass_medium_01_alpha_1k.png').convert('L')).astype(np.float32)/255
out=np.zeros((H*DOWN,W*ACROSS,4),np.float32); out[...,:3]=.45
for n,(x0,x1,y0,y1) in enumerate([(200,520,758,900),(602,812,768,878),(22,208,886,1000),(243,512,905,1002),(588,812,880,1006)]):
    c,m=d[y0:y1,x0:x1],a[y0:y1,x0:x1].copy(); h,w=m.shape
    # The foot is lost in the ground; at the sides nothing may be cut.
    m*=np.clip((h-np.arange(h))/(.16*h),0,1)[:,None]*np.clip(np.minimum(np.arange(w),w-1-np.arange(w))/(.05*w),0,1)[None]
    # What is black at a blade's tip is not blade, and neither are the scraps of others that reach in from beside.
    lum=c@np.array([.3,.6,.1],np.float32); m*=np.clip((lum/((lum*m).sum()/m.sum())-.12)/.25,0,1)
    for (u0,u1,v0,v1) in {0:[(.66,.9,0,.12)],3:[(0,.14,0,.2)],4:[(.55,.8,0,.05)]}.get(n,[]): m[int(v0*h):int(v1*h),int(u0*w):int(u1*w)]=0
    mean=(c*m[...,None]).sum((0,1))/m.sum(); own=np.clip(c/mean*.45,0,1)
    s=min((W-12)/w,(H-8)/h); size=(round(w*s),round(h*s)); pre=np.dstack([own*m[...,None],m]); r=np.stack([np.asarray(Image.fromarray(pre[...,k]).resize(size,Image.LANCZOS)) for k in range(4)],-1); al=np.clip(r[...,3],0,1); rgb=np.where(al[...,None]>.02,r[...,:3]/np.maximum(al,.02)[...,None],.45)
    X,Y=(n%ACROSS)*W+(W-size[0])//2,(n//ACROSS)*H+H-size[1]-2; out[Y:Y+size[1],X:X+size[0],:3]=np.clip(rgb,0,1); out[Y:Y+size[1],X:X+size[0],3]=al; print(n,w,h,'->',size,'mean',mean.round(3),'covers',round(float(al.mean()),3))
s=np.where(out[...,:3]<.0031308,12.92*out[...,:3],1.055*np.maximum(out[...,:3],1e-7)**(1/2.4)-.055); im=Image.fromarray((np.clip(np.dstack([s,out[...,3]]),0,1)*255+.5).astype(np.uint8),'RGBA'); im.save(O,quality=82,method=6,exact=True); import os; print(os.path.getsize(O)); bg=Image.new('RGB',im.size,(90,96,100)); bg.paste(im.convert('RGB'),(0,0),im.getchannel('A')); bg.save(LOOK)
