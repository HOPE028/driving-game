"""Build the four supplied cars as self-contained game GLBs.

Run with Blender's bundled Python (includes numpy):
    python3 prepare-fleet.py [source_directory] [car_id ...]
Reads originals only. Source-specific material and part IDs refer to the
Sketchfab exports identified in CREDITS.md, not to arbitrary models.
"""
from pathlib import Path
from collections import defaultdict
import json
import struct
import sys
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
CARS = {
    # filename, axle midpoint / floor, scale to metres (model nose +Z)
    'laferrari': ('ferrari_laferrari__www.vecarz.com.glb', (0,-.002,-.043), (1.086,1.063,1.05)),
    'countach': ('2021_lamborghini_countach_lpi_800-4.glb', (-2.135,-1.211,.09), (-.48,.5,-.497)),
    'aventador': ('lamborghini_aventador_with_interior.glb', (0,.005,-.094), (1.195,1.2,1.181)),
    'gt3rs': ('2023_porsche_911_gt3_rs_2.7_carrera_tribute_992.glb', (0,-.00006,-.00030), (100,100,100)),
}
PROVENANCE = {
    'laferrari': 'Based on Ferrari LaFerrari by SC / XENVOR creations, CC BY 4.0. https://sketchfab.com/3d-models/ferrari-laferrari-f75b682bb0de4a14b3b6c1f52862ca48',
    'aventador': 'Exterior by SDC PERFORMANCE, Aventador SVJ Black Ghost, CC BY-NC 4.0, https://sketchfab.com/3d-models/aventador-svj-black-ghosttm-412e5ba4c1264a4fab97660ebc0695a4 . Interior by Ultramirage10, https://sketchfab.com/3d-models/lamborghini-aventador-svj-blender-300-5933b82a092c4d6e82696bd380ada8c5 . Observe the upstream noncommercial terms.',
    'gt3rs': 'Based on a CSR2 model. Credits GM25, https://www.facebook.com/p/GM25-100042237200164/ . Upstream rights unverified.',
    'countach': 'Original Sketchfab submission by Lexyc16. See CREDITS.md for source details.',
}
# Axle offsets (half track, height, longitudinal offset, half tire width).
WHEELS = {
    'laferrari': ((.858,.333,1.321,.157),(.852,.351,-1.321,.164)),
    'countach': ((.872,.351,1.410,.136),(.863,.372,-1.409,.178)),
    'aventador': ((.898,.313,1.343,.151),(.917,.373,-1.343,.162)),
    'gt3rs': ((.804,.352,1.226,0),(.787,.371,-1.226,0)),
}

# Physical steering wheel spindle (centre, steering column inclination).
STEERING = {
    'laferrari': (.334, .706, .515, .305),
    'countach': (.331, .689, .401, .288),
    'aventador': (.363, .656, .471, .267),
    'gt3rs': (.340, .791, .248, .250),
}


def open_glb(p):
    raw = p.read_bytes()
    size = struct.unpack_from('<I', raw, 12)[0]
    return json.loads(raw[20:20+size]), memoryview(raw)[28+size:]


def mat(n):
    if 'matrix' in n:
        return np.array(n['matrix']).reshape((4,4)).T
    m = np.eye(4)
    m[:3,3] = n.get('translation', [0,0,0])
    x,y,z,w = n.get('rotation', [0,0,0,1])
    m[:3,:3] = np.array([
        [1-2*y*y-2*z*z, 2*x*y-2*w*z, 2*x*z+2*w*y],
        [2*x*y+2*w*z, 1-2*x*x-2*z*z, 2*y*z-2*x*w],
        [2*x*z-2*y*w, 2*y*z+2*x*w, 1-2*x*x-2*y*y]
    ]) * n.get('scale',[1,1,1])
    return m


