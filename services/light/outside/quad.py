# quad.py <folder with the cut photograph, light.npy> <out folder> : the sunny quadrangle cut into two: the lawn and the houses round it, and the pleached limes before them. Everything stands on upright walls and on level ground, so nothing can bend, tear or stretch.
import sys, os; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
import numpy as np, bend, time
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates, binary_dilation, binary_erosion, uniform_filter, distance_transform_edt, zoom, maximum_filter, minimum_filter1d, median_filter
F,O=sys.argv[1:3]; os.makedirs(O,exist_ok=True); T0=time.time(); r=np.radians
def said(*a): print('%5.1f'%(time.time()-T0),*a,flush=True)
OPEN=float(os.environ.get('OPEN','1.8')); K=float(os.environ.get('LARGER','1')); EYE=np.array([.4,1.6,0.]); GAIN=np.array([3.2,2.98,2.54],np.float32); KNEE,LETS=.3,.5; HIGH=1.6
L=np.load(f'{F}/light.npy',mmap_mode='r'); H,W=L.shape[:2]; q=np.empty((H,W,3),np.float32)
for y in range(0,H,256):
    c=np.asarray(L[y:y+256],np.float32); m=np.maximum(c.max(-1,keepdims=True),1e-4); c=c/(1+(m/KNEE)**2)**((1-LETS)/2); c=c*3*OPEN/GAIN; q[y:y+256]=np.sqrt(c/(1+c.max(-1,keepdims=True)))
for a0,a1,p0,p1,da in ((-26.33,-25.52,-4.05,.1,.86),(-25.35,-24.15,-3.98,.1,1.25)):
    x0,x1=[int(v) for v in (bend.ACROSS.to(np.array([a0-.3,a1+.3]))*W)]; y0,y1=[int(v) for v in ((1-bend.UP.to(np.array([p1+.3,p0-.3])))*H)]; aa,pp=bend.angles(W,H); aa,pp=np.meshgrid(aa[x0:x1],pp[y0:y1]); w=np.clip(np.minimum(np.minimum(aa-a0,a1-aa),np.minimum(pp-p0,p1-pp))/.1+.5,0,1)[...,None]
    other=np.stack([map_coordinates(q[...,k],[(1-bend.UP.to(pp))*H-.5,bend.ACROSS.to(aa+da)*W-.5],order=1) for k in range(3)],-1); q[y0:y1,x0:x1]=q[y0:y1,x0:x1]*(1-w)+other*w
half=(q[::2,::2]+q[1::2,::2]+q[::2,1::2]+q[1::2,1::2])/4; hH,hW=half.shape[:2]; ah,ph=bend.angles(hW,hH); hA,hP=np.meshgrid(ah,ph); lin=half**2; said('picture')
def at_(img,a,p): return map_coordinates(img,[(1-bend.UP.to(p))*hH-.5,bend.ACROSS.to(a)*hW-.5],order=1,mode='nearest')
def poly(shapes,ss=2):
    im=Image.new('L',(hW*ss,hH*ss)); d=ImageDraw.Draw(im)
    for s in shapes: s=np.array(s,float); d.polygon([(bend.ACROSS.to(x)*hW*ss,(1-bend.UP.to(y))*hH*ss) for x,y in s],fill=255)
    return np.asarray(im.resize((hW,hH),Image.BOX),np.float32)/255
