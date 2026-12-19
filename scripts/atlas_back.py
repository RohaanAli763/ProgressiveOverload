"""Atlas V4 posterior relief. All distances are in percent of standing height."""
import numpy as np
from atlas_flow import fade, g, noise

DEPTH = 1.0
SHADE = .36
GRAIN = .118

def landmarks(a,z):
    """Signed offsets for the folds shared by the sculpt and the fiber flow."""
    # Trapezius flares from a narrow lower tip into the scapular spine.
    trap = a-(.24+.31*(z-68)+.018*(z-68)**2)
    scapula = z-(82.45-.30*a+.028*(a-6)**2)
    deltoid = a-(9.55+.69*(81-z)+.046*(81-z)**2)
    # Latissimus sweeps underneath the scapula and into the posterior axilla.
    axilla = z-(72.9+.54*(a-5)+.068*(a-6)**2)
    lumbar = a-(1.92+.20*(z-61)-.0075*(z-61)**2)
    iliac = z-(57.35+.88*a-.058*a*a)
    return trap,scapula,deltoid,axilla,lumbar,iliac

def posterior(points,texture):
    x,y,z = points.T
    active = (z>56)&(z<89)&(y>-.25)&(abs(x)<16.7)
    output = np.zeros_like(z)
    a,y,z = abs(x[active]),y[active],z[active]
    trap,scap,deltoid,axilla,lumbar,iliac = landmarks(a,z)
    value = np.zeros_like(z)
    def plane(d,width,mask,height):
        value[:] += height*mask*g(d/width)*(.29 if texture else DEPTH)
    def fold(d,width,mask,strength=1):
        if texture:
            value[:] -= SHADE*strength*mask*(.52*g(d/width)+.48*g(d/(width*.33)))
        else:
            value[:] -= .235*DEPTH*strength*mask*g(d/(width*1.48))
    def window(v,lo,hi,blend):
        return fade((v-lo)/blend)*fade((hi-v)/blend)

    torso = fade((12-a)/2.1)
    mid = torso*fade(a/.8)
    # Fill the V1 trench with a soft central tendon and two low erector columns.
    if not texture:
        value += .50*g(a/1.20)*g((z-68)/6.2)+.27*g(a/1.3)*g((z-64)/2.8)
    fold(a,.34,g((z-76)/8.5),.49)
    plane(a-1.44-.112*(z-64),.89,g((z-64)/4.5),.35)
    fold(a-.67-.076*(z-61),.25,g((z-62)/3.2),.36)
    fold(iliac,.46,window(a,.9,8.3,2),.74)
    # The lower tip, middle fan and upper slope of each trap.
    kite = fade(-trap/.93)*fade((1.5-scap)/2.6)
    fold(trap,.48,window(z,68,81.9,2.8),.97)
    plane(trap+1.28,1.75,kite*window(z,68,83,3),.32)
    plane(a-2.22-.10*(z-77),2.14,kite*g((z-77)/5),.29)
    fold(scap,.40,window(a,3.1,11.5,2.1),.9)
    plane(scap-.96,1.28,window(a,1.6,11.5,3.1),.38)
    plane(a-1.8+.37*(z-85),.87,window(z,81,88,2.8),.23)
    # Rear shoulder cap and the small, distinct planes below the shoulder blade.
    shoulder = window(z,74.3,84.5,2.9)*window(a,7.3,16.6,2)
    fold(deltoid,.47,shoulder,1.08)
    plane(deltoid-1.88,2.03,shoulder,.48)
    blade = fade(trap/.8)*fade(-scap/.7)*fade(-deltoid/1.2)*fade(axilla/.9)*torso
    plane(z-78.2-.33*(a-7),1.68,blade,.30)
    cuff = z-76.15-.58*(a-7)-.04*(a-7)**2
    fold(cuff,.38,blade*window(a,4.3,11,1.8),.61)
    plane(cuff+.87,1.02,blade,.20)
    # A broad continuous fan, clear upper border and an inward taper at the waist.
    lat = fade((lumbar+.72)/2.25)*fade((.52-axilla)/2.25)*fade((z-59)/4)*torso
    fold(axilla,.50,window(a,3.0,11.1,2.3)*fade((trap+.52)/1.7),1.04)
    fold(lumbar,.43,window(z,59.6,73,3.35),.77)
    plane(lumbar-2.22,3.08,lat,.50)
    plane(axilla+2.04,2.4,lat,.26)
    plane(a-6.25-.19*(z-68),1.94,lat,.23)
    fold(a-6.72-.51*(z-68),.39,lat*g((z-68)/4.8),.38)
    if texture:
        def grain(phase,mask,along=z):
            t = phase*6.1+.28*noise(phase*.91+along*.35)
            value[:] += GRAIN*mask*(.69*noise(t)+.41*noise(1.71*t+.21*along)
                                    +.31*noise(t*.43-.17*along))
        grain(z+.38*a-.028*(a-5)**2,mid*fade(scap/1.4)*g((z-83)/3),a)
        grain(z-.82*a+.06*(a-4)**2,mid*kite*window(z,68,82,2.3)*1.25,a)
        grain(z-.46*a-.03*(a-6)**2,blade,a)
        grain(a-.58*(z-68)+.016*(z-68)**2,lat*1.24)
        grain(a-.115*(z-63),mid*fade((.55-lumbar)/1.2)*g((z-64)/5))
        grain(a+.43*(z-79),shoulder*fade(deltoid/1.8)*.5)
    output[active] = value*fade((y+.25)/2.35)*window(z,56,89,2.6)*fade((16.7-a)/2)
    return output

