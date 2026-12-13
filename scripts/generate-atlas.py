"""Generate the GymYaki study and four orthographic Cycles previews.

Run from the project root with the portable install:
.tools/anatomy/blender-4.5.9-windows-x64/blender.exe -b --factory-startup --python-exit-code 1 -P scripts/generate-atlas.py
Append -- --draft for lower resolution previews only, in .tools/anatomy.
Uses MPFB 2.0.18 installed in portable/extensions/user_default/mpfb.
API examples: https://github.com/makehumancommunity/mpfb2/tree/master/script_samples
"""
import bpy, math, sys, addon_utils, bmesh
from pathlib import Path
from mathutils import Vector, Matrix
from math import exp, sin, cos, radians, pi

OUT = Path(__file__).resolve().parents[1]/'design'/'anatomy'
OUT.mkdir(parents=True, exist_ok=True)
DRAFT = '--draft' in sys.argv
HEIGHT = 1.88
ARM_ANGLE = 19
FOREARM_ANGLE = 1
COLOR = (.38,.415,.43,1.)
ROUGHNESS = .76
DETAIL = 1.
TRIANGLES = 28500

MACRO = dict(gender=1., age=.45, height=.64, weight=.44, muscle=.96, proportions=.86)
TARGETS = {'stomach/stomach-tone':.8, 'torso/torso-vshape':.32, 'torso/torso-muscle-pectoral':.55, 'torso/torso-muscle-dorsi':.55}
for side in ('l','r'):
    for part, amount in [('arms/upperarm-shoulder',.58),('arms/upperarm',.48),
                         ('arms/lowerarm',.35),('legs/upperleg',.42),('legs/lowerleg',.32)]:
        folder, limb = part.split('/')
        TARGETS[f'{folder}/{side}-{limb}-muscle'] = amount

def generate():
    addon = addon_utils.enable("bl_ext.user_default.mpfb", default_set=True)
    assert addon, "Install MPFB in the portable user_default extensions folder"
    def service(name):
        return getattr(sys.modules[addon.__name__+'.services.'+name.lower()],name)
    targets = service("TargetService")
    info = targets.get_default_macro_info_dict()
    info.update(MACRO)
    human = service("HumanService").create_human(macro_detail_dict=info)
    root = Path(service("LocationService").get_mpfb_data("targets"))
    for target, value in TARGETS.items():
        targets.load_target(human,str(root/(target+'-incr.target.gz')),weight=value)
    bpy.context.view_layer.update()
    return human, service('HumanService').add_builtin_rig(human,'game_engine')

bpy.ops.wm.read_factory_settings(use_empty=True)
human, rig = generate()
def aim(name, direction):
    bone = rig.pose.bones[name]
    m = bone.matrix.copy()
    rot = (bone.tail-bone.head).rotation_difference(Vector(direction))
    result = (rot.to_matrix() @ m.to_3x3()).to_4x4()
    result.translation=m.translation
    bone.matrix=result
    bpy.context.view_layer.update()

for side, sign in [('l',1),('r',-1)]:
    for part, angle, depth in [('upperarm',ARM_ANGLE,.04),('lowerarm',FOREARM_ANGLE,-.15)]:
        aim(part+'_'+side, (sign*sin(radians(angle)),depth,-cos(radians(angle))))
    hand=rig.pose.bones['hand_'+side]
    wrist=hand.matrix.copy()
    hand.matrix=Matrix.Translation(wrist.translation) @ Matrix.Rotation(radians(-8*sign),4,hand.tail-hand.head) @ Matrix.Translation(-wrist.translation) @ wrist
    bpy.context.view_layer.update()
    thumb=rig.pose.bones['thumb_01_'+side]
    direction=thumb.tail-thumb.head
    aim(thumb.name, direction.normalized()+Vector((.21*sign,-.16,-.38)))
    # Curl the fingers gently toward the palm.
    for finger in ('index','middle','ring','pinky'):
        for joint,angle in [('02',13),('03',8)]:
            phalanx=rig.pose.bones[finger+'_'+joint+'_'+side]
            aim(phalanx.name,Matrix.Rotation(radians(angle*sign),3,'Y') @ (phalanx.tail-phalanx.head))
for mod in human.modifiers:
    if mod.type == 'ARMATURE':
        mod.use_deform_preserve_volume = True
