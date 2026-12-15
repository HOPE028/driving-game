"""Prepare the user-supplied GLB in Blender 5.3, preserving the source.
Optional offline variant. See CREDITS.md regarding unresolved upstream rights.
"""
import bpy,os,sys,math,json,struct
from mathutils import Matrix,Vector
DIR=os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0,DIR)
ROOT=os.path.dirname(DIR)
source=os.path.join(ROOT,'2023_nissan_gt-r_r35_nismo.glb')
with open(source,'rb') as f:
    f.seek(12);length,kind=struct.unpack('<II',f.read(8))
    credits=json.loads(f.read(length))['asset']['extras']
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)
scene=bpy.context.scene
for k,v in credits.items():scene[k]=v
scene['changes']='Rebased, re-rigged in Blender with new wheel assemblies, paint, separate windows, lenses and LED rings. Upstream rights unverified. See CREDITS.md.'
scene['reported_origin']='Assoluto Racing, Infinity Vector. Redistribution permission not established.'
# Rebase to axle midpoint and tire contact plane. Nose -Y, positive X driver left.
base=Matrix.Translation((0,-.6,.11))@Matrix.Rotation(math.pi,4,'Z')
bpy.ops.object.select_all(action='DESELECT')
exterior={10:'Carbon',14:'Windows',18:'Exterior',22:'Paint',50:'Mirrors',52:'Roof',54:'Red',56:'Badge'}
for ob in list(scene.objects):
    if ob.type!='MESH':continue
    key=int(ob.name.split('_')[1])
    if key>=58:
        bpy.data.objects.remove(ob,do_unlink=True);continue
    transform = base @ ob.matrix_world
    ob.parent=None
    ob.matrix_world=Matrix.Identity(4)
    ob.data.transform(transform)
    if key in exterior:
        ob.name='Body_'+exterior[key]
    else:
        ob.name=('Steer_' if key in [20,38,40,42] else 'Interior_')+str(key)
    if key==22:
        ob.data.materials[0].name='Paint'
    if key==14:
        glass=ob.data.materials[0]
        lens=glass.copy();lens.name='LampCover';ob.data.materials.append(lens)
        for p in ob.data.polygons:
            if p.center.z<.96 or abs(p.center.y)>1.86:p.material_index=1
    if key==18:
        # Unused, duplicated texture coordinate sets consume GPU bandwidth
        while len(ob.data.uv_layers)>1:ob.data.uv_layers.remove(ob.data.uv_layers[-1])
for ob in list(scene.objects):
    if ob.type=='EMPTY':bpy.data.objects.remove(ob,do_unlink=True)
# Add separately driven lights to the tail clusters, in the plane of each lens.
mat=bpy.data.materials.new('Brake');mat.use_nodes=True
sh=mat.node_tree.nodes['Principled BSDF']
sh.inputs['Base Color'].default_value=(.9,.001,.005,1)
sh.inputs['Emission Color'].default_value=(1,.008,.011,1)
sh.inputs['Emission Strength'].default_value=.89
for s in [-1,1]:
    for x,y,z,r,angle in [(.687,2.133,.87,.081,.403),(.48,2.213,.849,.059,.317)]:
        bpy.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=.0075,major_segments=56,minor_segments=8,
            location=(x*s,y,z),rotation=(-math.pi/2,0,-angle*s))
        ob=bpy.context.object
        ob.name='Body_LED';ob.data.materials.append(mat)
        bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
        bpy.ops.object.shade_smooth()
bpy.ops.mesh.primitive_cube_add(size=1,location=(0,2.279,1.02))
ob=bpy.context.object;ob.name='Body_CentreStop';ob.dimensions=(.309,.006,.011)
ob.data.materials.append(mat)
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
from wheels import build_wheels
build_wheels()
scene.world=bpy.data.worlds.new('Studio')
scene.world.color=(.28,.31,.39)
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        area.spaces.active.region_3d.view_distance=6.5
        area.spaces.active.region_3d.view_location=(0,0,.65)
        area.spaces.active.shading.color_type='MATERIAL'
        area.spaces.active.overlay.show_overlays=False
bpy.ops.object.select_all(action='DESELECT')
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(DIR,'NISMO - track edition.blend'),compress=True)
os.makedirs(os.path.join(ROOT,'assets'),exist_ok=True)
bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT,'assets','nismo.glb'),export_format='GLB',export_yup=True,export_extras=True,export_animations=False,export_copyright='2023 Nissan GT-R R35 Nismo by Galaxy Car Showroom, Sketchfab CC BY 4.0 listing. Reported Assoluto Racing origin. Upstream rights unverified. See CREDITS.md.')
