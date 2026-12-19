"""V3 relief and fiber fields in hundredths of standing height."""
import numpy as np

STRENGTH = .119

def fade(t):
    t = np.clip(t,0,1)
    return t*t*(3-2*t)

def g(t):
    return np.exp(-t*t)

def silhouette(points):
    x,y,z = points.T
    a = abs(x)
    s = np.sign(x)
    # Rounded shoulder caps and slightly longer-looking lower arms.
    arm = fade((a-11)/2.5)*fade((z-36)/4)
    x += s*arm*(.31*g((z-80)/3.1)+.20*g((z-60)/3.65)+.29*fade((64-z)/12))
    z -= arm*.73*fade((65-z)/12)
    # Ease the transition from thigh to knee and straighten the lower legs.
    x += s*fade((13-a)/2)*(.27*g((z-34)/4.3)-.28*g((z-20)/6))
    # A quieter central abdominal groove.
    y -= .26*fade((-y-4)/2)*g(a/.65)*g((z-67)/7)
    return points

def refine(a,y,z,front,back,chest,spine,arm,leg,line,mound):
    # Deltoid insertion and layered upper arm contours.
    u = a-14.8+.29*(z-71)
    cap = arm*g((z-79.4)/3.95)
    mound(a-13.35,cap,2.6,.28)
    line(z-75.3+.9*u-.19*u*u,arm*g((u-.4)/2.6),.33,.12)
    line(a-11.3+.36*(z-81),cap*front,.33,.13)
    mound(u+.48,arm*front*g((z-70)/4.1),1.44,.33)
    line(u-1.1-.036*(z-70)**2,arm*front*g((z-70)/4.9),.28,.14)
    line(y+.37+.17*(z-70),arm*g((z-71)/4.4),.38,.17)
    mound(y-1,arm*g((z-71)/4.5),1.35,.20)
    line(y+.68-.24*(z-61),arm*g((z-60)/5.1),.31,.15)
    line(a-17.15-.08*(z-55),arm*front*g((z-56)/4.8),.25,.13)
    mound(a-16.55,arm*g((z-57)/4.9),1.48,.16)
    # Fan-shaped upper chest, clavicles and interlocking serratus.
    mound(z-79-.19*a,chest*g((a-4.9)/4),1.12,.19)
    line(z-81.2-.16*a+.034*(a-5)**2,chest*g((a-5)/4.6),.29,.14)
    mound(a-5.03-.31*(z-65),chest*g((z-65)/4.1),1.24,.19)
    for h in (66.9,68.65,70.4):
        mound(z-h-.67*(a-5)-.62,chest*g((a-6.3)/1.35),.56,.155)
    line(a-4.05-.18*(z-65),chest*g((z-65)/4.8),.28,.12)
    # Sweep the scapular planes into the latissimus and narrow lumbar tendons.
    trap = 71.3+1.52*a-.059*a*a
    line(z-trap,spine*g((a-4.5)/2.6),.36,.125)
    mound(z-trap-1.72,spine*g((a-4.2)/4),1.45,.29)
    mound(z-79.5+.43*(a-7),spine*g((a-7.3)/3.1),1.16,.32)
    mound(z-76.5+.28*(a-8),spine*g((a-7.2)/3.6),.94,.22)
    line(z-73.6-.28*(a-7),spine*g((a-7.7)/2.35),.33,.085)
    line(a-3-.42*(z-65)-.024*(z-66)**2,spine*g((z-67)/5),.32,.17)
    mound(a-1.46-.12*(z-62),spine*g((z-63)/4.8),.84,.21)
    line(z-56.7-.82*a+.046*a*a,spine*g((a-4.7)/3.5),.29,.16)
    # Teardrop above the knee, long outer sweep and two distinct calf heads.
    q = a-6.45+.13*(z-42)
    line(q+1.74-.29*(z-40)+.021*(z-41)**2,leg*front*g((z-42)/6.7),.36,.20)
    line(q-2.32+.016*(z-42)**2,leg*front*g((z-39)/4.4),.38,.14)
    mound(q-2.78,leg*front*g((z-39)/5.7),1.38,.33)
    line(z-31.8+.57*(a-6.6)-.42*(a-6.6)**2,leg*front*g((a-6.5)/1.3),.39,.095)
    line(y+1.52+.15*(z-42),leg*fade((a-8)/2)*g((z-42)/7.3),.35,.18)
    line(q+1.2+.1*(z-39),leg*back*g((z-40)/6.6),.36,.14)
    mound(q-1.55,leg*back*g((z-40)/6.6),1.1,.27)
    for side in (-1,1):
        line(a-8.1-side*(1.47+.14*(z-29)),leg*back*g((z-29)/3.7),.3,.15)
    line(z-16.1-.82*(a-7)-.74*(a-7)**2,leg*back*g((a-6.9)/1.41),.43,.14)
    line(z-17.6+.78*(a-10)-.71*(a-10)**2,leg*back*g((a-10)/1.27),.41,.12)
    mound(a-9.7,leg*back*g((z-22)/4.46),1.35,.28)
    line(a-9.42+.063*(z-16),leg*front*g((z-16)/6.4),.26,.14)