bpy.context.view_layer.update()
mesh=bpy.data.meshes.new_from_object(human.evaluated_get(bpy.context.evaluated_depsgraph_get()))
mesh.transform(human.matrix_world)
mesh.name="Atlas surface"
human.name="MPFB | editable starting proportions"
rig.name="MPFB | pose"
human.hide_render = rig.hide_render = True
human.hide_set(True)
rig.hide_set(True)
body=bpy.data.objects.new('Atlas | study 01',mesh)
bpy.context.collection.objects.link(body)
bpy.ops.object.select_all(action='DESELECT')
body.select_set(True)
bpy.context.view_layer.objects.active=body

def mannequin():
    # Work in units of 1 percent of body height. Replace the face and cranium
    # with a continuous loft from the neck, including the underside of the jaw.
    bm=bmesh.new()
    bm.from_mesh(mesh)
    low=min(v.co.z for v in bm.verts)
    unit=(max(v.co.z for v in bm.verts)-low)/100
    for v in bm.verts:
        v.co=(v.co-Vector((0,0,low)))/unit
    cut=bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),
        plane_co=(0,0,85.6),plane_no=(0,0,1),clear_outer=True,dist=.0001)
    edges=[e for e in cut['geom_cut'] if isinstance(e,bmesh.types.BMEdge) and e.is_boundary]
    # Preserve cyclic order around the neck even on uneven original quads.
    ring=[min((v for e in edges for v in e.verts),key=lambda v:v.co.y)]
    while True:
        adj=[e.other_vert(ring[-1]) for e in ring[-1].link_edges if e in edges and e.other_vert(ring[-1]) not in ring]
        if not adj: break
        ring.append(adj[0])
    print('neck',len(ring),len(edges))
    assert len(ring)==len(edges) and len(ring)>8
    if ring[1].co.x < ring[-1].co.x: ring.reverse(); ring.insert(0,ring.pop())
    n=len(ring)
    phase=math.atan2(ring[0].co.x,-ring[0].co.y-1.5)
    for z,w,cy,d,tilt in [(86.6,3.35,-1.6,3.72,0),(87.7,3.3,-1.85,3.85,.35),
        (88.65,3.14,-2.7,4.65,1.18),(89.1,3.28,-3.1,5.03,1.34),
        (90.55,3.77,-2.99,5.46,1.05),(92.8,4.34,-2.64,5.77,.4),
        (95.5,4.34,-2.5,5.55,0),(97.55,3.88,-2.46,4.97,0),
        (99.1,2.78,-2.45,3.56,0),(99.9,1.36,-2.45,1.79,0),(100,.45,-2.45,.57,0)]:
        layer=[]
        for i in range(n):
            a=2*pi*i/n+phase
            layer.append(bm.verts.new((w*sin(a)*(1-.12*tilt*cos(a)),cy-d*cos(a),z-tilt*cos(a))))
        for i in range(n):
            bm.faces.new((ring[i-1],ring[i],layer[i],layer[i-1]))
        ring=layer
    bm.faces.new(ring)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    print('boundary',sum(not e.is_manifold for e in bm.edges))
    bm.to_mesh(mesh)
    bm.free()

def apply(kind,**options):
    m=body.modifiers.new(kind,kind)
    for k,v in options.items(): setattr(m,k,v)
    bpy.ops.object.modifier_apply(modifier=m.name)

mannequin()
apply('SUBSURF',levels=2)

def g(t):
    return exp(-t*t)

def smooth(x):
    u=max(0,min(1,x))
    return u*u*(3-2*u)

