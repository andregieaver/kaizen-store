# path.py <the lawn's picture, or what lies behind it> <out> [mattes.webp of the garden, for the picture; its shape.bin, for what lies behind] [quality] : takes the path away that runs along the
# wood's foot. It lay across the whole lawn as one pale line, and nearly every judge named that line as the edge between a photograph and a painted cloth. The wood is drawn down over it, by a little here and more there, so all of it
# stays the photograph's own; and before its foot it is dark, and the grass stands long.
import sys, os
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bend
Image.MAX_IMAGE_PIXELS=None
from_,out=sys.argv[1:3]; shape,mattes=(next((a for a in sys.argv[3:] if a.endswith(end)),None) for end in ('.bin','.webp')); quality=int(next((a for a in sys.argv[3:] if a.isdigit()),62))
im=Image.open(from_); q=np.asarray(im.convert('RGB')).astype(np.float32)/255; H,W=q.shape[:2]
# Which part of the whole picture it is, and so which way each dot lies.
left,top,right,foot=(np.frombuffer(open(shape,'rb').read()[64:80],np.int32)/1e6) if shape else (0,0,1,1)
A=bend.ACROSS.back(left+(right-left)*(np.arange(W)+.5)/W); P=bend.UP.back(1-(top+(foot-top)*(np.arange(H)+.5)/H))
cols=np.nonzero((A>-75)&(A<-34.5))[0]; rows=np.nonzero((P>-3.2)&(P<3.4))[0]
if len(cols)==0: sys.exit('nothing of it is there')
x0,x1,y0,y1=cols[0],cols[-1]+1,rows[0],rows[-1]+1; a,p=np.meshgrid(A[x0:x1],P[y0:y1]); cut=q[y0:y1,x0:x1]
# The path's middle, and an even noise from -1 to 1 over directions, the same in every picture whatever its size.
path=np.interp(A[x0:x1],[-72,-68,-62,-57,-52,-42,-39.5,-37],[-1.55,-1.65,-1.76,-1.83,-1.72,-1.45,-1.22,-1.05])[None]
def noise(u,v,seed):
    g=np.random.default_rng(seed).uniform(-1,1,(257,257)); return map_coordinates(g,[np.mod(v,256),np.mod(u,256)],order=3,mode='grid-wrap')
one=np.zeros_like(A[x0:x1]); u=A[x0:x1]+100
rag=.55*noise(u*1.1,one+3.3,1)+.3*noise(u*3.7,one+7.7,2)+.25*noise(u*11,one+1.1,3)
ends=np.clip((A[x0:x1]+36.2)/-1.6,0,1)*np.clip((A[x0:x1]+74.5)/3,0,1)
# What stands nearest, an oak and the bush by the terrace, stands before the path as well. In the picture both stay as they are; only what lies behind them has the wood's shade, or a dark line runs across the bush.
stands=np.zeros(a.shape,np.float32)
if mattes: m=np.asarray(Image.open(mattes).convert('RGB'))[...,0].astype(np.float32)/255; stands=map_coordinates(m,[(1-bend.UP.to(p))*m.shape[0]-.5,bend.ACROSS.to(a)*m.shape[1]-.5],order=1,mode='nearest')
# How far down the wood comes there, in degrees, and to where: past the path's lower edge everywhere, ragged. Above it is drawn longer, less and less up to two and a half degrees over the horizon.
down=(.42+.16*rag)*ends; low=np.minimum(path-.19-.15*(rag+.5*noise(a*23,p*17,4)),path-.14); reach=np.clip((2.5-p)/(2.5-path),0,1)
drawn=np.stack([map_coordinates(q[...,k],[(1-((bend.UP.to(p+down*reach**1.3)))-top)/(foot-top)*H-.5,np.broadcast_to(np.arange(x0,x1),a.shape)],order=1,mode='nearest') for k in range(3)],-1)
over=np.clip((p-low)/.05+.5,0,1)*(ends>0)*np.clip((2.5-p)/.5,0,1)
# The one shrub that stands before the path goes on standing there: it is green, and the path is not.
green=np.clip((cut[...,1]/np.maximum(cut[...,0],.01)-1.02)/.1,0,1); over*=1-gaussian_filter(green*(a>-56.6)*(a<-52.8)*(p>-2.4)*(p<-1.3),W/9000); over*=1-stands
new=cut*(1-over[...,None])+drawn*over[...,None]
# Under the first boughs it is dark, more in some places; and the lawn before it is a little darker too. (Nothing upright may be painted there: that lies on the ground, and would lean like combed hair.)
near=np.exp(-((p-(path+.05))/.30)**2)*ends*(1-stands)
new*=(1-near*(.22+.2*rag+.16*noise(a*5.5,p*9,5)))[...,None]
long_=np.clip((low+.05-p)/.05,0,1)*np.exp(-np.maximum(low-p,0)/.42)*ends*(1-stands); patches=noise(a*.9,p*7,6)
new*=1-(long_*(.44+.16*patches))[...,None]*np.array([1.04,.96,1.08],np.float32)
q[y0:y1,x0:x1]=np.clip(new,0,1)
Image.fromarray((q*255+.5).astype(np.uint8)).save(out,quality=quality,speed=6,subsampling='4:4:4' if W<8000 else '4:2:0'); print(out,W,H,os.path.getsize(out))
