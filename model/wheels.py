"""R35 NISMO wheel assemblies. Run build_wheels() in the car's Blender scene.

Dimensions and finish follow Nissan's US 2024 GT-R press kit, Appearance Package.
https://usa.nissannews.com/en-US/releases/2024-nissan-gt-r-press-kit
Blender axes: X axle, -Y forward, Z up. All dimensions in metres.
"""

from math import cos, pi, sin, tau

import bpy


def _finish(name, base, metallic, roughness):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.diffuse_color = (*base, 1)
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = mat.diffuse_color
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness
    return mat


def _polar(x, r, angle, offset=0):
    """Offset runs across a spoke, in the direction of increasing angle."""
    c, s = cos(angle), sin(angle)
    return (x, r * c - offset * s, r * s + offset * c)


class _Mesh:
    """Accumulate the entire rolling or fixed assembly, batched by finish."""

    def __init__(self, side):
        self.side = side
        self.verts = []
        self.faces = []
        self.finish = []
        self.smooth = []
        self.materials = []

    def points(self, coords):
        start = len(self.verts)
        self.verts.extend((self.side * x, y, z) for x, y, z in coords)
        return list(range(start, len(self.verts)))

    def face(self, indices, mat, smooth=False):
        if mat not in self.materials:
            self.materials.append(mat)
        self.faces.append(indices if self.side == 1 else indices[::-1])
        self.finish.append(self.materials.index(mat))
        self.smooth.append(smooth)

    def connect(self, a, b, mat, smooth=False):
        for i in range(len(a)):
            self.face((a[i-1], a[i], b[i], b[i-1]), mat, smooth)

    def lathe(self, profile, mat, n=64, center=(0, 0), bands=None, cap=False,
              flat=()):
        """Trace the cross section from the inboard edge to the outside lip."""
        prev = None
        cy, cz = center
        for i, (x, r) in enumerate(profile):
            ring = self.points((x, cy + r * cos(j*tau/n), cz + r * sin(j*tau/n))
                               for j in range(n))
            if prev is not None:
                finish = (bands or {}).get(i, mat)
                self.connect(prev, ring, finish, smooth=finish == mat and i not in flat)
            prev = ring
        if cap:
            self.face(ring, mat)

    def build(self, name, parent):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.verts, [], self.faces)
        for mat in self.materials:
            mesh.materials.append(mat)
        mesh.polygons.foreach_set("material_index", self.finish)
        mesh.polygons.foreach_set("use_smooth", self.smooth)
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.parent = parent
        return obj


# A few straight stamped glyphs. Each line segment becomes one quad, with no
# separate object or texture needed for the tyre moulding or caliper lettering.
_GLYPHS = {
    "A": ("c12f", "8b"),
    "D": ("c027bec",),
    "I": ("1d",),
    "L": ("c0", "cf"),
    "M": ("c053f",),
    "N": ("c0f3",),
    "O": ("127bed841",),
    "P": ("c0378",),
    "R": ("c0378", "8f"),
    "S": ("304bfc",),
    "T": ("03", "1d"),
    "U": ("08deb3",),
    "X": ("0f", "3c"),
}


