"""Create Atlas V2 from the saved V1 study. Run in Blender with -b -P.
Append -- --v3 for the refined version or -- --v4 for the back study.
"""
from pathlib import Path
import sys
import bmesh
import bpy
import numpy as np
from mathutils import Matrix
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / "design/anatomy"
V4 = "--v4" in sys.argv
V3 = "--v3" in sys.argv or V4
VERSION = "v4" if V4 else ("v3" if V3 else "v2")
OUT = BASE / VERSION
DRAFT = "--draft" in sys.argv
if DRAFT:
    OUT = ROOT / ".tools/anatomy" / VERSION
OUT.mkdir(exist_ok=True, parents=True)
RESOLUTION = 2048
FIBERS = .104
CONTOUR = .34
RELIEF = 1.0
TRIANGLES = 32000
GREY = (.345, .393, .399)
UNIT = .0188
if V3:
    sys.path.insert(0, str(Path(__file__).parent))
    from atlas_flow import refine, fibers, silhouette
    GREY = (.36, .404, .404)
    CONTOUR = .28
    if V4:
        from atlas_back import posterior

def ramp(x):
    t = np.clip(x, 0, 1)
    return t*t*(3-2*t)

def bell(x):
    return np.exp(-x*x)

def anatomy(points, texture=False):
    # Coordinates in hundredths of height. Each envelope fades before
    # reaching adjacent structures so these fields remain continuous.
    x,y,z = points.T
    a = abs(x)
    front = ramp((-y-.65)/3)
    back = ramp((y+.35)/2.3)
    trunk = ramp((11.9-a)/2.2)
    chest = front*trunk
    spine = back*trunk
    if V4:
        # The new posterior surface replaces both earlier scapular patterns.
        spine = np.zeros_like(spine)
    leg = ramp((12.8-a)/1.7)
    arm = ramp((a-9.6)/2.6)
    result = np.zeros_like(x)

    def line(dist, mask, width=.42, depth=.20):
        if texture:
            # Soft ambient shading inside the fold with a narrower central seam.
            result[:] -= CONTOUR * mask * (depth/.2) * (
                .57*bell(dist/width)+.43*bell(dist/(width*.32)))
        else:
            result[:] -= depth*mask*bell(dist/(width*1.35))

    def mound(dist, mask, width, height):
        result[:] += (.36 if texture else 1)*height*mask*bell(dist/width)

    # Curved underside of the pecs, sternum and armpit fold.
    shelf = 72.85 + .058*(a-4.1)**2
    line(z-shelf, chest*ramp((10-a)/2)*ramp(a/.9), .40,.23)
    line(a, chest*bell((z-74)/7.3), .32,.17)
    line(a-9.4+.32*(z-78), front*bell((z-78.9)/3.45), .45,.22)
    mound(z-76-.16*a, chest*bell((a-5)/4.5), 2.68,.24)
    line(z-80.6-.14*a, chest*bell((a-5)/4.3),.33,.12)
    # Neck tendons and clavicle.
    neck = ramp((89-z)/1.7)*ramp((z-80)/2)
    for side in (front,back):
        line(a-1.03-.28*(z-82), neck*side,.29,.15)
        mound(a-1.53-.28*(z-82),neck*side,.45,.22)
    # Abdominal bands, serratus and pelvic taper.
    waist = chest*ramp((73.4-z)/1.2)*ramp((z-54)/6)
    edge = 3.52+.054*(z-66)-.015*(z-66)**2
    line(a-edge,waist,.33,.21)
    line(a,waist,.23,.135)
    for h in (62.55,65.98,69.23):
        line(z-h-.14*a, waist*ramp((edge+.2-a)/.9),.31,.16)
    for h in (67,68.7,70.4):
        line(z-h-.69*(a-5),waist*bell((a-6.3)/1.5),.26,.155)
    line(a-2.15-.54*(z-55),chest*bell((z-60)/4),.45,.18)
    # Rear trapezius diamond, scapular planes, lats and lumbar taper.
    line(a,spine*bell((z-74)/10),.4,.13)
    line(z-70.7-1.12*a,spine*bell((a-4.6)/3.6),.45,.23)
    line(z-82.6+.19*a,spine*bell((a-7)/3.6),.35,.16)
    line(z-77.9+.49*(a-8),spine*bell((a-8.4)/2.75),.38,.21)
    line(z-74.9+.34*(a-8),spine*bell((a-7.7)/2.8),.37,.18)
    line(a-2.5-.53*(z-63),spine*bell((z-67)/5),.48,.2)
    mound(a-5.6-.43*(z-69),spine*bell((z-69)/5),2.35,.35)
    line(a-1.3-.24*(z-59),spine*bell((z-62)/4.8),.32,.12)
    line(z-58.1-.53*a,spine*bell((a-3.8)/3.2),.45,.18)

    # Shoulder caps, long heads of biceps/triceps, forearm extensors.
    axis = 14.8-.29*(z-71)
    u = a-axis
    upper = arm*bell((z-71.6)/4.7)
    cap = arm*bell((z-78.7)/4)
    line(z-74.5+.47*u-.22*u*u,arm*bell(u/2.85),.52,.14)
    mound(a-13.1,cap,2.9,.37)
    for side in (-1,1):
        line(u-side*1.76,upper*(.6+.4*front),.4,.17)
    line(u-.32*(z-70),upper*back,.34,.16)
    fore = arm*bell((z-60)/5.75)
    line(a-16.28-.19*(z-60),fore,.32,.16)
    line(a-15.9+.12*(z-58),fore*front,.32,.135)
    mound(a-17.4,fore,1.45,.19)
    # Glute shelf, hamstrings, patella and the crossing medial quad.
    t = a-6.45+.13*(z-42)
    thigh = leg*bell((z-41)/7)
    line(z-48.7-.12*a-.048*(a-4)**2,leg*back*bell((a-4.9)/4),.44,.24)
    line(z-57.5-.44*a,leg*back*bell((a-4)/3.6),.43,.18)
    line(t-.055*(z-41),thigh*back,.47,.22)
    line(t-2.08+.045*(z-41),thigh*front,.48,.21)
    line(t+1.37-.14*(z-39),thigh*front,.4,.20)
    if not V3:
        line(a-4.55-.37*(z-42),leg*front*bell((z-43.7)/5.35),.38,.19)
    mound(t-.12,thigh*front,1.54,.28)
    mound(t+1.82,front*bell((z-35)/3.2),1.15,.32)
    knee = leg*bell((z-29.4)/2.75)
    line(abs(a-7.9)-1.26-.12*(z-29),front*knee,.35,.15)
    line(z-27.8+.28*(a-7.9)**2,back*knee,.39,.12)
    shin = leg*bell((z-19)/6.8)
    line(a-8.2+.12*(z-20),shin*front,.38,.16)
    line(a-8.35-.11*(z-21),shin*back,.46,.21)
    if not V3:
        line(z-14.7-.58*(a-8.6)**2,back*shin*bell((a-8.6)/2.4),.56,.13)
    mound(a-6.65,back*shin,1.24,.21)
    if V3:
        refine(a,y,z,front,back,chest,spine,arm,leg,line,mound)
        if V4:
            result += posterior(points,texture)
        if texture:
            return np.clip(1+result+fibers(points,include_back=not V4),.30,1.46)
    if not texture:
        return result

    def strands(phase, mask):
        # Several scales of irregularly spaced bundles follow each muscle.
        p = phase*21+.74*np.sin(phase*6.3+.36*y)+.48*np.sin(.84*z+.49*a)+.29*np.sin(4.72*a+1.5*z)
        ripple = np.sin(p)+.57*np.sin(p*1.72+.38*y)+.35*np.sin(p*2.37)
        result[:] += FIBERS*mask*(ripple+.54*np.sin(p*.43+.26*z)+.36*np.cos(7.83*phase-.44*y))

    strands((z-78)*(1+.065*a)-.34*a+.026*(a-4)**2, chest*ramp((z-shelf)/1.1)*ramp((83.35-z)/2.7))
    strands(a-.024*(z-65)-.01*(z-65)**2,waist*ramp((edge-a)/.52))
    strands(a-.47*(z-64),waist*ramp((a-edge)/1.3))
    strands(a-.24*(z-82),neck*(front+back)*ramp((4-a)/1.2))
    traps = ramp((z-70.7-1.12*a)/1.8)
    strands(z-.52*a-.028*(a-5)**2,spine*traps*bell((z-79)/5.6))
    strands(a-.69*(z-70)+.016*(z-70)**2,spine*(1-traps)*bell((z-70)/9)*ramp((a-1)/2))
    strands(a-.115*(z-64),spine*bell((z-66)/6.7)*ramp((3.6-a)/1.9))
    # Blend to depth-based coordinates around the sides of limbs to
    # prevent closed rings where the front projection becomes tangent.
    outer_arm = ramp((u-1.05)/1.48)*ramp((z-65)/3)+ramp((a-16.7)/1.23)*ramp((68-z)/3)
    outer_arm = np.minimum(1,outer_arm)
    outer_arm = np.maximum(outer_arm,ramp((a-13.86)/1.98)*ramp((z-75)/3))
    # A periodic angular phase carries strands continuously around both legs.
    thigh_angle = np.arctan2(t,(y+2.27)*.87)
    shin_angle = np.arctan2(a-8.26+.042*(z-20),y-.08)
    strands(y+.095*(z-75)+.026*(z-76)**2,outer_arm*(cap+upper*.8+fore*.8))

    strands((a-13.8)*(1-.065*(z-78))+.16*y,cap*(1-outer_arm))
    strands(u+.09*y+.015*(z-71)**2,upper*ramp((76-z)/2.7)*(1-outer_arm))
    strands(a-.11*(z-59)+.22*y,fore*(1-outer_arm))
    strands(z-.61*a+.075*(a-4)**2,back*leg*bell((z-54)/4.15))
    for angle,mask,center,bundles in [(thigh_angle,thigh,41,82),(shin_angle,shin,20,55)]:
        phase = bundles*angle+.054*(z-center)**2*np.cos(2*angle)+.65*np.sin(17*angle+.5*z)
        result += FIBERS*mask*(np.sin(phase)+.61*np.sin(1.0*phase+13*angle+.41*z)
                              +.52*np.sin(29*angle+.24*z)+.42*np.cos(51*angle-.19*z))
    return np.clip(1+result,.25,1.48)