def attribute(j,raw,i):
    a = j['accessors'][i]
    v = j['bufferViews'][a['bufferView']]
    dtype = np.dtype({5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']])
    w = {'VEC3':3,'VEC4':4,'SCALAR':1,'VEC2':2}[a['type']]
    offset = v.get('byteOffset',0) + a.get('byteOffset',0)
    strides = v.get('byteStride', w*dtype.itemsize), dtype.itemsize
    return np.ndarray((a['count'], w), dtype, raw, offset, strides=strides)


def visit(j, idx=None, m=np.eye(4)):
    if idx is None:
        for k in j['scenes'][0]['nodes']:
            yield from visit(j, k)
        return
    n = j['nodes'][idx]
    m = m @ mat(n)
    if 'mesh' in n:
        for prim in j['meshes'][n['mesh']]['primitives']:
            yield idx, m, prim
    for k in n.get('children', []):
        yield from visit(j, k, m)


def geom(j,raw,prim,m):
    a = attribute(j, raw, prim['attributes']['POSITION'])
    return a @ m[:3,:3].T + m[:3,3]


def profile(key, idx, mid):
    # Group all stationary details by material, separately from the spinning
    # wheel assemblies, fixed calipers and interior. Drop subpixel fasteners.
    if key == 'laferrari':
        if mid >= 57:
            kind=(mid-57)%7
            return ('Wheel', ['Rubber','Metal',None,'Dark','Alloy','Dark',63][kind])
        if mid >= 53: return 'Hub','Caliper'
        if mid in (40,41,42,43,44,46,47,48,49,50,52):
            return 'Interior', {40:40,41:'Leather',42:'Trim',43:'Mirror',46:46,49:'Caliper',52:'Dark'}.get(mid,'Dark')
        return 'Body', {
            1:1,2:'Paint',3:'Dark',4:'Tail',5:5,8:'Silver',10:'Tail',11:'Dark',
            14:5,15:'LampCover',16:'Tail',19:'Tail',20:'Metal',21:'Dark',
            22:'Dark',24:'Glass',25:'Glass',26:'Silver',27:'Tail',28:'Tail',29:'Tail',
            30:'Silver',31:'Dark',36:'Dark',38:'Metal',45:'Mirror'
        }.get(mid,'Trim')
    if key == 'countach':
        if mid==19: return 'Hub','Caliper'
        if mid==10: return 'Wheel','Dark'
        if mid==16: return 'Wheel','Metal'
        if mid==17: return 'Wheel','Rubber'
        if idx==9: return 'Wheel',12
        return 'Body',{3:'Silver',4:'Glass',7:'LampCover',8:'Tail',11:'Paint',13:'Mirror',14:'Trim',15:'Trim'}.get(mid,mid)
    if key == 'aventador':
        if idx in (33,34): return 'Wheel',None
        if idx in (31,32,36,37,38,39,40,47):
            return 'Wheel',{31:1,32:'Dark',40:13,47:17}.get(idx,'Rubber')
        if 42<=idx<=45: return 'Hub','Caliper' if mid==14 else 'Dark'
        if idx in (85,86,87,88,90,91,92,93,95,99,101,107,108,110,111):
            return 'Interior',{24:24,25:25,26:24,28:28,29:29,22:'Mirror'}.get(mid,'Trim')
        return 'Body',{0:'Headlight',2:'Metal',3:'LampCover',4:'LampCover',5:'Silver',6:'Trim',7:'Tail',
            8:'RedLens',9:'Glass',14:'Paint',18:'Trim',19:'Dark',22:'Mirror',23:'Dark',
            30:'Trim',31:'Trim'}.get(mid,mid)
    if mid==21:return 'Wheel',21
    if mid==22:return 'Hub',22
    if mid==20:return 'Interior',20
    return 'Body',{17:'Glass',18:'Tail',19:'Paint'}.get(mid,mid)

def material(j, key, role):
    # Reuse source texture sets. Avoid transmission passes for curved glazing.
    if isinstance(role,int):
        m=dict(j['materials'][role])
        m.pop('extensions',None)
        m['name']='Source'+str(role)
        return m
    color,metal,rough={
        'Paint':((.46,.02,.01),.6,.25),
        'Glass':((.035,.045,.058),.2,.16),
        'LampCover':((.06,.08,.1),.18,.16),
        'RedLens':((.36,.001,.004),.35,.18),
        'Tail':((.4,.002,.002),.26,.28),
        'Headlight':((.7,.8,.9),.4,.14),
        'Dark':((.035,)*3,.68,.38),
        'Trim':((.014,)*3,.19,.48),
        'Alloy':((.47,)*3,.89,.23),
        'Metal':((.19,)*3,.86,.37),
        'Silver':((.55,)*3,.9,.24),
        'Leather':((.041,.038,.037),.06,.57),
        'Caliper':((.59,.008,.005),.4,.32),
        'Mirror':((.8,)*3,1,.04),
        'Rubber':((.012,.012,.014),0,.65),
        'Accent':((.54,.17,.01),.48,.29),
        'Screen':((.001,.002,.003),.12,.19),
    }[role]
    alpha={'Glass':.54,'LampCover':.22}.get(role,1.)
    m={'name':role,'pbrMetallicRoughness':{'baseColorFactor':[*color,alpha],'metallicFactor':metal,'roughnessFactor':rough}}
    if alpha<1:m['alphaMode']='BLEND'
    if role=='Tail':m['emissiveFactor']=[.64,.001,.002]
    if role=='Headlight':m['emissiveFactor']=[.6,.65,.7]
    return m

def collect(key,j,b):
    groups=defaultdict(list)
    _,origin,scale=CARS[key]
    for idx,m,prim in visit(j):
        if prim.get('mode',4)!=4:continue
        mid=prim['material']
        group,role=profile(key,idx,mid)
        if role is None:continue
        attr=prim['attributes']
        v=(geom(j,b,prim,m)-origin)*scale
        indices=attribute(j,b,prim['indices']).astype(np.int32).reshape(-1,3)
        if np.linalg.det(m[:3,:3])<0:indices=indices[:,::-1]
        if 'NORMAL' in attr:
            n=attribute(j,b,attr['NORMAL'])@np.linalg.inv(m[:3,:3])/scale
        else:
            a,b1,c=v[indices].transpose(1,0,2)
            norms=np.cross(b1-a,c-a)
            n=np.zeros_like(v)
            for corner in indices.T:np.add.at(n,corner,norms)
        n/=np.maximum(1e-12,np.linalg.norm(n,axis=1)[:,None])
        if key=='aventador':
            # The original was posed nose down with the rear wheels in the air.
            v[:,1]+=v[:,2]*.0134-.018
            v[:,2]-=(v[:,1]-.35)*.0134
            n[:,1]+=n[:,2]*.0134
            n[:,2]-=n[:,1]*.0134
            # The separate interior was fitted high enough to hide the road.
            # Lower the instrument binnacle, wheel and dash without displacing
            # the roof, windscreen, door tops or base of the centre console.
            if idx in (95,99,105,107,109,111):
                falloff = np.minimum.reduce([
                    (v[:,1]-.29)/.235, (.93-v[:,1])/.052,
                    (v[:,2]-.16)/.19, (1.36-v[:,2])/.45,
                    (.77-np.abs(v[:,0]))/.2,
                ])
                v[:,1] -= .053*np.clip(falloff,0,1)
        uv=attribute(j,b,attr['TEXCOORD_0']) if isinstance(role,int) and 'TEXCOORD_0' in attr else np.zeros((len(v),2))
        centers=v[indices].mean(1)
        x,y,z=centers.T
        rolling=np.full(len(x),group!='Body' and group!='Interior')
        if key=='countach' and mid in (3,12):
            # The wheel highlights and body trim share one primitive.
            rolling=(np.abs(x)>.635)&(np.hypot(np.abs(z)-1.41,y-.36)<.36)
        # Separate steering wheels from the baked interior atlas using their
        # own inclined spindle, independently of the wheel hubs.
        part_id = np.where(rolling, 1+2*(z<0)+(x<0), 0)
        if key == 'countach':
            # Drop the placeholder slab spanning the cabin, plus its crude
            # steering silhouette. Retain seats, pillars and exterior trim.
            if mid == 15:
                part_id[(np.abs(x)<.61)&(y<1)&(y>.70)&(z>-1.2)&(z<1.16)] = -1
            if mid == 14:
                part_id[(x>.1)&(x<.57)&(z>.25)&(z<1.15)&(y>.37)] = -1
        elif group == 'Interior' or (key == 'gt3rs' and mid in (0,13)) or (key=='laferrari' and role == 'Trim'):
            sx,sy,sz,angle = STEERING[key]
            in_rim = np.hypot(x-sx, (y-sy)/np.cos(angle)) < .201
            in_plane = np.abs(z-sz-(y-sy)*np.tan(angle)) < .064
            part_id[in_rim & in_plane] = 5
        if key == 'gt3rs' and mid == 13:
            mirror = (np.abs(x)>.83)&(y>.815)&(y<1.01)&(z>.20)&(z<.38)
            part_id[mirror & (n[indices,2].mean(1) < -.72)] = 6
            centre = (np.abs(x)<.135)&(y>1.074)&(y<1.161)&(z>.19)&(z<.302)
            plane = np.abs(z-(.256+.211*x-.149*(y-1.12))) < .002
            part_id[centre & plane] = 7
        if key == 'laferrari' and mid == 2:
            # The source batches the diffuser backing with the paint. Keep
            # it behind the carbon lip, but give the exposed seam dark trim.
            backing = slice(51127,57040)
            if len(indices) != 75019 or np.any(z[backing] > -1.65):
                raise ValueError('Unexpected LaFerrari body mesh. Use the source in CREDITS.md.')
            part_id[backing] = 8
        for part in range(9):
            mask = part_id == part
            if not mask.any():continue
            subset=indices[mask]
            unique,local=np.unique(subset.ravel(),return_inverse=True)
            g,tag=group,role
            pos,normal=v[unique],n[unique]
            if part == 8:
                tag = 'Trim'
            elif part == 7:
                g,tag = 'Interior','Mirror'
            elif part == 6:
                tag = 'Mirror'
            elif part == 5:
                g = "Steer"
            elif part:
                g=('Hub' if g=='Hub' else 'Wheel')+['FL','FR','RL','RR'][part-1]
                if key=='countach' and part<=2:
                    # Remove the baked steering lock about the original spindle.
                    sign=1 if part==1 else -1
                    angle=.66 if part==1 else .67
                    c,s=np.cos(angle),np.sin(angle)
                    rot=np.array([[c,0,s],[0,1,0],[-s,0,c]])
                    pos=(pos-[sign*.872,.351,1.410-sign*.018])@rot.T+[sign*.872,.351,1.410]
                    normal=normal@rot.T
            groups[g,tag].append((np.column_stack([pos,normal,uv[unique]]),local.reshape(-1,3)))
    if key == 'countach':
        countach_cabin(groups)
    return groups


def countach_cabin(groups):
    """An original low-poly interior for the exterior-only Countach export."""
    x,y,z,tilt = STEERING['countach']
    c,s = np.cos(tilt), np.sin(tilt)
    column = np.array([[1,0,0],[0,c,-s],[0,s,c]])

    def emit(tag, position, faces, steer=False, normals=None):
        position = np.array(position)
        faces = np.array(faces)
        if normals is None:
            a,b,d = position[faces].transpose(1,0,2)
            normals = np.repeat(np.cross(b-a,d-a),3,axis=0)
            position = position[faces.ravel()]
            faces = np.arange(len(position)).reshape(-1,3)
        if steer:
            position = position @ column.T + [x,y,z]
            normals = normals @ column.T
        data = np.column_stack([position,normals,np.zeros((len(position),2))])
        groups['Steer' if steer else 'Interior', tag].append((data,faces))

    def panel(tag, cx,cy,cz, w,h,d, bevel=.002, steer=False):
        u,v = w/2,h/2
        b = min(bevel,u*.9,v*.9)
        corners = [(-u+b,-v),(u-b,-v),(u,-v+b),(u,v-b),
                   (u-b,v),(-u+b,v),(-u,v-b),(-u,-v+b)]
        p = [(cx+a,cy+b,cz+c) for c in (-d/2,d/2) for a,b in corners]
        faces = []
        for i in range(8):
            j = (i+1)%8
            faces.extend([(i,j,i+8),(j,j+8,i+8)])
            if 0<i<7:
                faces.extend([(0,j,i),(8,i+8,j+8)])
        emit(tag,p,faces,steer)

    # Faceted, double-stitched dash and central console with a recessed display.
    panel('Trim',0,.581,.905,1.75,.314,.656,.074)
    panel('Leather',0,.715,.913,1.72,.07,.74,.028)
    panel('Accent',0,.697,.54,1.66,.003,.008)
    panel('Metal',0,.63,.56,1.61,.01,.046)
    panel('Trim',0,.352,.445,.29,.45,.35,.067)
    panel('Dark',0,.531,.41,.246,.215,.08,.037)
    panel('Screen',0,.531,.368,.222,.195,.01,.037)
    panel('Trim',0,.665,.48,.31,.091,.22,.023)
    for cx in (-.64,-.072,.072,.64):
        depth = .366 if abs(cx)<.2 else .539
        panel('Metal',cx,.665,depth,.136,.069,.008,.021)
        panel('Rubber',cx,.665,depth-.007,.127,.061,.007,.019)
        for dy in (-.016,0,.016):
            panel('Dark',cx,.665+dy,depth-.013,.109,.005,.006)
    for sign in (-1,1):
        panel('Trim',sign*.783,.453,0,.19,.506,1.57,.033)
        panel('Leather',sign*.77,.675,0,.163,.101,1.55,.032)
        panel('Accent',sign*.689,.654,0,.006,.004,1.55)
        panel('Trim',sign*.321,.468,-.246,.439,.692,.134,.085)
        panel('Dark',x+sign*.132,.684,.496,.024,.137,.014,.012)
    panel('Trim',0,1.081,.132,1.31,.038,.842)
    panel('Trim',0,.182,0,1.68,.166,1.94)
    panel('Trim',x,.726,.651,.386,.182,.295,.047)
    panel('Metal',x,.74,.501,.332,.136,.011,.035)
    panel('Screen',x,.74,.492,.317,.124,.009,.031)
    # Flat-bottom steering rim, hub, switchgear and top dead centre marker.
    p,n,faces = [],[],[]
    for i in range(72):
        t = 2*np.pi*i/72
        for k in range(10):
            a = 2*np.pi*k/10
            r = .157+.019*np.cos(a)
            p.append([r*np.cos(t),max(-.131,.157*np.sin(t))+.019*np.cos(a)*np.sin(t),.022*np.sin(a)])
            n.append([np.cos(t)*np.cos(a),np.sin(t)*np.cos(a),np.sin(a)])
            u = i*10+k
            v = i*10+(k+1)%10
            faces.extend([(u,(u+10)%720,v),(v,(u+10)%720,(v+10)%720)])
    emit('Leather',p,faces,True,np.array(n))
    panel('Dark',0,-.017,.013,.313,.046,.031,.017,True)
    panel('Dark',0,-.075,.013,.045,.104,.03,.012,True)
    panel('Metal',0,0,.002,.146,.132,.044,.047,True)
    panel('Trim',0,0,-.009,.138,.127,.046,.046,True)
    panel('Accent',0,.001,-.035,.029,.034,.007,.012,True)
    panel('Accent',0,.157,0,.008,.039,.044,.002,True)
    for sign in (-1,1):
        panel('Metal',sign*.104,-.012,-.006,.054,.034,.007,.008,True)
        for dx in (-.014,0,.014):
            panel('Trim',sign*(.104+dx),-.012,-.011,.012,.028,.005,.004,True)

def tire(half,radius):
    # Revolve an inexpensive, grooved contact profile instead of drawing the
    # hundreds of thousands of tread triangles in the source meshes.
    line=[(-1,.73),(-1,.86),(-.966,.943),(-.9,.981),(-.8,.993)]
    for x in [-.52,-.19,.19,.52]:
        line.extend([(x-.026,1),(x-.021,.982),(x+.021,.982),(x+.026,1)])
    line.extend([(.8,.993),(.9,.981),(.966,.943),(1,.86),(1,.73)])
    vertices=[];triangles=[]
    for i,(x,r) in enumerate(line):
        before=line[max(i-1,0)];after=line[min(i+1,len(line)-1)]
        nx=(before[1]-after[1])*radius;ny=(after[0]-before[0])*half
        for k in range(64):
            t=k*np.pi/32;c,s=np.cos(t),np.sin(t)
            vertices.append([x*half,r*radius*c,r*radius*s,nx,ny*c,ny*s,0,0])
            if i:
                a=i*64+k;b=i*64+(k+1)%64
                triangles.extend([(a-64,b-64,a),(b-64,b,a)])
    return np.array(vertices),np.array(triangles)

def simplify(data,tri,step,preserve=None):
    # Spatial clustering with independent normals at hard creases and UV
    # islands. Share the position at seams so the silhouette remains closed.
    if step:
        cells=np.round(data[:,:3]/step).astype('i4')
        if preserve is not None:
            # Each protected vertex keeps its own position, normal and UV.
            cells=np.column_stack((cells,np.where(preserve,np.arange(len(data)),-1)))
        _,i,remap=np.unique(cells,axis=0,return_index=True,return_inverse=True)
        data[:,:3]=data[i[remap],:3]
        key=np.column_stack([remap,np.round(data[:,3:6]*1.5),np.round(data[:,6:]*8)]).astype('i4')
        _,take,order=np.unique(key,axis=0,return_index=True,return_inverse=True)
        data=data[take]
        tri=order[tri]
        ids=remap[take][tri]
        tri=tri[(ids[:,0]!=ids[:,1])&(ids[:,0]!=ids[:,2])&(ids[:,1]!=ids[:,2])]
    used,order=np.unique(tri.ravel(),return_inverse=True)
    data=data[used]
    data[:,3:6]/=np.maximum(1e-12,np.linalg.norm(data[:,3:6],axis=1)[:,None])
    return data,order

def build(key,src,dest):
    source,raw=open_glb(src)
    groups=collect(key,source,raw)
    asset=source['asset']
    asset['generator']='Velocity fleet preparation'
    asset['extras'].update({
        'upstream':PROVENANCE[key],
        'changes':('Reoriented, scaled, simplified, quantized, regrouped by material and rigged for Velocity. '
                   'Revised tires, paint, lamps, cabin and glazing. See CREDITS.md.' +
                   (' Added original dashboard, steering wheel and cockpit trim.' if key=='countach' else '')),
    })
    j={'asset':asset,'scene':0,'scenes':[{'nodes':[]}],'nodes':[],'meshes':[],'materials':[],
       'accessors':[],'bufferViews':[],'images':[],'textures':[]}
    j['scenes'][0]['extras'] = {'steering':STEERING[key]}
    if source.get('samplers'):j['samplers']=source['samplers']
    j['extensionsRequired'] = ['KHR_mesh_quantization']
    j['extensionsUsed'] = ['KHR_mesh_quantization']
    if 'KHR_texture_transform' in source.get('extensionsUsed',[]):
        j['extensionsUsed'].append('KHR_texture_transform')
    binary=bytearray()
    def add(name,value):
        j[name].append(value)
        return len(j[name])-1
    def view(buf):
        meta={'buffer':0,'byteOffset':len(binary),'byteLength':len(buf)}
        binary.extend(buf)
        binary.extend(b'\0'*(-len(binary)%4))
        return add('bufferViews',meta)
    def accessor(data,kind):
        if kind == 'NORMAL':
            # glTF requires 4-byte alignment, including padded VEC3 normals.
            # Keep paint at 16-bit precision for the clearcoat reflections.
            bits = 16 if tag == 'Paint' else 8
            normal = np.zeros((len(data),4), dtype='<i2' if bits==16 else 'i1')
            normal[:,:3] = np.rint(data*((1<<(bits-1))-1))
            slot = view(normal.tobytes())
            j['bufferViews'][slot].update(byteStride=bits//2,target=34962)
            return add('accessors',{'bufferView':slot,'componentType':5122 if bits==16 else 5120,
                                    'count':len(data),'type':'VEC3','normalized':True})
        if kind == 'VEC2' and data.min()>=0 and data.max()<=1:
            uv = np.rint(65535*data).astype('<u2')
            return add('accessors',{'bufferView':view(uv.tobytes()),'componentType':5123,
                                    'count':len(data),'type':'VEC2','normalized':True})
        data=data.astype('<f4' if kind!='SCALAR' else '<u2' if data.max()<65536 else '<u4')
        info={'bufferView':view(data.tobytes()),'componentType':{'f':5126,'I':5125,'H':5123}[data.dtype.char],
              'count':len(data),'type':kind}
        if kind=='VEC3':info.update(min=data.min(0).tolist(),max=data.max(0).tolist())
        return add('accessors',info)
    textures={}
    def texture(ref):
        index=ref['index']
        if index not in textures:
            tex=dict(source['textures'][index])
            image=dict(source['images'][tex['source']])
            binview=source['bufferViews'][image['bufferView']]
            offset=binview['byteOffset']
            image['bufferView']=view(raw[offset:offset+binview['byteLength']])
            tex['source']=add('images',image)
            textures[index]=add('textures',tex)
        ref['index']=textures[index]
    roles={}
    def material_id(tag):
        if tag not in roles:
            m=material(source,key,tag)
            for obj in (m,m['pbrMetallicRoughness']):
                for prop,val in obj.items():
                    if prop.endswith('Texture'):texture(val)
            roles[tag]=add('materials',m)
        return roles[tag]
    pivots={};centers={}
    for i,corner in enumerate(['FL','FR','RL','RR']):
        x,y,z,half=WHEELS[key][i//2]
        center=np.array([x if i%2==0 else -x,y,z])
        hub=add('nodes',{'name':'Hub'+corner,'translation':center.tolist(),'children':[]})
        rim=add('nodes',{'name':'Wheel'+corner,'children':[]})
        j['scenes'][0]['nodes'].append(hub)
        j['nodes'][hub]['children'].append(rim)
        pivots['Hub'+corner]=hub;pivots['Wheel'+corner]=rim
        centers[corner]=center
    total=0
    for (part,tag),pieces in groups.items():
        vertices=[];indices=[];offset=0
        for v,t in pieces:
            vertices.append(v);indices.append(t+offset);offset+=len(v)
        data=np.concatenate(vertices);tri=np.concatenate(indices)
        if part in pivots:
            data[:,:3]-=centers[part[-2:]]
        step=.003
        if tag=='Rubber' and part in pivots:
            _,y,_,half=WHEELS[key][int(part[-2]=='R')]
            data,tri=tire(half,y)
            step=0
        elif len(tri)<2200 or tag in ('Glass','LampCover'):step=0
        elif part in pivots:step=.008
        elif tag=='Paint':step=.0025
        elif part=='Interior':step=.007
        elif len(tri)>25000:step=.008
        # The LaFerrari's carbon skin sits barely a millimetre above the
        # paint. Independent 2.5–8 mm grids collapse the layers together.
        preserve = data[:,2] < -1.8 if key == 'laferrari' and part == 'Body' else None
        data,ids=simplify(data,tri,step,preserve)
        if not len(ids):continue
        attrs={'POSITION':accessor(data[:,:3],'VEC3'),'NORMAL':accessor(data[:,3:6],'NORMAL')}
        if tag == 'Mirror':
            # Share one rear camera between the interior and side mirrors.
            x,y = data[:,:2].T
            side = np.sign(x) if part=='Body' else np.zeros(len(x))
            u = x*side if part=='Body' else x
            u = (u-u.min()) / max(np.ptp(u),.001) - .5
            u = .5+side*(.275+.36*u) if part=='Body' else .5+.65*u
            v = .38+.35*(y-y.min())/max(np.ptp(y),.001)
            attrs['TEXCOORD_0'] = accessor(np.column_stack((u,v)),'VEC2')
        if isinstance(tag,int):attrs['TEXCOORD_0']=accessor(data[:,6:],'VEC2')
        prim={'attributes':attrs,'indices':accessor(ids,'SCALAR'),'material':material_id(tag)}
        mesh=add('meshes',{'primitives':[prim]})
        node=add('nodes',{'mesh':mesh,'name':part+'_'+str(tag)})
        if part in pivots:j['nodes'][pivots[part]]['children'].append(node)
        else:j['scenes'][0]['nodes'].append(node)
        total+=len(ids)//3
    j['buffers']=[{'byteLength':len(binary)}]
    header=json.dumps(j,separators=(',',':')).encode()
    header+=b' '*(-len(header)%4)
    dest.parent.mkdir(exist_ok=True)
    with dest.open('wb') as f:
        f.write(struct.pack('<4s4I',b'glTF',2,len(header)+len(binary)+28,len(header),0x4e4f534a))
        f.write(header)
        f.write(struct.pack('<II',len(binary),0x004e4942))
        f.write(binary)
    print(key,len(j['meshes']),'draws',total,'triangles',round(dest.stat().st_size/2**20,2),'MiB')

if __name__=='__main__':
    source_dir=Path(sys.argv[1]).expanduser() if len(sys.argv)>1 else Path.home()/'Downloads'
    for name in sys.argv[2:] or CARS:
        build(name,source_dir/CARS[name][0],ROOT/'models'/(name+'.glb'))
