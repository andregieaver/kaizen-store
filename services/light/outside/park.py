# park.py <folder with the cut photograph, light.npy, and wood.npy> <out folder> : the autumn park cut into two: the lawn with all that stands round it on one upright curtain, at each side as far off as the trees' feet are, and the shrub and the oak at the left, which stand near, before it.
import sys, os; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
import numpy as np, bend, time
from PIL import Image, ImageDraw
from scipy.ndimage import binary_erosion, gaussian_filter, map_coordinates, uniform_filter, distance_transform_edt, zoom, maximum_filter
F,O=sys.argv[1:3]; os.makedirs(O,exist_ok=True); T0=time.time(); r=np.radians
def said(*a): print('%5.1f'%(time.time()-T0),*a,flush=True)
OUT=float(os.environ.get('OUT','8.6')); MEAN,FORM=2.3,float(os.environ.get('FORM','1')); EYE=np.array([.4,1.6,0.]); GAIN=np.array([3.2,2.98,2.54],np.float32); HIGH=1.6; CONTRAST=float(os.environ.get('CONTRAST','1')); COLOUR=float(os.environ.get('COLOUR','1.0'))
L=np.load(f'{F}/light.npy',mmap_mode='r'); H,W=L.shape[:2]; hH,hW=H//2,W//2
small=np.zeros((hH,hW,3),np.float32)
for y in range(0,H,256): c=np.asarray(L[y:y+256],np.float32); small[y//2:y//2+128]=(c[::2,::2]+c[1::2,::2]+c[::2,1::2]+c[1::2,1::2])/4
ah,ph=bend.angles(hW,hH); hA,hP=np.meshgrid(ah,ph); one=hW/225; lum=small.mean(-1); said('read')
def at_(img,a,p): return map_coordinates(img,[(1-bend.UP.to(p))*hH-.5,bend.ACROSS.to(a)*hW-.5],order=1,mode='nearest')
# --- the sky by itself, going on smoothly behind the trees: how bright it is there, and of what colour. Close to the trees the photograph has it from a longer exposure, clipped at a third of its light, so only what lies open counts.
open_=(lum>1.35)&(hP>9); open_=distance_transform_edt(open_)>9*hW/2048; k8=8*hW//2048; h8,w8=hH//k8,hW//k8; kn=open_.reshape(h8,k8,w8,k8).mean((1,3)); s8=np.stack([(small[...,k]*open_).reshape(h8,k8,w8,k8).mean((1,3)) for k in range(3)],-1)/np.maximum(kn,1e-3)[...,None]; kn=kn>.6
def fill8(v,level=.25):
    """What is known goes on evenly into what is not; `level`: how much of it to each side rather than up and down (.25: the same all round)."""
    s=None
    for k,n in zip((16,4,1),(300,200,150)):
        a_,b_=h8//k,w8//k; q_=(v*kn)[:a_*k,:b_*k].reshape(a_,k,b_,k).sum((1,3)); c_=kn[:a_*k,:b_*k].reshape(a_,k,b_,k).sum((1,3)); kk=c_>0; vv=np.where(kk,q_/np.maximum(c_,1),0); s=np.where(kk,vv,vv[kk].mean() if s is None else zoom(s,(a_/s.shape[0],b_/s.shape[1]),order=1)[:a_,:b_])
        for _ in range(n): u_=np.pad(s,1,mode='edge'); u_=(u_[:-2,1:-1]+u_[2:,1:-1])*(.5-level)+(u_[1:-1,:-2]+u_[1:-1,2:])*level; s=np.where(kk,vv,u_)
    return s
l8=s8.mean(-1); mean=float(l8[kn].mean()); print('raw sky',mean,'lawn',small[(hP<-4)&(hA>-50)&(hA<60)].mean(0).round(4),'its mean',float(small[(hP<-4)&(hA>-50)&(hA<60)].mean().round(4)),'trees',small[(hP>1)&(hP<7)&(hA>-30)&(hA<50)].mean(0).round(4),'their mean',float(small[(hP>1)&(hP<7)&(hA>-30)&(hA<50)].mean().round(4))); print('sky',mean,np.percentile(l8[kn],[1,10,50,90,99]).round(2),'ground',small[(hP<-8)].mean(0).round(3),'trees',small[(hP>0)&(hP<8)].mean(0).round(3))
# its slow change over the whole sky as it is (a smooth surface laid through what is seen of it), its own form on top made stronger
Y8,X8=np.mgrid[0:h8,0:w8]; u8,v8=X8/w8*2-1,Y8/h8*4-1; A8=np.stack([u8**i*v8**j for i in range(7) for j in range(4)],-1); co=np.linalg.lstsq(np.concatenate([A8[kn],.6*np.eye(28)]),np.concatenate([np.log(l8[kn]/mean),np.zeros(28)]),rcond=None)[0]; slow=mean*np.exp(A8@co); slow_=gaussian_filter(fill8(np.where(kn,slow,0),.47),2.)
form=gaussian_filter(fill8(np.where(kn,l8/slow,1)),1.0); print('form',np.percentile(form[kn],[1,10,50,90,99]).round(3)); S8=OUT*slow_*form**FORM; tint=np.stack([gaussian_filter(fill8(s8[...,k]/np.maximum(l8,1e-3)),1.5) for k in range(3)],-1); 
smooth=lambda v: gaussian_filter(zoom(v,4,order=1,mode='nearest',grid_mode=True),3.5,mode='nearest'); S8=smooth(S8); tint=np.stack([smooth(tint[...,k]) for k in range(3)],-1); print('sky in the pane',np.percentile(S8,[1,10,50,90,99]).round(2))
def big(v,h,w,y0=0,y1=None):
    """A small picture at the size asked for, rows y0 to y1."""
    y1=h if y1 is None else y1; Y=((np.arange(y0,y1)+.5)/h*v.shape[0]-.5)[:,None]*np.ones((1,w)); X=np.ones((y1-y0,1))*((np.arange(w)+.5)/w*v.shape[1]-.5)[None]; return map_coordinates(v,[Y,X],order=1,mode='nearest').astype(np.float32)
KNEE,TOP=.6,.95; MID=.055
def develop(c,h,w,y0,y1,to=None):
    """Light as it was, times OUT, and nothing else. Only between twigs, where the photograph has the sky from an exposure that was too long for it and stops at a third, it is given what it has beside them."""
    l=np.maximum(c.mean(-1),1e-5); c=np.maximum(l[...,None]+(c-l[...,None])*COLOUR,0); v0=OUT*KNEE*(KNEE/MID)**(CONTRAST-1); low=OUT*l*(np.minimum(l,KNEE)/MID)**(CONTRAST-1); Sx=big(S8,h,w,y0,y1)[:,:to]; k=np.log(Sx/v0)/np.log(TOP/KNEE); v=np.where(l<KNEE,low,v0*(np.clip(l,KNEE,TOP)/KNEE)**k); over=np.clip(np.log(np.maximum(l,KNEE)/KNEE)/np.log(TOP/KNEE),0,1)[...,None]**1.5
    ti=np.stack([big(tint[...,n],h,w,y0,y1)[:,:to] for n in range(3)],-1); return ((c/l[...,None])*(1-over)+ti*over)*v[...,None]
def store(p): c=p/GAIN; return np.sqrt(c/(1+c.max(-1,keepdims=True)))
q=np.empty((H,W,3),np.float32)
for y in range(0,H,256): q[y:y+256]=store(develop(np.asarray(L[y:y+256],np.float32),H,W,y,min(H,y+256)))
half=(q[::2,::2]+q[1::2,::2]+q[::2,1::2]+q[1::2,1::2])/4; lin=half**2; SKY=store(np.stack([big(S8*tint[...,k],hH,hW) for k in range(3)],-1)); said('developed')
# --- how far off everything stands, from where its foot stands on the lawn, the camera 1.6 m over it
far=[(-95,50),(-60,64),(-50,70),(-38,66),(-30,58),(-22,45),(-12,43.5),(-5,50),(2,60),(10,61),(22,62),(32,57),(43.5,46),(50,42),(58,34),(64,28),(70,22.5),(80,21.5),(86,26),(96,34),(106,55),(116,75),(130,75)]
fa=np.arange(-95,130.01,.25); fr=np.exp(np.interp(fa,[a for a,_ in far],[np.log(d) for _,d in far])); fr=1/gaussian_filter(1/fr,8,mode='nearest'); R0=lambda a: np.interp(a,fa,fr)
foot=[(-96,-5.2),(-88,-5.2),(-86,-6.4),(-83.4,-6.8),(-79,-7.15),(-75,-7.15),(-72,-6.9),(-68,-7.35),(-64,-7.35),(-60,-7.15),(-58,-6.8),(-57,-6.3),(-40,-6.3)]; fo=gaussian_filter(np.interp(fa,[a for a,_ in foot],[d for _,d in foot]),3,mode='nearest')
def R1(a,p): t=np.clip((p-2)/9,0,1); t=t*t*(3-2*t); low_=1.6/np.tan(r(-np.interp(a,fa,fo))); return low_*(1-t)+17*t
# --- the shrub and the oak at the left, cut out
near=[(-96,47),(-61,47),(-58,43),(-56,40.5),(-52.5,37),(-49.5,35.5),(-47.3,32),(-47,29),(-48.8,27.2),(-48.3,25.6),(-46.7,24.9),(-46,23.8),(-44.5,23.3),(-43.5,21.6),(-45.7,20.6),(-45.9,19.1),(-45.3,18.6),(-44.9,17.6),(-44,16.7),(-45.1,15.5),(-45.9,15),(-45.4,14.2),(-45.9,12.5),(-46.4,11.6),(-45,11.3),(-43.5,11.4),(-42.1,10.1),(-41.9,8.5),(-42.2,7),(-41.3,6.3),(-41,5),(-41.6,4.1),(-43,4.7),(-44,4.5),(-45.2,4.9),(-45.6,3.1),(-46.6,2.9),(-47.6,3.9),(-48.6,4.9),(-50,6.2),(-51.5,7.2),(-53,8.3),(-55,8.4),(-56,8.9),(-58,9.7),(-62,9.8),(-66,9.8),(-68.8,9.0),(-69.5,8.4),(-69.6,6.3),(-68.6,5.3),(-67.5,4.4),(-65.5,4.6),(-64,4.1),(-63.6,3.2),(-62.3,1.9),(-61.6,.4),(-60.4,-.5),(-59.9,-1.8),(-58.5,-2.1),(-57,-2.4),(-55.7,-3.7),(-56.3,-5.3),(-57,-6.2)]+[(a,float(np.interp(a,fa,fo))+.1) for a in np.arange(-58,-96.1,-1)]
im=Image.new('L',(hW*2,hH*2)); ImageDraw.Draw(im).polygon([(bend.ACROSS.to(np.clip(x,-96,130))*hW*2,(1-bend.UP.to(y))*hH*2) for x,y in near],fill=255); C=np.asarray(im.resize((hW,hH),Image.BOX))>127; sd=(distance_transform_edt(C)-distance_transform_edt(~C))/one*1.6
def guided(m,rad,eps):
    I=half; n=2*rad+1; f=lambda z: uniform_filter(z,n,mode='nearest'); mu=np.stack([f(I[...,k]) for k in range(3)],-1); mp=f(m); cov=np.stack([f(I[...,k]*m) for k in range(3)],-1)-mu*mp[...,None]; Q=np.empty((hH,hW,3,3),np.float32)
    for i in range(3):
        for j in range(i,3): Q[...,i,j]=Q[...,j,i]=f(I[...,i]*I[...,j])-mu[...,i]*mu[...,j]
    Q+=np.eye(3,dtype=np.float32)*eps; A=np.linalg.solve(Q,cov[...,None])[...,0]; b=mp-(A*mu).sum(-1); return (np.stack([f(A[...,k]) for k in range(3)],-1)*I).sum(-1)+f(b)
m0=np.clip((np.clip(guided(C.astype(np.float32),5,3e-4),0,1)-.25)/.5,0,1); m0=np.where(sd>2.5,1,np.where(sd<-2.5,0,m0))
def leaves():
    """Where the oak's crown ends before the wood no line can be drawn: both are leaves. What its own look like, and what the wood's, is learnt from where it is sure, and each dot in between told by that."""
    A,P=bend.angles(W,H); x0,x1=np.searchsorted(A,-70)//2*2,np.searchsorted(A,-37.5)//2*2; y0,y1=np.searchsorted(-P,-18)//2*2,np.searchsorted(-P,0)//2*2; c=np.asarray(L[y0:y1,x0:x1],np.float32); a_,p_=np.meshgrid(A[x0:x1],P[y0:y1]); d_=1/(A[(x0+x1)//2+1]-A[(x0+x1)//2]); s=zoom(sd[y0//2:y1//2,x0//2:x1//2],2,order=1); l=np.log(np.maximum(c,1e-4)); g=lambda z,k: gaussian_filter(z,k*d_); f=[]
    for k in (.05,.12,.3): u=[g(l[...,n],k) for n in range(3)]; f+=[u[0]-u[1],u[2]-u[1],u[1]]
    for k,n in ((.03,.08),(.08,.25)): u=g(l.mean(-1),k)-g(l.mean(-1),n); f.append(np.log(g(u*u,.2)+1e-5))
    X=np.stack(f,-1); sky=c.min(-1)>.5; own=(s>1.4)&(s<5)&~sky&(p_<13); others=(s<-.9)&~sky&(p_<12)&(p_>.4)&(a_>-60); mu,sg=X[own|others].mean(0),X[own|others].std(0); X=(X-mu)/sg; X=np.concatenate([X,X**2,X[...,3:6]*X[...,:3],X[...,:1]*X[...,1:2],np.ones(X.shape[:2]+(1,))],-1); dice=np.random.default_rng(1); D=X.reshape(-1,X.shape[-1]); n=min(own.sum(),others.sum(),40000); Z=np.concatenate([D[dice.choice(np.flatnonzero(v),n)] for v in (own,others)]); y=np.r_[np.ones(n),np.zeros(n)]; w=np.zeros(Z.shape[1])
    for _ in range(25): e=1/(1+np.exp(-np.clip(Z@w,-30,30))); w+=np.linalg.solve((Z*(e*(1-e))[:,None]).T@Z+.002*n*np.eye(len(w)),Z.T@(y-e)-.002*n*w)
    k=X@w; print('leaves told rightly: its own',(k[own]>0).mean().round(3),'the others',(k[others]<0).mean().round(3)); k=1/(1+np.exp(-np.clip(k,-30,30))); k=(k[::2,::2]+k[1::2,::2]+k[::2,1::2]+k[1::2,1::2])/4; o=np.zeros((hH,hW),np.float32); o[y0//2:y1//2,x0//2:x1//2]=k; return o
like=leaves(); m=np.where(sd>3.4,1,np.where(sd>1,np.clip((like-.08)/.3,0,1),np.where(sd<-1.7,0,np.clip((like-.4)/.3,0,1)))); m=np.clip((np.clip(guided(m.astype(np.float32),3,2e-4),0,1)-.15)/.6,0,1); w=np.clip((hA+56.5)/1.5,0,1)*np.clip((14-hP)/1,0,1)*np.clip((hP-2)/.6,0,1); m=m0*(1-w)+m*w
# before the sky the edge is not cut: there the page's shader lets the sky through by how bright it is, so the mask only has to be wide enough. A bare tree far behind, half of which the oak hides, belongs to neither: there is sky instead
def shape(points,soft=0):
    im=Image.new('L',(hW*2,hH*2)); ImageDraw.Draw(im).polygon([(bend.ACROSS.to(x)*hW*2,(1-bend.UP.to(y))*hH*2) for x,y in points],fill=255); z=np.asarray(im.resize((hW,hH),Image.BOX),np.float32)/255; return gaussian_filter(z,soft) if soft else z
bare=shape([(-45.95,11.5),(-45.85,13.3),(-45.4,13.7),(-45.45,14.4),(-45.8,15.2),(-45.1,15.4),(-44,15.2),(-43.6,13.4),(-44.5,12.5),(-45,11.7)])
bright=gaussian_filter((lum>1.2).astype(np.float32),4); wide=np.clip((sd+3.2)/.8,0,1)*np.clip(bright*4-.3,0,1)*(hP>12)*(1-bare); m1=np.maximum(m*(1-bare),wide); said('cut')
# --- what lies behind them, out of the same photograph
# In the picture's own fineness, but only the part of it where something stands before it: its left fifth, down to where the shrub's foot is.
x1=int(np.ceil(bend.ACROSS.to(-37.)*W/16))*16; y1=int(np.ceil((1-bend.UP.to(-9.6))*H/16))*16; a_,p_=bend.angles(W,H); A,P=np.meshgrid(a_[:x1],p_[:y1]); dots=1/(a_[x1//2+1]-a_[x1//2]); full=lambda v: big(v,H,W,0,y1)[:,:x1]
gone=np.maximum(np.maximum((m1>.02).astype(np.float32),(sd>-.1)*(hP>2)),bare); hole=full(gone*((hP>np.interp(hA,fa,fo)+.12)|(hA>-57))); hole=np.clip(1-(distance_transform_edt(hole<.5)/dots-.35)/.35,0,1); hole=gaussian_filter(hole,1.5)
def there(a,p): return np.stack([map_coordinates(q[...,k],[(1-bend.UP.to(p))*H-.5,bend.ACROSS.to(a)*W-.5],order=1,mode='nearest') for k in range(3)],-1)
# the lawn: what lies right of the shrub goes on behind it, mirrored about its edge
edge=np.where((hole>.02)&(A>-66)&(A<-50),A,-60).max(1); edge=np.where((p_[:y1]<-6.4)|(p_[:y1]>-2.2),-57,edge); edge=gaussian_filter(maximum_filter(edge,size=31),12)[:,None]; from_=2*edge-np.minimum(A,edge); lawn=there(from_,P); w=(np.clip((from_+55.6)/.4,0,1)*np.clip((-51.4-from_)/.4,0,1)*np.clip((P+2.5)/.2,0,1)*(A<edge))[...,None]; lawn=lawn*(1-w)+there(from_+4.4,P)*w      # but not the tuft beside the path, or there would be two of it
# the wood: real wood out of the part of the ring that nobody sees from the room (wood.py), a sixth smaller, turned round, its light brought to that of what it joins
RING=dict(a=110.,p=28.,per=16384/720); Wd=np.load(f'{F}/wood.npy').astype(np.float32); SMALL=1.18
# farther round there is no more of it: there it begins anew, a little on from where it began, and the two are woven together where one tree stands before another
piece=lambda t_: np.stack([map_coordinates(Wd[...,k],[(RING['p']-SMALL*P)*RING['per']-.5,(112.6+np.clip(t_,-2.5,38)-RING['a'])*RING['per']-.5],order=1,mode='nearest') for k in range(3)],-1)
wood=piece(SMALL*(-41.2-A)); again=piece(5.4+SMALL*(-65.6-A)); weave=gaussian_filter(np.random.default_rng(9).normal(size=A.shape),(5,3)); w=np.clip((-65.6-A)/1.4+.5+.9*weave/np.abs(weave).max(),0,1)[...,None]; wood=wood*(1-w)+again*w; del again
def mean(c,where): v=c[where&(c.max(-1)<.4)]; return v.mean(0)
meets=mean(small,(hA>-41)&(hA<-35.5)&(hP>3)&(hP<11)); has=mean(wood,(A>-52)&(A<-41.2)&(P>3)&(P<11)); print('wood: it joins',meets.round(4),'and has',has.round(4)); wood*=np.clip(meets/has,.8,1.3); wood=store(np.concatenate([develop(wood[y:y+256],H,W,y,min(y1,y+256),x1) for y in range(0,y1,256)]))
# its light goes by whatever it joins, all along the edge, and the farther from there the less: both are asked where the photograph has the wood itself. The sky is left out, and the one tree that is yellow
yellow=lambda c: np.clip((gaussian_filter(c[...,0]-c[...,2],1.2)-.22)/.12,0,1)
def joined(c):
    own=q[:y1,:x1]; out=((hole<.02)&(P>-1.2)&(P<14)&(own.max(-1)<.62)&(c.max(-1)<.62)&(gaussian_filter(yellow(own),4)<.2)).astype(np.float32); g=lambda v: gaussian_filter(v,1.5*dots); return c*np.sqrt(np.stack([np.clip((g(own[...,k]**2*out)+.004)/(g(c[...,k]**2*out)+.004),.5,2) for k in range(3)],-1))
wood=joined(wood)
# the crown of the yellow tree under the oak's bough, whose top it hides: its own leaves once more, a little higher, to a round ragged top, and nothing of what stands beside it
rn=[gaussian_filter(np.random.default_rng(3+k).normal(size=(y1,x1)),(k*.7,k)) for k in (3,7)]; rn=sum(v/np.abs(v).max() for v in rn); crown=there(A+.35,P-2.7); lc=gaussian_filter(crown[...,0],1.5); top=10.2-2.4*((A+53.7)/4.3)**2+.45*rn+3*(lc-.45); w=(np.clip((top-P)/.12,0,1)*(np.abs(A+53.7)<6)*(P>4)*yellow(crown))[...,None]; wood=wood*(1-w)+crown*w
# and that of the willow beside it, which the oak's boughs hang before
willow=there(A+.4,P-2.3); lc=gaussian_filter(willow[...,1],1.5); top=5.7-1.2*((A+47.2)/2.2)**2+1.3*rn+5*(lc-.42); w=(np.clip((top-P)/.7,0,1)*(np.abs(A+47.4)<3)*(P>2)*(1-yellow(willow)))[...,None]; wood=wood*(1-w)+willow*w
# through the gaps high in the crown the photograph has the sky: there the wood ends lower
SKYf=store(np.stack([full(S8*tint[...,k]) for k in range(3)],-1)); w=np.clip((P-np.interp(A,[-64,-57,-53,-50],[12.6,14,17,24])-.5*rn)/.25,0,1)[...,None]; wood=wood*(1-w)+SKYf*w
w=np.clip((P+1.6)/.2,0,1)[...,None]; B=lawn*(1-w)+wood*w; B=q[:y1,:x1]*(1-hole[...,None])+B*hole[...,None]
half_=lambda v: (v[::2,::2]+v[1::2,::2]+v[::2,1::2]+v[1::2,1::2])/4; Bh=half.copy(); Bh[:y1//2,:x1//2]=half_(B)
# where the mask is wide for the sky's sake, behind it there has to be sky
m1=np.maximum(m*(1-bare),wide*np.clip(gaussian_filter(binary_erosion(np.abs(Bh-SKY).max(-1)<.05,iterations=4).astype(np.float32),1)*2-1,0,1)); said('behind')
# --- nets
def at3(R,a,y): return np.stack([EYE[0]+R*np.cos(r(a)),EYE[1]+y,EYE[2]+R*np.sin(r(a))],-1)
a=np.arange(-95,130.01,1.); R=R0(a); rows=[at3(R,a,R*np.tan(r(p))) for p in (72.,58.,46.,30.,15.)]+[at3(R,a,np.full_like(R,-HIGH))]+[at3(R*f,a,np.full_like(R,-HIGH)) for f in (.6,.35,.2,.11,.06,.03,.015)]; V0=np.stack(rows); nr=len(rows); V0=V0.reshape(-1,3)
a1=np.arange(-95,-39.9,1.); p1=np.r_[47,np.arange(44,-9,-1.5)]; GA,GP=np.meshgrid(a1,p1); D1=R1(GA,GP); V1=at3(D1,GA,D1*np.tan(r(GP))).reshape(-1,3); w1=maximum_filter(m1,size=31); g=at_(w1,GA,np.minimum(GP,45.9)).reshape(-1)>.004; c=len(a1); j=(np.arange(len(p1)-1)[:,None]*c+np.arange(c-1)).reshape(-1); T=np.stack([j,j+c,j+1,j+1,j+c,j+c+1],-1).reshape(-1,3); T=T[g[T].any(1)]; used=np.unique(T); to=np.zeros(len(V1),int); to[used]=np.arange(len(used)); V1,T1=V1[used],to[T]
V=np.round(np.concatenate([V0,V1])*100); print('widest',np.abs(V).max()/100); V=V.clip(-32767,32767).astype(np.int16).reshape(-1); V=np.concatenate([V,np.zeros(len(V)%2,np.int16)]); head=np.array([1+4+8,len(a),nr,len(V1),T1.size,0,0]+[round(v*100) for v in EYE]+[round(v*10) for v in(bend.ACROSS.lo,bend.ACROSS.hi,bend.ACROSS.s,bend.UP.lo,bend.UP.hi,bend.UP.s)]+[0,0,round(x1/W*1e6),round(y1/H*1e6)],np.int32)
open(f'{O}/shape.bin','wb').write(head.tobytes()+V.tobytes()+T1.astype(np.uint16).tobytes()); said('triangles',2*(len(a)-1)*(nr-1),len(T1))
def b(z): return (np.clip(z,0,1)*255+.5).astype(np.uint8)
def kept(s): x=np.clip(s*s,0,1); return b(np.where(x<.0031308,12.92*x,1.055*np.maximum(x,1e-7)**(1/2.4)-.055))      # with a screen's curve, which the graphics card takes off again before it mixes neighbouring dots
def housed(a,p,high=3.9,low=.14,z0=.3):
    """How much of the sky the house leaves to the lawn, at angles from the camera's place in the room."""
    d=1.6/np.tan(np.radians(np.clip(-p,.5,89))); x,z=EYE[0]+d*np.cos(np.radians(a))-3.25,d*np.sin(np.radians(a))+z0-4.39; off=np.hypot(np.maximum(x,0),np.maximum(z,0)); return .5+.5*off/np.sqrt(off**2+(high+low)**2)
# the house stands on that lawn now, and takes some of its sky from what lies near
def shaded(s,h,w,y0,y1):
    a_,p_=bend.angles(w,h); a_,p_=np.meshgrid(a_,p_[y0:y1]); on=np.clip((-np.degrees(np.arctan(1.6/R0(a_)))-p_)/.4,0,1); f=1-on*(1-housed(a_,p_)); x=s*s; c=x/np.maximum(1-x.max(-1,keepdims=True),1e-3)*f[...,None]; return np.sqrt(c/(1+c.max(-1,keepdims=True)))
q=np.concatenate([shaded(q[y:y+256],H,W,y,min(H,y+256)) for y in range(0,H,256)]); B=np.concatenate([shaded(np.pad(B[y:y+256],((0,0),(0,W-x1),(0,0)),mode='edge'),H,W,y,min(y1,y+256))[:,:x1] for y in range(0,y1,256)])
sway=gaussian_filter(m1*np.clip((hP+4)/3,0,1),2); gone=gaussian_filter(np.maximum(bare,gone*(m1<.5))*(hP>-2),1); Image.fromarray(b(np.stack([m1,gone,sway],-1))).save(f'{O}/mattes.webp',quality=82,method=5); Image.fromarray(kept(B)).save(f'{O}/behind.avif',quality=int(os.environ.get('QB','60')),speed=6); Image.fromarray(kept(q)).save(f'{O}/colour.avif',quality=int(os.environ.get('Q','68')),speed=6,subsampling='4:2:0')
Image.fromarray(b(np.sqrt(B))).save(f'{F}/behind-look.jpg'); Image.fromarray(b(np.sqrt(half))).save(f'{F}/half-look.jpg'); Image.fromarray(b(np.stack([m1,gone,sway],-1))).save(f'{F}/mattes-look.jpg'); t=0
for f in ('colour.avif','behind.avif','mattes.webp','shape.bin'): z=os.path.getsize(f'{O}/{f}'); t+=z; print(f,z)
said('together',t)