# --- where everything stands: the way each wall faces (degrees), and how far off it is; measured from the feet of the trunks, the camera 1.60 m over the lawn (its paving stones are 20 cm long)
feet=dict(L=[(-83.75,8.0),(-74.1,7.6),(-64.85,7.2),(-57.5,6.5),(-51.15,6.1),(-46.35,5.5),(-42.1,5.0),(-38.6,4.6),(-36,4.1),(-33.6,3.8),(-31.4,3.55)],M=[(-26.7,3.5),(-22.35,3.5),(-18.1,3.55),(-13.2,3.6),(-8.2,3.6),(-3.5,3.55),(1.15,3.5),(5.85,3.45),(10.4,3.4),(14.5,3.35)],R=[(19.1,3.3),(23.7,4.1),(26.8,4.6),(30.2,5.0),(34.2,5.5),(39.85,6.0),(46.3,6.6),(53.1,7.1),(62.15,7.6),(70.25,7.75),(97.9,7.25),(106.1,7.25),(114.4,6.9),(120.85,6.6)])
TURN=float(np.mean([np.degrees(np.arctan2(*np.linalg.lstsq(np.array([[np.sin(r(a)),np.cos(r(a))] for a,_ in feet[k]]),np.array([np.tan(r(p)) for _,p in feet[k]]),rcond=None)[0]))-o for k,o in (('L',-90),('R',90))])); limes=[]
for k,o in (('L',-90),('M',0),('R',90)): c_=np.array([np.cos(r(a-TURN-o)) for a,_ in feet[k]]); t_=np.array([np.tan(r(p)) for _,p in feet[k]]); limes.append((TURN+o,HIGH/float((c_*t_).sum()/(c_*c_).sum()))); print(k,'off by degrees',np.round(np.degrees(np.arctan(c_*HIGH/limes[-1][1]))-np.array([p for _,p in feet[k]]),2))
houses=[(TURN-90,16.6),(TURN,31.6),(TURN+90,14.7)]; print('limes',limes,'houses',houses)
near=lambda walls,a: np.maximum.reduce([np.cos(r(a-t))/d for t,d in walls])      # one over the way to the nearest wall
def corner(w0,w1): a=np.linspace(w0[0],w1[0],9001); return float(a[np.argmin(np.abs(np.cos(r(a-w0[0]))/w0[1]-np.cos(r(a-w1[0]))/w1[1]))])
# --- the limes cut out
top=[(-95,23.5),(-92,24.5),(-88,25),(-80,25),(-77,24.5),(-74,24),(-70,23.3),(-66,22.3),(-62,21.5),(-58,20.8),(-55,20.3),(-52,19.6),(-49,18.8),(-46,18),(-44,17.2),(-42,16.4),(-40,15.5),(-38,14.6),(-36,13.8),(-34,12.9),(-32,12.1),(-30,11.5),(-28,10.8),(-26,10.5),(-22,10.6),(-15,10.9),(0,11),(10,10.8),(14,10.8),(18,11.2),(20,11.3),(23,12.3),(26,13.7),(28,14.4),(30,15),(33,15.8),(36,16.8),(40,18),(43,18.8),(47,19.2),(50,19.6),(53,19.9),(56,20.6),(60,21.7),(63,22),(66,22),(69,22.5),(71,22.8),(74,22.4),(77,22.3),(79,21.3),(80.5,20.3),(82,19.5)]
end1=[(82.6,18),(83.2,16.5),(83.3,14),(83.4,12),(83.6,10),(83,8),(82.5,6),(82.3,4),(81.5,2),(81,0),(80.5,-.8)]; start2=[(91.5,-1),(90.7,0),(89.5,2),(88,4),(87.8,6),(88.6,8),(88,10),(87.5,12.5),(87.7,14),(88.3,16),(90.5,17),(91,19)]
top2=[(92,20.3),(94,20.8),(97,21.5),(100,21.8),(103,21),(106,21),(109,20.4),(112,19.8),(115,19.3),(118,18.6),(121,17.8),(124,16.9),(127,16),(131,15.5)]
low=-.9; crowns=[top+end1+[(-95,low)],start2+top2+[(131,low)]]
trunks=[(-83.75,8.2,.95),(-74.1,7.8,.75),(-64.85,7.4,.65),(-57.5,6.7,.5),(-51.15,6.3,.52),(-46.35,5.7,.42),(-42.1,5.2,.42),(-38.6,4.7,.4),(-36,4.25,.45),(-33.6,3.95,.33),(-31.4,3.65,.3)]+[(a,p+.08,.27) for a,p in feet['M']]+[(a,p+.15,w) for (a,p),w in zip(feet['R'],(.3,.32,.35,.37,.42,.45,.55,.6,.65,.7,.75,.72,.68,.65))]+[(126.8,6.35,.6)]
C=poly(crowns); inside=C>.5; one=hW/225*1.0; sd=(distance_transform_edt(inside)-distance_transform_edt(~inside))/one      # degrees, straight out; a little off elsewhere, which does not matter
sm=lin.sum(-1)+2e-3; f3=np.stack([np.log(sm),(lin[...,1]-lin[...,0])/sm*3,(lin[...,1]-lin[...,2])/sm*2],-1); f3[...,0]=(f3[...,0]+6.5)/7.2; f3[...,1]=f3[...,1]*.5+.5; f3[...,2]=f3[...,2]*.5+.5; N=24; bins=np.clip((f3*N).astype(int),0,N-1); idx=bins[...,0]*N*N+bins[...,1]*N+bins[...,2]
llr=np.zeros((hH,hW),np.float32); wsum=np.zeros_like(llr); upper=hP>3
for z in np.arange(-95,131,9.):
    w=np.clip(1-np.abs(hA-z)/9,0,1)
    for side in (upper,~upper):
        zone=side&(np.abs(hA-z)<10); a_=zone&(sd>.9)&(sd<5); b_=zone&(sd<-.9)&(sd>-6)&(hP>-4.5)
        if a_.sum()<200 or b_.sum()<200: continue
        ha,hb=[gaussian_filter(np.bincount(idx[k],minlength=N**3).reshape(N,N,N).astype(np.float32),.8)/k.sum() for k in (a_,b_)]; t_=np.log((ha+2e-5)/(hb+2e-5)).reshape(-1); llr+=np.where(side,t_[idx]*w,0); wsum+=np.where(side,w,0)
