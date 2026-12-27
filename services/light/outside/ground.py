# ground.py <panorama.hdr> <eye's height in m> <half the side in m> <dots per m> <out.npy> <out.jpg> <open> : the ground round the camera's foot as seen from straight above, light as it is (float16); up in the picture is the panorama's middle
import sys, subprocess, re, numpy as np
from scipy.ndimage import map_coordinates
from PIL import Image
path,eye,half,per,out,jpg,opened=sys.argv[1],float(sys.argv[2]),float(sys.argv[3]),int(sys.argv[4]),sys.argv[5],sys.argv[6],float(sys.argv[7])
with open(path,'rb') as f: m=re.search(rb'-Y (\d+) \+X (\d+)',f.read(4096)); h,w=int(m.group(1)),int(m.group(2))
n=int(2*half*per); s=(np.arange(n)+.5)/per-half; X,F=np.meshgrid(s,-s)               # to the right, and away from the camera
far=np.hypot(X,F); u=(np.arctan2(X,F)/(2*np.pi)+.5)*w-.5; v=(90+np.degrees(np.arctan2(eye,far)))/180*h-.5; del far,X,F
y0=int(v.min())-2; ch=h-y0; u=u.astype(np.float32); v=(v-y0).astype(np.float32)
p=subprocess.Popen(['ffmpeg','-v','error','-threads','2','-i',path,'-vf',f'crop={w}:{ch}:0:{y0}:exact=1','-f','rawvideo','-pix_fmt','gbrpf32le','-'],stdout=subprocess.PIPE)
res=np.empty((n,n,3),np.float16)
for c in (1,2,0):
    a=np.frombuffer(p.stdout.read(w*ch*4),'<f4').reshape(ch,w); a=np.concatenate([a[:,-4:],a,a[:,:4]],1)
    for r in range(0,n,256): res[r:r+256,:,c]=map_coordinates(a,[v[r:r+256],u[r:r+256]+4],order=1,mode='nearest')
    del a
p.wait(); np.save(out,res); z=np.clip(res.astype(np.float32)*opened,0,1); z=np.where(z<.0031308,12.92*z,1.055*np.maximum(z,1e-5)**(1/2.4)-.055); Image.fromarray((z*255+.5).astype(np.uint8)).save(jpg,quality=90); print('ground',res.shape,'middle',np.median(res.reshape(-1,3).astype(np.float32),0))
