# leaves.py <garden folder> <lawn.avif> : how many fallen leaves the photographed lawn has at each place beyond the terrace, and whether that can be read off its colour; and what grass and leaves are like
# in the lawn seen from above (`foot.py`). The numbers in `seam.ts` (BLADES, FALLEN, strewn) come from here.
import sys
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
import numpy as np
from PIL import Image
from bend import ACROSS, UP
def light(path): c=np.asarray(Image.open(path).convert('RGB')).astype(np.float32)/255; return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
def leafy(c): t=np.clip((c[...,0]/np.maximum(c[...,1],1e-4)-.92)/.2,0,1); return t*t*(3-2*t)       # leaves are yellow to brown, and grass never is
def means(c,l): return (c*(1-l)[...,None]).sum((0,1))/(1-l).sum(),(c*l[...,None]).sum((0,1))/max(l.sum(),1e-3)
q=light(sys.argv[1]+'/colour.avif'); q=q/np.maximum(1-q.max(-1,keepdims=True),.02); H,W=q.shape[:2]
STAND,LAWN,EDGE=(.4,1.46,.3),-.14,5.81; fine=np.arange(-.5,.5,.01); rows=[]
for x in np.arange(EDGE+.2,EDGE+9.3,1.):
    for z in np.arange(-9,9.1,2.):
        X,Z=np.meshgrid(x+fine,z+fine,indexing='ij'); dx,dz=X-STAND[0],Z-STAND[2]; a,p=np.degrees(np.arctan2(dz,dx)),np.degrees(np.arctan2(LAWN-STAND[1],np.hypot(dx,dz)))
        c=q[np.clip(((1-UP.to(p))*H).astype(int),0,H-1),np.clip((ACROSS.to(a)*W).astype(int),0,W-1)]; l=leafy(c); m=c.mean((0,1)); rows.append((x-EDGE,z,l.mean(),m[0]/m[1]))
r=np.array(rows); n=len(np.arange(-9,9.1,2.))
print('share of leaves; down: metres beyond the kerb, across: along the glass')
for k in range(0,len(r),n): print(f'{r[k,0]:5.1f} ',' '.join(f'{v:5.2f}' for v in r[k:k+n,2]))
said=np.clip((r[:,3]-.7)/.8,0,1); print('red over green, less 0.7, over 0.8, says it to within',np.abs(said-r[:,2]).mean().round(3),'on the average and',np.percentile(np.abs(said-r[:,2]),95).round(3),'nineteen times out of twenty')
t=light(sys.argv[2]); l=leafy(t); g,f=means(t,l); print('from above: share',l.mean().round(3),'grass',g.round(3),'leaves',f.round(3))
