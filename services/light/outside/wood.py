# wood.py <the .hdr> <middle> <mirrored> <a0> <a1> <p0> <p1> <out.npy> : a piece of the panorama's ring as it is (half the panorama's fineness, float16), from a0 to a1 degrees right of straight out and
# from p0 to p1 over the horizon: real wood that nobody sees from the room, to put behind what stands near where the photograph has nothing.
import sys,subprocess,numpy as np
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__))); import pano
path,mid,flip=sys.argv[1],float(sys.argv[2]),int(sys.argv[3]); a0,a1,p0,p1=[float(v) for v in sys.argv[4:8]]; w,h=pano.size_of(path); per=w/360
at=lambda a: ((mid+(-a if flip else a))/360+.5)%1*w
x0,x1=sorted((at(a0),at(a1))); assert x1-x0<w/2,'over the seam'; x0,x1,y0,y1=int(x0),int(x1),int((90-p1)*per),int((90-p0)*per); cw,ch=(x1-x0)//2*2,(y1-y0)//2*2
raw=subprocess.run(['ffmpeg','-v','error','-threads','2','-i',path,'-vf',f'crop={cw}:{ch}:{x0}:{y0}:exact=1','-f','rawvideo','-pix_fmt','gbrpf32le','-'],stdout=subprocess.PIPE,check=True).stdout
a=np.frombuffer(raw,'<f4').reshape(3,ch,cw); a=np.stack([a[2],a[0],a[1]],-1); a=(a[::2,::2]+a[1::2,::2]+a[::2,1::2]+a[1::2,1::2])/4; a=a[:,::-1] if flip else a
np.save(sys.argv[8],a.astype(np.float16)); print('wood',a.shape,'from',a0,p1,'dots a degree',per/2,'mean',a.mean((0,1)).round(4))