def modify(kind, **options):
    mod = body.modifiers.new(kind,kind)
    for name,value in options.items():
        setattr(mod,name,value)
    bpy.ops.object.modifier_apply(modifier=mod.name)

def geometry():
    modify('SUBSURF',levels=1)
    if V3:
        modify('SMOOTH',factor=.32,iterations=2)
    coords = np.array([v.co[:] for v in mesh.vertices],dtype=np.float32)
    normals = np.array([v.normal[:] for v in mesh.vertices],dtype=np.float32)
    coords += normals*(anatomy(coords/UNIT)*UNIT*RELIEF)[:,None]
    if V3:
        coords[:] = silhouette(coords/UNIT)*UNIT
    mesh.vertices.foreach_set('co',coords.ravel())
    mesh.update()
    modify('SMOOTH',factor=.24,iterations=1)
    mesh.calc_loop_triangles()
    modify('DECIMATE',ratio=TRIANGLES/len(mesh.loop_triangles),use_collapse_triangulate=True)
    if V3:
        modify('SMOOTH',factor=.21,iterations=1)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.faces.ensure_lookup_table()
    for iteration in range(24):
        tree = BVHTree.FromBMesh(bm)
        overlaps = [(bm.faces[i],bm.faces[j]) for i,j in tree.overlap(tree) if i<j]
        patch = {v for a,b in overlaps if set(a.verts).isdisjoint(b.verts)
                 for face in (a,b) for v in face.verts}
        if not patch:
            break
        for _ in range(2+iteration//5):
            patch.update({e.other_vert(v) for v in patch for e in v.link_edges})
        for _ in range(3):
            bmesh.ops.smooth_vert(bm,verts=list(patch),factor=.62,use_axis_x=True,use_axis_y=True,use_axis_z=True)
        bm.normal_update()
    else:
        raise ValueError("Overlapping faces")
    assert all(e.is_manifold for e in bm.edges)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()

def bake():
    # Evaluate the same fields at texel centers in object space, even at UV seams.
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.17,island_margin=.0035,area_weight=.35)
    bpy.ops.object.mode_set(mode='OBJECT')
    mesh.calc_loop_triangles()
    uv = np.array([v.uv[:] for v in mesh.uv_layers.active.data])*RESOLUTION-.5
    pos = np.array([v.co[:] for v in mesh.vertices])/UNIT
    loops = np.array([t.loops[:] for t in mesh.loop_triangles])
    verts = np.array([t.vertices[:] for t in mesh.loop_triangles])
    atlas = np.zeros((RESOLUTION,RESOLUTION,3),np.float32)
    valid = np.zeros(atlas.shape[:2],bool)
    for i in range(0,len(loops),256):
        sl = slice(i,i+256)
        tri = uv[loops[sl]]
        start = np.floor(tri.min(axis=1)).astype(int)
        width,height = (np.ceil(tri.max(axis=1)).astype(int)-start+1).T
        count = width*height
        idx = np.repeat(np.arange(len(count)),count)
        offset = np.arange(count.sum())-(count.cumsum()-count)[idx]
        X = offset%width[idx]+start[idx,0]
        Y = offset//width[idx]+start[idx,1]
        ax,ay = tri[:,0].T
        bx,by = (tri[:,1]-tri[:,0]).T
        cx,cy = (tri[:,2]-tri[:,0]).T
        dx,dy = X-ax[idx],Y-ay[idx]
        det = (bx*cy-by*cx)[idx]
        with np.errstate(divide='ignore',invalid='ignore'):
            u = (dx*cy[idx]-dy*cx[idx])/det
            v = (dy*bx[idx]-dx*by[idx])/det
        ok = (u>=0)&(v>=0)&(u+v<=1)&(X>=0)&(Y>=0)&(X<RESOLUTION)&(Y<RESOLUTION)
        weights = np.stack([1-u[ok]-v[ok],u[ok],v[ok]],axis=1)
        atlas[Y[ok],X[ok]] = np.einsum('ij,ijk->ik',weights,pos[verts[sl][idx[ok]]])
        valid[Y[ok],X[ok]] = True
    pixels = np.ones(valid.shape,np.float32)
    p = atlas[valid]
    pixels[valid] = np.concatenate([anatomy(batch,True) for batch in np.array_split(p,24)])
    for _ in range(8):
        old = valid.copy()
        for axis,shift in [(0,1),(0,-1),(1,1),(1,-1)]:
            expand = np.roll(old,shift,axis)&~valid
            pixels[expand] = np.roll(pixels,shift,axis)[expand]
            valid |= expand
    rgba = np.ones((*valid.shape,4),np.float32)
    rgba[:,:,:3] = pixels[:,:,None]*GREY
    im = bpy.data.images.new('Fascicles',RESOLUTION,RESOLUTION,float_buffer=True)
    im.pixels.foreach_set(rgba.ravel())
    im.update()
    path = OUT/'fiber.jpg'
    im.filepath_raw = str(path)
    im.file_format = 'JPEG'
    im.save(quality=93)
    bpy.data.images.remove(im)
    image = bpy.data.images.load(str(path),check_existing=False)
    image.pack()
    mat = body.active_material
    nodes = mat.node_tree.nodes
    tex = nodes.new('ShaderNodeTexImage')
    tex.image = image
    tex.location = (-620,220)
    mat.node_tree.links.new(tex.outputs[0],nodes.get('Principled BSDF').inputs['Base Color'])

