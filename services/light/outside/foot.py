# foot.py <ground.npy> <dots per m> <nearest m> <farthest m> <out image> <look jpg> [turns: 1 the light has no way, 0 it has] : four metres of the lawn at the camera's foot that go on without a seam at each side.
# What `ground.py` saw from straight above lies in a ring (its middle hides the stand, farther out the leaves lean away). Round pieces of it are laid over each other, every one cut along the line on which
# it differs least from what lies there already, so that no leaf is cut where another way round it was to be had. Its slow change is taken out: the shader gives it that of the photograph behind it.
import sys, time, numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter
from PIL import Image
src,per,near,far,out,look,turns=np.load(sys.argv[1]).astype(np.float32),float(sys.argv[2]),float(sys.argv[3]),float(sys.argv[4]),sys.argv[5],sys.argv[6],(sys.argv[7:] or ['1'])[0]=='1'
N=1024; side=4.; one=N/side; rng=np.random.default_rng(5); T0=time.time(); half=src.shape[0]/per/2; R0,R1=.26,.46; TH=360
lum=lambda c: c@np.array([.25,.65,.1],np.float32)
# the source as the eye has it, for judging cuts; its slow change gone
low=np.stack([gaussian_filter(np.nan_to_num(src[...,k]),per*.45,mode='nearest') for k in range(3)],-1); mean=low[(np.abs(np.hypot(*np.meshgrid(*(((np.arange(src.shape[0])+.5)/per-half,)*2)))-(near+far)/2)<(far-near)/2)].mean(0); src=src*(lum(mean)/np.maximum(lum(low),1e-4))[...,None]*((mean/lum(mean))/(low/np.maximum(lum(low),1e-4)[...,None]))**.6
src=np.clip(src/lum(mean)*.25,0,1.2); print('mean',mean.round(4),'size',src.shape,'%.1f'%(time.time()-T0),flush=True)
def piece(cx,cy,turn,flip,X,Y):
    """The source at places X, Y (metres) round one of its own places."""
    c,s=np.cos(turn),np.sin(turn); X=X*flip; x,y=cx+X*c-Y*s,cy+X*s+Y*c; v,u=(y+half)*per-.5,(x+half)*per-.5; return np.stack([map_coordinates(src[...,k],[v,u],order=1,mode='nearest') for k in range(3)],-1)
def where():
    r,a=np.sqrt(rng.uniform((near+R1)**2,(far-R1)**2)),rng.uniform(0,2*np.pi); return r*np.cos(a),r*np.sin(a),(rng.uniform(0,2*np.pi) if turns else 0.),(-1 if turns and rng.random()<.5 else 1)
canvas=np.zeros((N,N,3),np.float32); there=np.zeros((N,N),bool); th=np.arange(TH)/TH*2*np.pi; rr=np.linspace(R0,R1,int((R1-R0)*one)); PX,PY=rr[:,None]*np.cos(th)[None],rr[:,None]*np.sin(th)[None]
rows=9; step=side/rows; places=[((k+.5*(j%2)+rng.uniform(-.14,.14))*side/8,(j+.5+rng.uniform(-.14,.14))*step) for j in range(rows) for k in range(8)]; rng.shuffle(places); again=[(rng.uniform(0,side),rng.uniform(0,side)) for _ in range(0)]
m=int(R1*one)+2
def lay(x,y,tries):
    ix,iy=int(round(x*one)),int(round(y*one)); vv,uu=(iy+PY*one),(ix+PX*one); at=[vv,uu]; old=np.stack([map_coordinates(canvas[...,k],at,order=1,mode='grid-wrap') for k in range(3)],-1); known=map_coordinates(there.astype(np.float32),at,order=0,mode='grid-wrap')>.5; best=None
    for _ in range(tries):
        w=where(); new=piece(*w,PX,PY); d=((np.sqrt(new)-np.sqrt(old))**2).sum(-1); d=np.where(known,d,.0); d=d+.35*np.roll(d,1,0)+.35*np.roll(d,-1,0)
        cost=np.zeros_like(d); cost[:,0]=d[:,0]; back=np.zeros(d.shape,np.int8)
        D=np.concatenate([d,d],1); C=np.zeros_like(D); B=np.zeros(D.shape,np.int8); C[:,0]=D[:,0]
        for t in range(1,D.shape[1]):
            p=C[:,t-1]; up=np.concatenate([[np.inf],p[:-1]]); dn=np.concatenate([p[1:],[np.inf]]); st=np.stack([up+.002,p,dn+.002]); k=st.argmin(0); B[:,t]=k-1; C[:,t]=D[:,t]+st[k,np.arange(len(p))]
        r=int(C[:,-1].argmin()); path=np.empty(D.shape[1],int)
        for t in range(D.shape[1]-1,-1,-1): path[t]=r; r+=B[r,t]
        path=path[TH//2:TH//2+TH]; path=np.roll(path,TH//2); total=d[path,np.arange(TH)].sum()
        if best is None or total<best[0]: best=(total,w,path)
    total,w,path=best; g=np.arange(-m,m+1); GX,GY=np.meshgrid(g/one,g/one); new=piece(*w,GX,GY); a=(np.arctan2(GY,GX)/(2*np.pi)*TH)%TH; cut=np.interp(a.ravel(),np.arange(TH+1),np.append(rr[path],rr[path[0]])).reshape(a.shape); away=np.hypot(GX,GY); alpha=np.clip((cut-away)*one/1.6+.5,0,1)
    jy,jx=np.meshgrid((iy+g)%N,(ix+g)%N,indexing='ij'); old=canvas[jy,jx]; k=there[jy,jx]; al=np.where(k,alpha,(away<R1).astype(np.float32))[...,None]; canvas[jy,jx]=old*(1-al)+new*al; there[jy,jx]=k|(away<R1); return total
s=[lay(x,y,14 if n>3 else 1) for n,(x,y) in enumerate(places)]
while not there.all(): v,u=np.argwhere(~there)[rng.integers((~there).sum())]; s.append(lay(u/one,v/one,14))
print('covered',there.mean(),'cuts',np.round(np.percentile(s,[10,50,90]),2),'%.1f'%(time.time()-T0),flush=True)
low=np.stack([gaussian_filter(canvas[...,k],one*.4,mode='wrap') for k in range(3)],-1); m_=canvas.mean((0,1)); canvas*=(lum(m_)/lum(low))[...,None]; print('mean',canvas.mean((0,1)).round(3),'brightest',np.percentile(canvas.max(-1),[50,90,99,99.9]).round(2))
z=np.clip(canvas,0,1); z=np.where(z<.0031308,12.92*z,1.055*np.maximum(z,1e-5)**(1/2.4)-.055); im=Image.fromarray((z*255+.5).astype(np.uint8)); im.save(out,quality=int((sys.argv[8:] or ['50'])[0]))
w=Image.new('RGB',(N*2,N)); w.paste(im,(0,0)); w.paste(im,(N,0)); w.save(look,quality=88); import os; print(out,os.path.getsize(out),'%.1f'%(time.time()-T0))
