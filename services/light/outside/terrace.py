# terrace.py <folder of the scans> <out folder> : what the terrace before the glass is made of (all CC0, ambientCG): the concrete slabs (PavingStones112), laid even, so that any of
# the scan's 25 can lie anywhere; how high they stand; and 27 fallen leaves (LeafSet030 red oak, LeafSet012 oak, LeafSet015 beech) on one sheet, with their shadows on another. Colours: how
# much light the thing gives back, with a screen's curve.
import sys, os, numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter, distance_transform_edt, label, binary_opening, zoom
D,O=sys.argv[1:3]; os.makedirs(O,exist_ok=True); SIDE=int(os.environ.get('SIDE','1280')); LOW=int(os.environ.get('LOW','512'))
lin=lambda c: np.where(c<.04045,c/12.92,((c+.055)/1.055)**2.4).astype(np.float32)
b=lambda z: (np.clip(z,0,1)*255+.5).astype(np.uint8); kept=lambda x: b(np.where(x<.0031308,12.92*x,1.055*np.maximum(x,1e-7)**(1/2.4)-.055))
P=f'{D}/PavingStones112_2K-JPG/PavingStones112_2K-JPG_'
c=lin(np.asarray(Image.open(P+'Color.jpg').convert('RGB'),np.float32)/255); h=np.asarray(Image.open(P+'Displacement.jpg').convert('L'),np.float32)/255; n=c.shape[0]
# where its joints run: along each of them, the darkest line near where it is thought to be. They wander by a centimetre; laid straight, any slab fits beside any other.
dark=-np.log(np.maximum(gaussian_filter(c.mean(-1),2,mode='wrap'),.01)); N=64
def joints(z,first):      # z: across the joint in the first axis, along it in the second
    out=[]
    for k in first:
        w=np.arange(int((k-.028)*n),int((k+.028)*n)); a=z[w%n]; a=a.reshape(len(w),N,n//N).mean(-1); a=gaussian_filter(a,(1.5,1.2),mode=('nearest','wrap')); a=a-np.median(a,0,keepdims=True); d=np.maximum(a-.55*a.max(0,keepdims=True),0)**2
        x=(w[:,None]*d).sum(0)/d.sum(0)/n; out.append(gaussian_filter(np.where(np.abs(x-np.median(x))<.012,x,np.median(x)),1.2,mode='wrap'))
    return np.array(out)
U=joints(dark.T,(0.,.181,.385,.59,.795)); V=joints(dark,(0.,.196,.396,.597,.797)); print('joints',U.mean(1).round(3),V.mean(1).round(3),'wander by',U.std(1).round(4),V.std(1).round(4))
U=np.concatenate([U,U[:1]+1]); V=np.concatenate([V,V[:1]+1])
def even(m):
    g=(np.arange(m)+.5)/m; k=g*5; i=np.minimum(k.astype(int),4); f=k-i; X,Y=np.meshgrid(g,g); at=lambda L,s: np.stack([np.interp(s,(np.arange(-1,N+1)+.5)/N,np.r_[q[-1],q,q[0]]) for q in L])
    xs,ys=np.interp(g,np.linspace(0,1,6),U.mean(1)),np.interp(g,np.linspace(0,1,6),V.mean(1)); Uy=at(U,ys%1); Vx=at(V,xs%1)           # each joint where this row, this column lies in the scan
    return [(Vx[i]*(1-f)[:,None]+Vx[i+1]*f[:,None])*n-.5,((Uy[i]*(1-f)[:,None]+Uy[i+1]*f[:,None]).T)*n-.5]
def laid(z,m):
    s=gaussian_filter(z,max(0,(n/m-1)*.45),mode='wrap'); return map_coordinates(s,even(m),order=1,mode='grid-wrap')
slabs=np.stack([laid(c[...,k],SIDE) for k in range(3)],-1); print('slabs give back',slabs.mean((0,1)).round(3))
Image.fromarray(kept(slabs)).save(f'{O}/slabs.avif',quality=int(os.environ.get('QS','56')),speed=6,subsampling='4:2:0')
H=laid(h,LOW); lo,hi=np.percentile(H,[.2,99.8]); H=(H-lo)/(hi-lo); Image.fromarray(b(H)).save(f'{O}/slabs-h.webp',quality=88,method=6); print('height from joint to top',round(float(hi-lo),3))
# the leaves: each into a cell of its own, its stem to the right, and its colour going on a little past its edge
COLS,ROWS,CW,CH=5,6,204,170; W_,H_=1024,1024; sheet=np.zeros((H_,W_,3),np.float32); mask=np.zeros((H_,W_),np.float32); shade=np.zeros((H_,W_,2),np.float32); k_=0; told=[]
for name,turned,long_ in (('LeafSet030_2K-PNG',False,.17),('LeafSet012_2K-PNG',False,.115),('LeafSet015_2K-PNG',True,.075)):
    c=lin(np.asarray(Image.open(f'{D}/{name}/{name}_Color.png').convert('RGB'),np.float32)/255); m=np.asarray(Image.open(f'{D}/{name}/{name}_Opacity.png').convert('L'),np.float32)/255; L,q=label(binary_opening(m>.5,iterations=1)); size=np.bincount(L.ravel()); ids=sorted([i for i in range(1,q+1) if size[i]>9000],key=lambda i:(np.nonzero((L==i).any(1))[0][0]//200,np.nonzero((L==i).any(0))[0][0]))
    if turned: ids=ids[:3]
    for i in ids:
        y,x=np.nonzero(gaussian_filter((L==i).astype(np.float32),4)>.02); a=slice(max(y.min()-4,0),y.max()+5),slice(max(x.min()-4,0),x.max()+5); own=m[a]*(gaussian_filter((L[a]==i).astype(np.float32),5)>.05); p=np.concatenate([c[a]*own[...,None],own[...,None]],-1)
        if turned: p=np.rot90(p,1)                       # its stem hung down
        s=min(168/p.shape[1],136/p.shape[0]); p=np.stack([zoom(gaussian_filter(p[...,j],.42/s),s,order=1,grid_mode=True,mode='nearest') for j in range(4)],-1); ph,pw=p.shape[:2]; y0,x0=(k_//COLS)*CH+(CH-ph)//2,(k_%COLS)*CW+(CW-pw)//2
        sheet[y0:y0+ph,x0:x0+pw]=p[...,:3]/np.maximum(p[...,3:],1e-3); mask[y0:y0+ph,x0:x0+pw]=p[...,3]; cell=np.zeros((CH+80,CW+80),np.float32); cell[40+(CH-ph)//2:40+(CH-ph)//2+ph,40+(CW-pw)//2:40+(CW-pw)//2+pw]=p[...,3]
        # its shadow, of a quad 1.25 times as large as the cell
        gy,gx=np.meshgrid(40+CH/2+(np.arange(CH)+.5-CH/2)*1.25-.5,40+CW/2+(np.arange(CW)+.5-CW/2)*1.25-.5,indexing='ij')
        for j,r in enumerate((2.5,11)): shade[(k_//COLS)*CH:(k_//COLS+1)*CH,(k_%COLS)*CW:(k_%COLS+1)*CW,j]=map_coordinates(gaussian_filter(cell,r),[gy,gx],order=1)
        told.append((name[:10],round(long_*CW/pw,3))); k_+=1
_,(iy,ix)=distance_transform_edt(mask<.6,return_indices=True); near=gaussian_filter(sheet[iy,ix],(1.2,1.2,0)); sheet=np.where((mask>.6)[...,None],sheet,near)
Image.fromarray(np.dstack([kept(sheet),b(mask)])).save(f'{O}/leaves.webp',quality=80,alpha_quality=80,method=6); Image.fromarray(b(np.dstack([shade,0*shade[...,:1]]))).resize((512,512),Image.BOX).save(f'{O}/shades.webp',quality=80,method=6)
print(k_,'leaves; how wide a cell is in m:',told); t=0
for f in ('slabs.avif','slabs-h.webp','leaves.webp','shades.webp'): z=os.path.getsize(f'{O}/{f}'); t+=z; print(f,z)
print('together',t)