def sculpt():
    # Freeze surface directions before modifying any neighbours.
    normals=[v.normal.copy() for v in mesh.vertices]
    for v,n in zip(mesh.vertices,normals):
        x,y,z=v.co
        s=1 if x>=0 else -1
        a=abs(x)
        f=smooth((-n.y+.08)/.95)
        b=smooth((n.y+.08)/.95)
        lateral=smooth((s*n.x+.1)/1.1)
        d=0
        if 50<z<89 and a<12:
            # Rectus, obliques and the central furrow.
            abs_shape=sum(g((z-h-.10*a)/1.39) for h in (61,64.35,67.65,70.85))
            d+=f*(.68*abs_shape*g((a-1.76)/1.63)
                -.21*g(a/.48)*g((z-71)/10)
                +.47*g((a-5.2-.22*(z-66))/1.42)*g((z-66)/6)
                +.32*g((a-2)/1.65)*g((z-57)/3.5))
            # Pectoral shelf, clavicles and sternum.
            d+=f*(0.83*exp(-((a-4.7)/4.62)**4-((z-76.35-.07*a)/3.62)**4)
                -.23*g((z-72.75-.07*a)/.58)*g((a-4.4)/4)
                +.31*g((z-80.6-.14*a)/.51)*g((a-5)/4.2)
                +.32*g((a-1.5-.36*(z-84))/.68)*g((z-84)/2.65))
            # Traps, posterior shoulder blades, lats and spinal erectors.
            d+=b*(.77*g((a-2.05)/1.42)*g((z-67)/8.3)
                +.85*g((a-5.8-.38*(z-72))/2.32)*g((z-72)/6.2)
                +.92*g((a-2.6-.32*(z-79))/2.18)*g((z-79)/5.2)
                +.61*g((a-8.1)/2.5)*g((z-78.65+.42*(a-8))/1.65)
                -.23*g(a/.67)*g((z-73)/10))
            d*=smooth((12-a)/2)
        if z>48 and a>8:
            # Deltoid cap and paired upper-arm and forearm contours.
            u=a-11.7-(80-z)*.32
            arm=smooth((a-9)/2.4)
            d+=arm*(.83*g((z-79)/3.65)*(.42+.58*lateral)
                +(.86*f+.66*b)*g((z-71)/4.7)*g(u/2.23)
                +.48*lateral*g((z-72.4)/4.25)
                +.54*(f+.55*lateral)*g((z-60)/4.2)*g((a-16.55)/1.8))
        if z<62 and a<13:
            u=a-6.15+.089*(z-44)
            d+=f*(.81*g((u-.3)/1.76)*g((z-42)/7)
                +.73*g((u-3+.065*(z-40))/1.31)*g((z-40)/6.4)
                +.76*g((u+2.16)/1.31)*g((z-35.7)/3.72)
                +.33*g((a-8.3)/1.42)*g((z-29)/1.78))
            d+=b*(.64*g((u-1.7)/1.65)*g((z-41)/6.9)
                +.6*g((u+1.65)/1.58)*g((z-41)/6)
                +.53*g((a-4.6)/3.56)*g((z-53.2)/4.2)
                -.31*g((z-48.4-.18*a)/.78)*g((a-4)/3.68)
                +.75*g((a-8)/1.6)*g((z-21.8)/4.2)
                +.56*g((a-10.96)/1.4)*g((z-22.5)/3.6))
            d+=.4*f*g((a-10.6+.13*(z-17))/1.05)*g((z-17)/7)
        # Define the planes of the major muscle bellies. Use smooth grooves
        # that taper out before reaching a joint.
        if 10<z<57 and a<12:
            u=a-6.15+.089*(z-44)
            d+=f*(-.4*g((u-1.94+.12*(z-41))/.62)*g((z-41)/6.6)
                -.32*g((u+1.5-.12*(z-36))/.7)*g((z-36)/5)
                +.42*g((u-.2)/1.45)*g((z-41)/6)
                -.15*g((z-30.8+.14*u)/.67)*g((u-.42)/2.2)
                +.19*g((a-8.16)/1.6)*g((z-28.95)/1.5)
                +.28*g((a-9.55+.13*(z-19))/.76)*g((z-19)/7))
            d+=b*(-.4*g((u+.16*(z-40))/.63)*g((z-40)/6.5)
                -.31*g((a-9.22+.08*(z-21))/.64)*g((z-21)/4.8)
                -.24*g((z-28)/.81)*g((a-8.3)/2.86))
        if 54<z<88:
            u=a-11.7-(80-z)*.32
            d+=smooth((a-9)/2)*(f+b)*(.56*g(u/1.82)*g((z-71)/4.4)
                -.21*g((z-75.1+.48*u)/.88)*g(u/2.68)
                +.42*g((a-16.84)/1.12)*g((z-60.5)/3.55))
            d+=b*(.42*g((a-4.7-.69*(z-76))/1.54)*g((z-76)/4.5)
                -.24*g((z-75+.49*(a-7))/1.03)*g((a-7)/3.63)
                +.42*g((a-2.04)/1.16)*g((z-66.6)/5.92))
            d+=f*(.35*g((a-3.85-.13*(z-65))/1.12)*g((z-65)/5)
                -.23*g((a-3.54)/.6)*g((z-66.4)/5.35)
                -.27*g((a-9.82-.43*(z-78))/.62)*g((z-78)/3.2))
        v.co+=n*(d*DETAIL)
        v.co.x-=s*(2.8*smooth((48-z)/42)-.72*g((z-29)/7))*smooth((14-a)/2)
        v.co*=HEIGHT/100
    mesh.update()

