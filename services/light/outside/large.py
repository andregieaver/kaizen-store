# large.py <folder with light.npy, cut at 8192 x 3072> <out.avif> [quality] : the lawn's photograph alone, as fine as the panorama is (45 dots a degree), to take the place of colour.avif once the room is open. It is developed by
# park.py's own lines, so its light is the same. What is cut out of it and what lies behind go by where in the picture a thing is, and stay as they are.
import sys, os
here=os.path.dirname(os.path.abspath(__file__)); lines=open(f'{here}/park.py').read().split('\n'); folder,out=sys.argv[1:3]; quality=int(sys.argv[3]) if len(sys.argv)>3 else 60
own=lines[:next(k for k,v in enumerate(lines) if v.startswith('foot='))]
for name in ('def b(','def kept(','def housed(','def shaded('):
    k=next(k for k,v in enumerate(lines) if v.startswith(name)); own.append(lines[k]); k+=1
    while lines[k].startswith('    '): own.append(lines[k]); k+=1
sys.argv=[f'{here}/park.py',folder,os.path.dirname(os.path.abspath(out))]
room={'__file__':f'{here}/park.py','__name__':'park'}; exec(compile('\n'.join(own),f'{here}/park.py','exec'),room)
q,H,W,shaded,kept,np,Image=(room[k] for k in ('q','H','W','shaded','kept','np','Image'))
for y in range(0,H,256): q[y:y+256]=shaded(q[y:y+256],H,W,y,min(H,y+256))
Image.fromarray(kept(q)).save(out,quality=quality,speed=6,subsampling='4:2:0'); print(out,W,H,os.path.getsize(out))