llr/=np.maximum(wsum,1e-3); llr=np.clip(gaussian_filter(llr,.7),-4,4); hang=np.interp(hA,[-95,-34,-28,14,24,46,60,130],[1.5,1.5,.6,.6,.7,.6,.5,.5]); score=np.where((sd<0)&(hP<2),np.clip(sd/hang,-4,0),np.clip(sd/.45,-6,8))+llr*np.where(hP<2,1.15,.95); m=1/(1+np.exp(-score)); m=np.where(sd>1.6,1,np.where(sd<-np.where(hP<2,np.interp(hA,[-95,-34,-28,130],[3.8,3.2,1.7,1.7]),2.2),0,m)); said('leaves told from what is behind them')
def guided(m,rad,eps):
    I=half; n=2*rad+1; f=lambda z: uniform_filter(z,n,mode='nearest'); mu=np.stack([f(I[...,k]) for k in range(3)],-1); mp=f(m); cov=np.stack([f(I[...,k]*m) for k in range(3)],-1)-mu*mp[...,None]; S=np.empty((hH,hW,3,3),np.float32)
    for i in range(3):
        for j in range(i,3): S[...,i,j]=S[...,j,i]=f(I[...,i]*I[...,j])-mu[...,i]*mu[...,j]
    S+=np.eye(3,dtype=np.float32)*eps; A=np.linalg.solve(S,cov[...,None])[...,0]; b=mp-(A*mu).sum(-1); return (np.stack([f(A[...,k]) for k in range(3)],-1)*I).sum(-1)+f(b)
crown=np.clip((np.clip(guided(m.astype(np.float32),3,3e-4),0,1)-.2)/.6,0,1); crown=np.where(sd>1.8,1,np.where(sd<-4.,0,crown))
# the sky by itself, going on smoothly
blue=(lin[...,2]>lin[...,0]*1.12)|((lin.min(-1)>.36)&(hA>-20)); over_=np.interp(hA,[-95,-43.2,-43,-39.5,-37.5,-21.6,-20,-15,8.5,13.5,14,62,64,67.5,69,112,113,126,127,130],[36,36,15.6,15.6,19.5,19.5,15.5,16.6,16.4,14,9,22,25.5,25.5,24.6,24.6,29,29,20,20])
ks=blue&(sd<-1.4)&(hP>over_)&(hP>9); k8=8; h8,w8=hH//k8,hW//k8; kn=ks[:h8*k8,:w8*k8].reshape(h8,k8,w8,k8).mean((1,3)); s8=np.stack([(half[...,k]*ks).reshape(h8,k8,w8,k8).mean((1,3)) for k in range(3)],-1)/np.maximum(kn,1e-3)[...,None]; kn=kn>.7
def fill8(v):
    s=None
    for k,n in zip((16,4,1),(300,200,150)):
        a_,b_=h8//k,w8//k; q_=(v*kn)[:a_*k,:b_*k].reshape(a_,k,b_,k).sum((1,3)); c_=kn[:a_*k,:b_*k].reshape(a_,k,b_,k).sum((1,3)); kk=c_>0; vv=np.where(kk,q_/np.maximum(c_,1),0); s=np.where(kk,vv,vv[kk].mean() if s is None else zoom(s,(a_/s.shape[0],b_/s.shape[1]),order=1)[:a_,:b_])
        for _ in range(n): u_=np.pad(s,1,mode='edge'); u_=(u_[:-2,1:-1]+u_[2:,1:-1]+u_[1:-1,:-2]+u_[1:-1,2:])/4; s=np.where(kk,vv,u_)
    return s