# A repeatable random profile, sampled continuously along curved paths.
# Vary strand widths, brightness and length without striping the whole surface.
rng = np.random.default_rng(713)
PROFILE = rng.normal(size=8192).astype(np.float32)

def noise(t):
    i = np.floor(t).astype(np.int32)
    return PROFILE[i%8192]+fade(t-i)*(PROFILE[(i+1)%8192]-PROFILE[i%8192])

def fibers(points,include_back=True):
    x,y,z = points.T
    a = abs(x)
    front = fade((-y-.25)/3)
    back = fade((y+.6)/2.3)
    trunk = fade((11.9-a)/2.4)
    arm = fade((a-9.7)/2.7)
    leg = fade((12.5-a)/1.7)
    result = np.zeros_like(a)
    def bundle(flow,mask,along=z):
        hit = mask>.025
        p = flow[hit]
        h = along[hit]
        p = 6.65*p+.24*noise(.58*h+.39*p)+.12*noise(2.3*p+.35*h)
        grain = (.76*noise(p)+.47*noise(1.62*p+.09*h+202)
                 +.31*noise(.45*p+.13*h+891))
        result[hit] += mask[hit]*grain*(.82+.26*noise(p*.53+h*.21))
    # Pectorals converge toward the humerus. Stop short of the sternum.
    shelf = 72.85+.058*(a-4.1)**2
    pec = trunk*front*fade((z-shelf)/1.3)*fade((82.45+.1*a-z)/1.85)
    bundle((z-78)*(1+.066*a)-.37*a+.044*(a-4.8)**2,pec*fade(a/.7),a)
    neck = fade((89-z)/2)*fade((z-80)/2)*fade((4.3-a)/1.5)
    bundle(a-.24*(z-82),neck*(front+back))
    waist = trunk*front*fade((73-z)/1.6)*fade((z-54)/5.4)
    edge = 3.5+.06*(z-66)-.014*(z-66)**2
    bundle(a-.018*(z-66)**2,waist*fade((edge-a)/.8)*.65)
    bundle(a-.39*(z-64)+.026*(z-65)**2,waist*fade((a-edge)/1.2))
    if include_back:
        trap = fade((z-70.7-1.15*a)/2.2)
        bundle(z-.54*a+.028*(a-4)**2,trunk*back*trap*g((z-79)/6),a)
        bundle(a-.65*(z-69)+.016*(z-69)**2,trunk*back*(1-trap)*g((z-69)/8)*fade((a-1)/2))
        bundle(a-.14*(z-64),back*g((z-65)/6)*fade((3.7-a)/1.8))
    bundle(z-.85*a+.075*(a-4)**2,leg*back*g((z-53)/4.4),a)
    # Wrap the legs and arms, hiding the angular seam on the medial side.
    def wrap(u,v,r,mask,warp):
        angle = np.arctan2(v,u)
        bundle(r*angle+warp*np.sin(angle),mask*fade((3.14-abs(angle))/.46))
    wrap(a-13.3+.32*(z-77),y+.56,3.6,arm*g((z-79)/4.3),.07*(z-79)**2)
    wrap(a-14.8+.29*(z-71),y+.7,3,arm*g((z-71)/4.6),.025*(z-71)**2)
    wrap(a-16.5,y+1.65,2.3,arm*g((z-60)/6.8),.14*(z-60))
    wrap(a-6.45+.13*(z-42),y+2.25,4.75,leg*g((z-41)/7.8),.018*(z-42)**2)
    wrap(a-8.2+.05*(z-20),y-.08,3.38,leg*g((z-19)/7.1),.013*(z-20)**2)
    return STRENGTH*np.clip(result,-2.1,2.1)

