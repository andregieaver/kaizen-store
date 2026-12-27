# How the panorama lies in the page's picture: finest straight out and at the horizon, coarser to the sides and to the zenith. The page's shader has
# the same two lines (`bend` in photographed/garden.ts).
import numpy as np
class Bend:
    """u = (f(a) - f(a0)) / (f(a1) - f(a0)) with f(a) = a / sqrt(1 + (a / s)^2), in degrees."""
    def __init__(self,lo,hi,s): self.lo,self.hi,self.s=lo,hi,s; self.f0,self.f1=self.f(lo),self.f(hi)
    def f(self,a): return a/np.sqrt(1+(a/self.s)**2)
    def to(self,a): return (self.f(a)-self.f0)/(self.f1-self.f0)
    def back(self,u): y=self.f0+u*(self.f1-self.f0); return y/np.sqrt(1-(y/self.s)**2)
ACROSS=Bend(-95.,130.,100.); UP=Bend(-20.,46.,60.)
def angles(W,H):
    """The angle to the right and over the horizon of each dot, in degrees; the first row is the highest."""
    return ACROSS.back((np.arange(W)+.5)/W), UP.back(1-(np.arange(H)+.5)/H)