sculpt()
apply("SMOOTH",factor=.43,iterations=2)
mesh.calc_loop_triangles()
if len(mesh.loop_triangles)>TRIANGLES:
    apply('DECIMATE',ratio=TRIANGLES/len(mesh.loop_triangles),use_collapse_triangulate=True)
def relax_folds():
    # The relaxed shoulders can fold the original armpit topology. Smooth only
    # intersecting patches and their immediate neighbours, preserving the rest.
    from mathutils.bvhtree import BVHTree
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bm.faces.ensure_lookup_table()
    for iteration in range(35):
        tree=BVHTree.FromBMesh(bm)
        overlaps=[(bm.faces[i],bm.faces[j]) for i,j in tree.overlap(tree) if i<j]
        patch={v for a,b in overlaps if set(a.verts).isdisjoint(b.verts)
               for face in (a,b) for v in face.verts}
        print('Fold vertices',len(patch))
        if not patch: break
        for _ in range(2+iteration//6):
            patch.update({e.other_vert(v) for v in patch for e in v.link_edges})
        for _ in range(3):
            bmesh.ops.smooth_vert(bm,verts=list(patch),factor=.62,use_axis_x=True,use_axis_y=True,use_axis_z=True)
        bm.normal_update()
    else:
        raise RuntimeError("Self intersections remain. Adjust arm angle or detail.")
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()

relax_folds()

for p in mesh.polygons: p.use_smooth=True
mesh.materials.clear()
mat=bpy.data.materials.new('Matte graphite grey')
mat.use_nodes=True
bs=mat.node_tree.nodes.get('Principled BSDF')
bs.inputs['Base Color'].default_value=mat.diffuse_color=COLOR
bs.inputs['Roughness'].default_value=ROUGHNESS
mesh.materials.append(mat)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=3 if DRAFT else 10
scene.cycles.max_bounces=2
scene.cycles.use_denoising=True
scene.render.resolution_x=480 if DRAFT else 840
scene.render.resolution_y=900 if DRAFT else 1560
scene.render.resolution_percentage=100
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
world=scene.world=bpy.data.worlds.new('Soft studio')
world.use_nodes=True
nodes=world.node_tree.nodes
links=world.node_tree.links
bg=nodes.get('Background')
bg.inputs[1].default_value=.125
bg.inputs[0].default_value=(.86,.93,1,1)
paper=nodes.new('ShaderNodeBackground')
paper.inputs[0].default_value=(.97,.97,.92,1)
paper.inputs[1].default_value=2.15
mix=nodes.new('ShaderNodeMixShader')
links.new(nodes.new('ShaderNodeLightPath').outputs[0],mix.inputs[0])
links.new(bg.outputs[0],mix.inputs[1])
links.new(paper.outputs[0],mix.inputs[2])
links.new(mix.outputs[0],nodes.get('World Output').inputs[0])
cam=scene.camera=bpy.data.objects.new('Portrait',bpy.data.cameras.new('Portrait'))
scene.collection.objects.link(cam)
cam.data.type='ORTHO'
cam.data.ortho_scale=2.035
lights=[]
for name,power,size,point in [('Key',152,1.18,(-1.97,-1.36,3.44)),('Fill',37,2,(2,-1.55,1.62)),('Edge',135,1.35,(1.32,1.1,2.6))]:
    lamp=bpy.data.lights.new(name,'AREA')
    lamp.energy=power
    lamp.shape='DISK'
    lamp.size=size
    obj=bpy.data.objects.new(name,lamp)
    scene.collection.objects.link(obj)
    lights.append((obj,point))
def view(angle):
    a=radians(angle)
    for obj,(x,y,z) in [(cam,(0,-5,.94))]+lights:
        obj.location=(x*cos(a)-y*sin(a),x*sin(a)+y*cos(a),z)
        obj.rotation_euler=(Vector((0,0,.94))-obj.location).to_track_quat('-Z','Y').to_euler()
    bpy.context.view_layer.update()

view(0)
if not DRAFT:
    bpy.ops.export_scene.gltf(filepath=str(OUT/'atlas.glb'),use_selection=True,export_format='GLB',
        export_texcoords=False,export_attributes=False,export_animations=False,export_extras=False)
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'atlas.blend'),compress=True)
for name,angle in [('front',0),('back',180),('side',90),('three-quarter',36)]:
    view(angle)
    scene.render.filepath=str((OUT.parents[1]/".tools"/"anatomy" if DRAFT else OUT)/(name+'.png'))
    bpy.ops.render.render(write_still=True)

