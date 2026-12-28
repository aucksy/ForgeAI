"""gait.py: the way of the feet in walking, running and marching, in plain numbers (28 Dec 2026), for free_cardio.py. y - = to the front. Hips at y = 0 here.
A step is worked out for one leg: f = 0 this foot touches the floor, f = duty it leaves the floor, f = 1 it touches again. On the floor the foot goes back with the belt (or the body goes over the foot that stands)."""
import math, numpy as np
rad=math.radians; deg=math.degrees
A1,A2=.4712,.4487   # thigh, lower leg of our body
def sm(a,b,v): x=min(1,max(0,(v-a)/(b-a))); return x*x*x*(x*(6*x-15)+10)
def ankle(ball,pitch):
    """ankle (y, z) of a foot that turns round its ball (pitch +, heel up) or round its heel (pitch -, toes up)"""
    a=rad(max(0,pitch)); y,z=ball+.158*math.cos(a)-.0456*math.sin(a),.030+.158*math.sin(a)+.0456*math.cos(a); t=rad(max(0,-pitch)); return np.array([y,z-.0016+.055*math.sin(t)])
def her(p0,v0,p1,v1,s): return (2*s**3-3*s*s+1)*p0+(s**3-2*s*s+s)*v0+(3*s*s-2*s**3)*p1+(s**3-s*s)*v1
def spline(x,y,m0,m1):
    """smooth line through the points (natural in between, with a given slope at both ends)"""
    x=np.array(x,float); y=np.array(y,float); n=len(x); h=np.diff(x); A=np.zeros((n,n)); r=np.zeros((n,*y.shape[1:])); A[0,0]=A[-1,-1]=1; r[0]=m0; r[-1]=m1
    for i in range(1,n-1): A[i,i-1:i+2]=[h[i],2*(h[i-1]+h[i]),h[i-1]]; r[i]=3*(h[i]*(y[i]-y[i-1])/h[i-1]+h[i-1]*(y[i+1]-y[i])/h[i])
    m=np.linalg.solve(A,r)
    def at(v): i=int(min(n-2,max(0,np.searchsorted(x,v,"right")-1))); return her(y[i],m[i]*h[i],y[i+1],m[i+1]*h[i],(v-x[i])/h[i])
    return at
class Leg:
    """G = way of the belt in one full turn (two steps), duty = part of the turn on the floor, y0 = ankle when it lands, pitch = [(f, degrees), ...] on the floor (first one at f 0, last one at f = duty), swing = [(g 0..1, y, z, degrees), ...] places of the ankle in the air"""
    def __init__(s,G,duty,y0,pitch,swing,heel=None):   # heel = (f where the heel starts to rise, power): one smooth rise up to the last pitch, faster and faster until the toes leave the floor (28 Dec: steps with a rest at each number made the knee jump)
        s.G,s.duty,s.y0,s.P,s.heel=G,duty,y0,pitch,heel; e=1e-4; a0,a1,b0,b1=(np.array([*s.floor(f)]) for f in(duty-e,duty,0,e)); k=1-duty; v0=(a1-a0)/e*k; v1=(b1-b0)/e*k
        X=[0,*[g for g,*_ in swing],1]; Y=[a1,*[np.array(p,float) for _,*p in swing],b0]; s.w=spline(X,Y,v0,v1)
    def pitch(s,f):
        P=s.P
        if s.heel and f>s.heel[0]: b=P[-2][1]; return b+(P[-1][1]-b)*((f-s.heel[0])/(s.duty-s.heel[0]))**s.heel[1]
        for (a,p),(b,q) in zip(P,P[1:]):
            if f<=b: return p+(q-p)*sm(a,b,f)
        return P[-1][1]
    def floor(s,f): p=s.pitch(f); y,z=ankle(s.y0+s.G*f-.158,p); return float(y),float(z),p
    def at(s,f):
        f=f%1.
        if f<=s.duty: y,z,p=s.floor(f); return y,z,p,-max(0,p)   # the toes stay flat
        g=(f-s.duty)/(1-s.duty); y,z,p=s.w(g); return float(y),float(z),float(p),-max(0,s.P[-1][1])*(1-sm(0,.5,g))-max(0,s.P[0][1])*sm(.45,1,g)   # the toes let go after the push and are ready before a landing on the toes
def joints(hip,an):
    """knee bend and thigh (degrees in front of straight down)"""
    dy,dz=an[0]-hip[0],hip[1]-an[1]; d=math.hypot(dy,dz); c=(d*d-A1*A1-A2*A2)/(2*A1*A2); b=0. if c>=1 else deg(math.acos(c)); th=deg(math.atan2(-dy,dz)); k=deg(math.asin(min(1,A2*math.sin(rad(b))/max(d,1e-6)))); return b,th+k,c>1
def table(L,hz,lean=0,n=20,hy=lambda u:0.):
    for i in range(n+1):
        u=i/n; h=(hy(u),hz(u)); r=[]
        for f in(u,u+.5): y,z,p,_=L.at(f); b,t,o=joints(h,(y,z)); r.append(f"y {y:+.2f} z {z:.3f} pitch {p:+5.0f} knee {b:4.0f}{'!' if o else ' '} hip {t+lean:+4.0f}")
        print(f"{u:.2f} hipz {h[1]:.3f} | "+" | ".join(r))
def acc(L,hz,T,hy=lambda u:0.,sh=0.,fps=30,n=240):
    """the biggest change of step from frame to frame (m) of the knee, the ankle and the toes of one leg, with the place f; T = seconds for one turn, sh = the hip's own phase"""
    dt=1/(fps*T); o={}
    def pts(f):
        y,z,p,_=L.at(f); h=(hy(f-sh),hz(f-sh)); b,t,c=joints(h,(y,z)); a=rad(t); q=rad(p); k=np.array([h[0]-A1*math.sin(a),h[1]-A1*math.cos(a)]); return {"knee":k,"ankle":np.array([y,z]),"toe":np.array([y-.18*math.cos(q),z-.18*math.sin(q)-.04]),"b":b}
    P=[pts(i/n) for i in range(n)]; pf=lambda f:pts(f)
    for k in("knee","ankle","toe"):
        v=[]
        for i in range(n): f=i/n; a,b_,c=(pf(f+d*dt)[k] for d in(-1,0,1)); b0=np.array([L.G*0,0]); v.append((float(np.linalg.norm(a-2*b_+c)),round(f,3)))
        o[k]=max(v)
    return o,min((p["b"],i/n) for i,p in enumerate(P)),max((p["b"],i/n) for i,p in enumerate(P))