bpy.ops.wm.open_mainfile(filepath=str(BASE/'atlas.blend'))
scene = bpy.context.scene
body = bpy.data.objects['Atlas | study 01']
body.name = 'Atlas | study 0'+VERSION[-1]
mesh = body.data
bpy.ops.object.select_all(action='DESELECT')
body.select_set(True)
bpy.context.view_layer.objects.active = body
geometry()
print('Surface ready',len(mesh.polygons),flush=True)
bake()
print('Texture packed',flush=True)
scene.cycles.samples = 4 if DRAFT else 12
scene.render.resolution_percentage = 65 if DRAFT else 100
scene.render.image_settings.file_format = 'PNG'
scene.render.filepath = '//front.png'
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.export_scene.gltf(filepath=str(OUT/'atlas.glb'),use_selection=True,export_format='GLB',
                          export_animations=False,export_image_format='AUTO')
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'atlas.blend'),compress=True)
studio = [(o,o.matrix_world.copy()) for o in scene.objects if o.type in ('CAMERA','LIGHT')]
views = [('front',0),('back',180),('side',90),('three-quarter',36)]
if V4:
    views = [('back',180),('rear-quarter',142),views[0],*views[2:]]
for name,degrees in views:
    for obj,base in studio:
        obj.matrix_world = Matrix.Rotation(np.radians(degrees),4,'Z') @ base
    scene.render.filepath = str(OUT/(name+'.png'))
    bpy.ops.render.render(write_still=True)