def _stamp(mesh, mat, word, position, spacing):
    for index, letter in enumerate(word):
        shift = index - (len(word) - 1) * 0.5
        for stroke in _GLYPHS[letter]:
            points = [((int(p, 16) % 4 - 1.5) * .207, .5 - (int(p, 16) // 4) / 3)
                      for p in stroke]
            for (u, v), (a, b) in zip(points, points[1:]):
                length = ((a-u)**2 + (b-v)**2) ** 0.5
                dx, dy = (a-u) * 0.085/length, (b-v) * 0.085/length
                coords = ((u-dx+dy, v-dy-dx), (a+dx+dy, b+dy-dx),
                          (a+dx-dy, b+dy+dx), (u-dx-dy, v-dy+dx))
                # Reading direction is mirrored independently of the axle.
                mesh.face(mesh.points(position(x + spacing * shift, y)
                                      for x, y in coords[::mesh.side]), mat)


def _tire(mesh, w, rubber, dark):
    # Slightly crowned contact surface with three recessed water channels.
    half = w * 0.83
    profile = [(-w + .009, .252), (-w, .295), (-w + .002, .328),
               (-w + .009, .346), (-half, .353)]
    grooves = {}
    for pos in (-half * .53, 0, half * .53):
        profile.extend([(pos - .005, .354), (pos - .004, .348),
                        (pos + .004, .348), (pos + .005, .354)])
        for index in range(len(profile) - 3, len(profile)):
            grooves[index] = dark
    profile.extend([(half, .353), (w - .009, .346), (w - .002, .328),
                    (w, .322), (w, .285), (w - .001, .282),
                    (w, .280), (w - .001, .278),
                    (w - .005, .276), (w - .006, .252)])
    mesh.lathe(profile, rubber, bands=grooves)

    # Swept slots continue around the tread shoulders.
    for side in (1, -1):
        for j in range(32):
            theta = tau * j / 32
            prev = None
            for x, r, angle, width in ((half*.64, .355, 0, .004),
                                       (half, .354, .070, .009),
                                       (w-.009, .347, .080, .009),
                                       (w-.002, .329, .083, .002)):
                row = mesh.points(_polar(side*x, r, theta+angle+d)
                                  for d in (-width, width))
                if prev:
                    face = prev + row[::-1]
                    mesh.face(face if side > 0 else face[::-1], dark)
                prev = row
            # Stagger the centre cuts so each row of blocks has a different
            # length. They sit just above the polygonal tread surface.
            t = theta + side * .030
            cuts = ((.008, .000), (.013, .012), (half*.47, .039),
                    (half*.46, .024))
            row = mesh.points(_polar(side*x, .3546, t+a) for x, a in cuts)
            mesh.face(row if side > 0 else row[::-1], dark)

    for angle, word in ((pi/2, "DUNLOP"), (-pi/2, "SPORTMAXX")):
        def raised(u, v):
            return _polar(w+.0007, .303 + v*.021, angle - mesh.side*u*.07)
        _stamp(mesh, dark, word, raised, 1.0)


def _rim(mesh, w, alloy, stripe, dark, metal):
    # Rolled outer lip, pinstripe, recessed barrel and the inner bead seat.
    mesh.lathe([(-w+.009, .253), (-w+.009, .263), (-w+.017, .263),
                (w-.011, .263), (w-.003, .262), (w-.002, .258),
                (w-.002, .254), (w-.007, .247), (w-.017, .245),
                (-w+.009, .245), (-w+.009, .253)], alloy, bands={6: stripe})

    # Each forged spoke has a concave face that flares at the root and rim.
    # Cross-sections are (radius, inset, half-width, thickness).
    for i in range(9):
        angle = i * tau/9 + pi/2
        rows = []
        for radius, inset, width, deep in ((.061, .032, .026, .029),
                                            (.092, .020, .018, .027),
                                            (.147, .006, .014, .023),
                                            (.218, .004, .012, .020),
                                            (.248, .005, .020, .023)):
            section = ((-deep, -width), (-.004, -width), (0, -width+.004),
                       (0, width-.004), (-.004, width), (-deep, width))
            rows.append([_polar(w-inset+x, radius, angle, t) for x, t in section])
        # Keep highlights sharp across the bevels and smooth along each face.
        for j in range(len(section)):
            prev = None
            for row in rows:
                strip = mesh.points([row[j-1], row[j]])
                if prev:
                    mesh.face(strip + prev[::-1], alloy, smooth=True)
                prev = strip

    # Hub, five recessed hex lugs, and the centre cap.
    mesh.lathe([(w-.074, .080), (w-.040, .080), (w-.031, .071),
                (w-.030, .061), (w-.030, .031), (w-.026, .029)],
               alloy, n=40, cap=True, flat=(4,))
    for i in range(5):
        _, y, z = _polar(0, .052, pi/2 + i * tau/5)
        mesh.lathe([(w-.030, .015), (w-.029, .015)], dark, n=10,
                   center=(y, z), cap=True)
        mesh.lathe([(w-.029, .010), (w-.021, .010), (w-.019, .008)],
                   metal, n=6, center=(y, z), cap=True)
    mesh.lathe([(w-.026, .024), (w-.025, .024), (w-.025, .021)],
               metal, n=24)
    mesh.face(mesh.points((w-.024, y, z) for y, z in
                          ((-.025,-.004), (.025,-.004), (.025,.004), (-.025,.004))),
              metal)


def _disc(mesh, w, radius, alloy, metal, dark):
    x = w - .066
    mesh.lathe([(x-.034, .104), (x-.034, radius-.002), (x-.032, radius),
                (x-.002, radius), (x, radius-.002), (x, .109),
                (x-.004, .106), (x-.004, .103)], metal, n=48, flat=(1, 5))
    mesh.lathe([(x-.034, .102), (x+.002, .105), (x+.004, .101),
                (x+.004, .070)], alloy, n=36)

    for i in range(14):
        angle = tau * i/14
        _, y, z = _polar(0, .094, angle)
        mesh.lathe([(x+.004, .005), (x+.006, .005)], metal, n=6,
                   center=(y, z), cap=True)
        # Slanted rows of drilled holes. Dark faces give depth at game scale.
        for row in range(4):
            r = radius - .014 - row*.020
            _, y, z = _polar(0, r, angle + row*.055)
            mesh.face(mesh.points((x+.0007, y+.004*cos(j*tau/6),
                                   z+.004*sin(j*tau/6)) for j in range(6)), dark)


def _caliper(mesh, w, radius, yellow, dark, front):
    # Fixed opposing pistons span both sides of the rotating ceramic disc.
    x = w-.036
    angle = 0 if front else pi
    span = .57 if front else .49
    rows = []
    for f in (-1, -.88, -.52, 0, .52, .88, 1):
        taper = max(0, (abs(f)-.88)/.12) * .014
        inner = radius - .068 + taper
        outer = radius + .026 - taper
        front_x = x - taper*.65
        section = ((x-.089, inner), (x-.089, outer-.008), (x-.080, outer),
                   (front_x-.009, outer), (front_x, outer-.009),
                   (front_x, inner+.009), (front_x-.009, inner))
        row = mesh.points(_polar(d, r, angle + span*f) for d, r in section)
        if rows:
            mesh.connect(row, rows[-1], yellow)
        rows.append(row)
    mesh.face(rows[0], yellow)
    mesh.face(rows[-1][::-1], yellow)

    def pad(u, v):
        return _polar(x+.0008, radius-.021 + v*.023, angle - mesh.side*u*.122)
    _stamp(mesh, dark, "NISSAN", pad, .92)
    for side in (-1, 1):
        _, y, z = _polar(0, radius-.026, angle + side * span * .788)
        mesh.lathe([(x, .0065), (x+.002, .0055)], dark, n=6,
                   center=(y, z), cap=True)


def build_wheels():
    """Parent each fixed caliper and rolling mesh to a steerable axle pivot."""
    rubber = _finish("Tyre rubber", (.015, .016, .018), 0, .75)
    dark = _finish("Wheel recess", (.003, .003, .004), 0, .94)
    alloy = _finish("Black forged alloy", (.047, .051, .058), .78, .255)
    stripe = _finish("Rim pinstripe", (.73, .009, .012), .22, .31)
    metal = _finish("Carbon ceramic", (.227, .22, .217), .57, .48)
    yellow = _finish("Caliper gold", (1, .59, .022), .20, .30)
    for front in (True, False):
        w = .1275 if front else .1425
        radius = .205 if front else .195
        for side in (1, -1):
            suffix = ("F" if front else "R") + ("L" if side > 0 else "R")
            hub = bpy.data.objects.new("Hub" + suffix, None)
            hub.empty_display_size = .075
            hub.location = (.80 * side, -1.39 if front else 1.39, .354)
            bpy.context.collection.objects.link(hub)
            wheel = _Mesh(side)
            _tire(wheel, w, rubber, dark)
            _rim(wheel, w, alloy, stripe, dark, metal)
            _disc(wheel, w, radius, alloy, metal, dark)
            wheel.build("Wheel" + suffix, hub)
            caliper = _Mesh(side)
            _caliper(caliper, w, radius, yellow, dark, front)
            caliper.build("Caliper" + suffix, hub)