SKY=np.stack([zoom(fill8(s8[...,k]),(hH/h8,hW/w8),order=1)[:hH,:hW] for k in range(3)],-1)
inski=np.maximum(np.clip(np.minimum(hA+43.0,-38.0-hA)/.5+.5,0,1),np.clip(np.minimum(hA-13.6,66.5-hA)/.5+.5,0,1))*np.clip((hP-8)/1,0,1)      # what lies behind the crowns' edge here is sky
sl=SKY**2; shut=np.clip((sl[...,2]-lin[...,2])/np.maximum(sl[...,2]-.045,.05),0,1); shut=np.clip((shut-.12)/.74,0,1)*np.clip((3.6+sd)/.6,0,1); crown=crown*(1-inski)+inski*np.where(sd>1.3,np.maximum(crown*np.clip((sd-1.3)/.5,0,1),shut),shut); chimney=(hA>62.6)&(hA<67.6)&(hP>21.9); crown=np.where(chimney,np.where(hP>22.6,0,crown),crown)
stem=poly([[(a-w*.8,.4),(a+w*.8,.4),(a+w*.8,-p*.55),(a+w*1.02,-p+.12),(a+w*.7,-p),(a-w*.7,-p),(a-w*1.02,-p+.12),(a-w*.8,-p*.55)] for a,p,w in trunks],4); t_=np.clip((np.clip(guided(stem,3,1e-4),0,1)-.25)/.5,0,1); stem=np.where(gaussian_filter(stem,1.5)>.02,np.maximum(t_,np.clip(stem*1.2-.2,0,1)*.9),0)
m1=np.maximum(crown,stem); said('cut')
# --- what lies behind them
hole=gaussian_filter((m1>.02).astype(np.float32),2.0)>.08; B=half.copy(); clear=~hole
def pingpong(x,w): t=np.mod(x,2*w); return np.where(t>w,2*w-t,t)
# behind the crowns what one sees over them goes on downward, mirrored at an even edge
up_=hole&(hP>1); first=np.where(up_.any(0),up_.argmax(0),hH//2); edge=gaussian_filter1d(minimum_filter1d(first.astype(np.float32),21),7)-2; pe=np.interp(edge,np.arange(hH),ph)
src=pe[None]+pingpong(np.maximum(pe[None]-hP,0),4.5); over=np.stack([at_(half[...,k],hA,src) for k in range(3)],-1); isky=gaussian_filter(np.where(at_(gaussian_filter((blue&clear).astype(np.float32),(4,12)),hA,np.broadcast_to(pe[None]+1.2,hA.shape))>.75,1.,0.).astype(np.float32),6)[...,None]; over=over*(1-isky)+SKY*isky
dark=np.stack([gaussian_filter(np.where(hP>0,half[...,k],0),(10,25)) for k in range(3)],-1)*.55
w=np.clip((pe[None]-hP-6)/3,0,1)[...,None]; crownfill=over*(1-w)+dark*w; v_=np.interp(hA,[-95,-34,-28,14,24,130],[-2.2,-1.9,-1.45,-1.45,-1.5,-1.7]); FROM=(hole&(hP>v_)); w=np.clip((pe[None]-hP)/2,0,1)[...,None]; B=np.where((hole&(hP>low-.2))[...,None],crownfill,B)
# the porch with its clock is the same on both sides of its middle
AX=83.95; g_=np.clip(1-np.abs(hA-AX)/7.5,0,1); two=2*AX-hA; free=at_(clear.astype(np.float32),two,hP)>.99; use=hole&(np.abs(hA-AX)<7.5)&free&(hP<24)&(hP>-6)
other=np.stack([at_(half[...,k],two,hP) for k in range(3)],-1); B=np.where(use[...,None],other,B)
# where both sides are hidden: the wall beside, mirrored again and again, row by row
known=(clear|use)&(np.abs(hA-AX)<7.5)
for side in (-1,1):
    zone=hole&~use&(side*(hA-AX)>0)&(np.abs(hA-AX)<13)&(hP>low-.2)&(hP<23)
    if not zone.any(): continue
    k_=known&(side*(hA-AX)>=0); lim=np.where(k_.any(1),np.max(np.where(k_,side*(hA-AX),-1),1),1.); lim=np.maximum(gaussian_filter1d(-maximum_filter(-lim,31),8)-.25,.8)[:,None]; d_=side*(hA-AX); s_=AX+side*(lim-pingpong(np.maximum(d_-lim,0),np.minimum(lim*.9,2.6))); t_=np.stack([at_(B[...,k],s_,hP) for k in range(3)],-1); calm=np.stack([gaussian_filter(t_[...,k],(9,30)) for k in range(3)],-1); u=np.clip((d_-lim)/1.6,0,1)[...,None]; t_=t_*(1-u)+calm*u; w=np.clip((13-np.abs(hA-AX))/2,0,1)[...,None]; B=np.where(zone[...,None],t_*w+B*(1-w),B)
# below the crowns, and behind the trunks: from both sides, row by row
low_=hole&(hP<=v_+.02)
for y in np.nonzero(low_.any(1))[0]:
    x=np.nonzero(low_[y])[0]; cut=np.nonzero(np.diff(x)>1)[0]; starts=np.r_[x[0],x[cut+1]]; ends=np.r_[x[cut],x[-1]]
    for a_,b_ in zip(starts,ends):
        i=np.arange(a_,b_+1); n=b_-a_+1; before=a_-1-((i-a_)%max(min(n,a_-1,60),1)); after=b_+1+((b_-i)%max(min(n,hW-b_-2,60),1)); inb,ina=before>=0,after<hW; before,after=np.clip(before,0,hW-1),np.clip(after,0,hW-1); okb,oka=clear[y,before]&inb,clear[y,after]&ina; u=(i-a_+.5)/n; u=np.clip((u-.5)/.14+.5,0,1); wb=np.where(okb,1-u,0)+1e-4; wa=np.where(oka,u,0)+1e-4; B[y,i]=(half[y,before]*wb[:,None]+half[y,after]*wa[:,None])/(wa+wb)[:,None]
# and what one sees under the crowns goes on upward behind them
gap=np.clip((np.abs(hA-AX)-9)/2,0,1); w=(np.clip((3.6-hP)/1.2,0,1)*gap*FROM)[...,None]; t_=np.stack([at_(B[...,k],hA,v_-pingpong(np.maximum(hP-v_,0),1.15)) for k in range(3)],-1); B=B*(1-w)+t_*w
soft=np.stack([gaussian_filter(B[...,k],(.35,.5)) for k in range(3)],-1); w=gaussian_filter((low_).astype(np.float32),1.5)[...,None]; B=np.where(low_[...,None],soft*w+B*(1-w),B); said('behind')
# --- the nets: walls and ground, a corner in each corner
def at3(R,a,y): X=np.stack([EYE[0]+K*R*np.cos(r(a)),EYE[1]+K*y,EYE[2]+K*R*np.sin(r(a))],-1); return X
c0,c1=corner(houses[0],houses[1]),corner(houses[1],houses[2]); a=np.unique(np.r_[np.linspace(-95,c0,12),np.linspace(c0,c1,12),np.linspace(c1,130,18)]); R=1/near(houses,a); ups=np.r_[74.,60.,46.]; rows=[]
for p in ups: rows.append(at3(R,a,R*np.tan(r(p))))
for f in np.linspace(1,0,8)[1:]: rows.append(at3(R,a,-HIGH+f*(R*np.tan(r(46.))+HIGH)))
for f in (.75,.5,.3,.18,.1,.05,.02): rows.append(at3(R*f,a,np.full_like(R,-HIGH)))
V0=np.stack(rows); nr=len(rows); V0=V0.reshape(-1,3)
b0,b1=corner(limes[0],limes[1]),corner(limes[1],limes[2]); a1=np.unique(np.r_[np.arange(-95,b0,1.2),b0,np.arange(b0+1.2,b1,1.2),b1,np.arange(b1+1.2,130.01,1.2)]); p1=np.arange(28,-9.5,-1.2); GA,GP=np.meshgrid(a1,p1); R1=1/near(limes,GA); V1=at3(R1,GA,R1*np.tan(r(GP))).reshape(-1,3); w1=maximum_filter(m1,size=31); w=at_(w1,GA,GP).reshape(-1)>.004; c=len(a1); j=(np.arange(len(p1)-1)[:,None]*c+np.arange(c-1)).reshape(-1); T=np.stack([j,j+c,j+1,j+1,j+c,j+c+1],-1).reshape(-1,3); T=T[w[T].any(1)]; used=np.unique(T); to=np.zeros(len(V1),int); to[used]=np.arange(len(used)); V1,T1=V1[used],to[T]
V=np.round(np.concatenate([V0,V1])*100).clip(-32767,32767).astype(np.int16).reshape(-1); V=np.concatenate([V,np.zeros(len(V)%2,np.int16)]); head=np.array([3,len(a),nr,len(V1),T1.size,0,0]+[round(v*100) for v in EYE]+[round(v*10) for v in(bend.ACROSS.lo,bend.ACROSS.hi,bend.ACROSS.s,bend.UP.lo,bend.UP.hi,bend.UP.s)],np.int32)
open(f'{O}/shape.bin','wb').write(head.tobytes()+V.tobytes()+T1.astype(np.uint16).tobytes()); said('triangles',2*(len(a)-1)*(nr-1),len(T1),'corners at',c0,c1,b0,b1)
def b(z): return (np.clip(z,0,1)*255+.5).astype(np.uint8)
# All of the cutting was done in a developed picture, in which walls, leaves and sky lie closer together. What is handed over is the light as it was, times 3 OPEN, and nothing else.
def straight(s):
    x=s*s; c=x/np.maximum(1-x.max(-1,keepdims=True),1e-3)*GAIN/(3*OPEN); less=np.maximum(c.max(-1,keepdims=True),1e-6); A=(less/KNEE)**4; m=KNEE*np.sqrt((A+np.sqrt(A*A+4*A))/2); c=c*(m/less)*3*OPEN/GAIN; return np.sqrt(c/(1+c.max(-1,keepdims=True)))
back=straight(q[::16,::16]); real=np.asarray(L[::16,::16],np.float32)*3*OPEN/GAIN; real=np.sqrt(real/(1+real.max(-1,keepdims=True))); print('taken back to within',float(np.percentile(np.abs(back-real),99.9)))
def kept(s): x=np.clip(s*s,0,1); return b(np.where(x<.0031308,12.92*x,1.055*np.maximum(x,1e-7)**(1/2.4)-.055))      # with a screen's curve, which the graphics card takes off again before it mixes neighbouring dots
def housed(a,p,high=3.9,low=.14,z0=.3):
    """How much of the sky the house leaves to the lawn, at angles from the camera's place in the room."""
    d=1.6/np.tan(np.radians(np.clip(-p,.5,89))); x,z=EYE[0]+d*np.cos(np.radians(a))-3.25,d*np.sin(np.radians(a))+z0-4.39; off=np.hypot(np.maximum(x,0),np.maximum(z,0)); return .5+.5*off/np.sqrt(off**2+(high+low)**2)
# the house stands on that lawn now: in the sun it takes from it only some of the sky's share, which is a quarter
def shaded(s,h,w):
    a_,p_=bend.angles(w,h); a_,p_=np.meshgrid(a_,p_); on=np.clip((-np.degrees(np.arctan(HIGH*near(houses,a_)))-p_)/.4,0,1); f=1-.35*on*(1-housed(a_,p_)); x=s*s; c=x/np.maximum(1-x.max(-1,keepdims=True),1e-3)*f[...,None]; return np.sqrt(c/(1+c.max(-1,keepdims=True)))
q=shaded(straight(q),H,W); B=shaded(straight(B),hH,hW)
sway=gaussian_filter(crown*np.clip((hP-.5)/2,0,1),2); Image.fromarray(b(np.stack([m1,0*m1,sway],-1))).save(f'{O}/mattes.webp',quality=82,method=5); Image.fromarray(kept(B)).save(f'{O}/behind.avif',quality=int(os.environ.get('QB','64')),speed=6); Image.fromarray(kept(q)).save(f'{O}/colour.avif',quality=int(os.environ.get('Q','76')),speed=6,subsampling='4:2:0')
np.save(f'{F}/half.npy',half.astype(np.float16)); np.save(f'{F}/m1.npy',m1.astype(np.float16)); Image.fromarray(b(np.sqrt(B))).save(f'{F}/behind-look.jpg'); Image.fromarray(b(np.stack([m1,llr*.125+.5,sway],-1))).save(f'{F}/mattes-look.jpg'); t=0
for f in ('colour.avif','behind.avif','mattes.webp','shape.bin'): z=os.path.getsize(f'{O}/{f}'); t+=z; print(f,z)
said('together',t)
