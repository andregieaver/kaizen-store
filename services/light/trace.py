"""Works out how light falls in a showroom (D1080): the room comes as flat pieces with a place each on one square sheet of light
(`src/lib/showroom/light-map.ts`), and Blender's Cycles follows the light from every lamp and from the sky through the room until it has
faded. What is kept is light alone, apart from the colour of what it falls on, one sheet for each kind of lamp with the lamp burning white,
so the visitor's browser can dim and colour every lamp by itself: light only adds up.

What comes straight from the sun, and straight from a spot onto a wall or a work, is left out: the browser works that out for every dot it
draws, so its shadows are as sharp as they are in a room, and no sheet of light could be fine enough for them.

The same program runs on a computer without a graphics card (slowly) and on Modal's (`app.py`). It is told nothing about a store: a room's
measures, its surfaces' colours and where its lamps hang."""
import ctypes, glob, json, math, os, time
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
GROUPS = ("sky", "sun", "spots", "strips", "halo")
# What the lamps give when they burn as bright as they are traced: a strip for each metre of it, and the sun. A spot gives the middle of its
# work 1, measured as all light here is: what a white surface sends back of it (`SpotLamp` in `src/lib/showroom/solid.ts`).
STRIP_WATTS = 5.0
HALO_WATTS = 4.0
SKY = 1.5
SUN = 10.5
SPOT_SIZE = 0.028
# How fast a spot's beam falls off, and what it spills all round (`beam` in `solid.ts`).
FALLS = 1.45
SPILL = 0.006
# What the browser lights by itself where a spot shines straight on it (`LIVE` in `src/lib/showroom/straight.ts`), but for the pieces a job names
# as `baked`: they stand in a passage between the rooms, where it knows of no lamp.
LIVE = ("wall", "frame", "mount", "work", "side", "card", "plate")
# The roof's glass keeps a little of the daylight out.
GLASS = (0.90, 0.92, 0.91)
# Not lit by anything outside themselves, or not there for the light: the lamps' own faces and all glass.
UNLIT = ("strip", "lens", "pane", "window", "joint")


def to_blender(p):
    """The room counts y up, Blender z up."""
    return (p[0], -p[2], p[1])


def add(a, b, k=1.0):
    return tuple(a[i] + b[i] * k for i in range(3))


class Pieces:
    """The room's rows of numbers, by name."""

    def __init__(self, room, baked=()):
        self.room, self.stuffs, self.size = room, room["stuffs"], room["size"]
        self.rows = [
            {"stuff": self.stuffs[r[0]], "live": self.stuffs[r[0]] in LIVE and i not in baked, "hole": r[2], "o": r[3:6], "u": r[6:9], "v": r[9:12], "rect": tuple(r[16:20]) if len(r) > 16 else None}
            for i, r in enumerate(room["pieces"])
        ]


def matte(name, colour, through=None):
    """What throws light back every way alike. Cloth also lets some `through`, as evenly."""
    m = bpy.data.materials.new(name)
    t = m.node_tree
    t.nodes.clear()
    out, face = t.nodes.new("ShaderNodeOutputMaterial"), t.nodes.new("ShaderNodeBsdfDiffuse")
    face.inputs["Color"].default_value = (*colour, 1)
    if through:
        both, cloth = t.nodes.new("ShaderNodeAddShader"), t.nodes.new("ShaderNodeBsdfTranslucent")
        cloth.inputs["Color"].default_value = (*through, 1)
        t.links.new(face.outputs[0], both.inputs[0])
        t.links.new(cloth.outputs[0], both.inputs[1])
        face = both
    t.links.new(face.outputs[0], out.inputs["Surface"])
    return m


def reckon(t, what, a, b=0.0):
    """One sum in the program of a surface or a lamp."""
    node = t.nodes.new("ShaderNodeMath")
    node.operation = what
    for i, v in enumerate((a, b)):
        if isinstance(v, (int, float)):
            node.inputs[i].default_value = v
        else:
            t.links.new(v, node.inputs[i])
    return node.outputs[0]


def mesh_of(pieces, colours, live, through, name=None, among=None, shut=None):
    """Every solid piece in one mesh, or in two: what the browser lights by itself, and all else. An outer edge's sample stands for the half
    of its square that is on the piece; a seam's is shared, so nothing is cut there. A room with mirrors comes in more parts (`Mirrored`):
    `among` says which pieces are in this one, and `shut` which of the plates round the room."""
    size = pieces.size
    lit = [p for p in pieces.rows if p["stuff"] not in UNLIT and p["live"] == live and (among is None or among(p))]
    # Which edges have a neighbour cut from the same sheet: one with the same samples on that edge, facing the same way.
    edges = {}
    for i, p in enumerate(lit):
        if p["rect"]:
            x, y, w, h = p["rect"]
            for key in ((x, y, x, y + h), (x + w - 1, y, x + w - 1, y + h), (x, y, x + w, y), (x, y + h - 1, x + w, y + h - 1)):
                edges[key] = edges.get(key, 0) + 1
    names = sorted({p["stuff"] for p in lit})
    verts, faces, uvs, mats = [], [], [], []

    def face(corners, light, stuff):
        base = len(verts)
        verts.extend(to_blender(c) for c in corners)
        faces.append(tuple(range(base, base + len(corners))))
        uvs.extend((a / size, b / size) for a, b in light)
        mats.append(names.index(stuff))

    for p in lit:
        o, u, v = p["o"], p["u"], p["v"]
        at = lambda s, t: add(add(o, u, s), v, t)
        if p["hole"] >= 0:
            # A disc or a ring, in sixteen parts.
            x, y, w, h = p["rect"] or (0, 0, 1, 1)
            spot = lambda r, a: (0.5 + 0.5 * r * math.cos(a), 0.5 + 0.5 * r * math.sin(a))
            on = lambda s, t: (x + 0.5 + s * (w - 1), y + 0.5 + t * (h - 1))
            turn = [2 * math.pi * k / 16 for k in range(17)]
            for a, b in zip(turn, turn[1:]):
                ring = [spot(p["hole"], a), spot(1, a), spot(1, b), spot(p["hole"], b)] if p["hole"] > 0 else [(0.5, 0.5), spot(1, a), spot(1, b)]
                face([at(*q) for q in ring], [on(*q) for q in ring], p["stuff"])
            continue
        if not p["rect"]:
            face([at(0, 0), at(1, 0), at(1, 1), at(0, 1)], [(0, 0)] * 4, p["stuff"])
            continue
        x, y, w, h = p["rect"]
        joined = [edges[k] > 1 for k in ((x, y, x, y + h), (x + w - 1, y, x + w - 1, y + h), (x, y, x + w, y), (x, y + h - 1, x + w, y + h - 1))]

        def cuts(start, count, low, high):
            """Where the piece is cut along one edge: (share of the edge, place on the sheet of light)."""
            step = 1 / (count - 1)
            made = [(0.0, start + 0.5)] if low else [(0.0, start), (step / 2, start + 1)]
            return made + ([(1.0, start + count - 0.5)] if high else [(1 - step / 2, start + count - 1), (1.0, start + count)])

        S, T = cuts(x, w, joined[0], joined[1]), cuts(y, h, joined[2], joined[3])
        for (s0, a0), (s1, a1) in zip(S, S[1:]):
            for (t0, b0), (t1, b1) in zip(T, T[1:]):
                if s1 - s0 > 1e-9 and t1 - t0 > 1e-9:
                    face([at(s0, t0), at(s1, t0), at(s1, t1), at(s0, t1)], [(a0, b0), (a1, b0), (a1, b1), (a0, b1)], p["stuff"])
    for row in (() if live else pieces.room["shut"]) if shut is None else shut:
        o, u, v = row[0:3], row[3:6], row[6:9]
        base = len(verts)
        verts.extend(to_blender(c) for c in (o, add(o, u), add(add(o, u), v), add(o, v)))
        faces.append(tuple(range(base, base + 4)))
        uvs.extend([(0, 0)] * 4)
        mats.append(len(names))
    me = bpy.data.meshes.new(name or ("live" if live else "room"))
    me.from_pydata(verts, [], faces)
    layer = me.uv_layers.new(name="light")
    layer.data.foreach_set("uv", np.array(uvs, np.float32).ravel())
    for stuff in names:
        me.materials.append(matte(stuff, colours.get(stuff, (0.5, 0.5, 0.5)), through.get(stuff)))
    me.materials.append(matte("shut", (0, 0, 0)))
    me.polygons.foreach_set("material_index", np.array(mats, np.int32))
    me.update()
    room = bpy.data.objects.new(me.name, me)
    bpy.context.scene.collection.objects.link(room)
    return room


def garden_of(rows):
    """What lies outside a room's glass (`src/lib/showroom/outside-pieces.ts`): plain sheets of a colour each. They hide a part of the sky and
    throw light back into the room; no light is worked out for themselves."""
    verts, faces, mats, names = [], [], [], {}
    for r in rows:
        o, u, v = r[3:6], r[6:9], r[9:12]
        base = len(verts)
        verts.extend(to_blender(c) for c in (o, add(o, u), add(add(o, u), v), add(o, v)))
        faces.append(tuple(range(base, base + 4)))
        mats.append(names.setdefault(tuple(r[0:3]), len(names)))
    me = bpy.data.meshes.new("garden")
    me.from_pydata(verts, [], faces)
    for i, colour in enumerate(names):
        me.materials.append(matte(f"outside {i}", colour))
    me.polygons.foreach_set("material_index", np.array(mats, np.int32))
    me.update()
    bpy.context.scene.collection.objects.link(bpy.data.objects.new("garden", me))


# --- Mirrors -------------------------------------------------------------------------------------------------------------------------------


def silver(name, leaves):
    """A mirror without a flaw: what little a real one waves makes no other light of it."""
    m = bpy.data.materials.new(name)
    t = m.node_tree
    t.nodes.clear()
    out, face = t.nodes.new("ShaderNodeOutputMaterial"), t.nodes.new("ShaderNodeBsdfAnisotropic")
    face.inputs["Color"].default_value = (*leaves, 1)
    face.inputs["Roughness"].default_value = 0.0
    t.links.new(face.outputs[0], out.inputs["Surface"])
    return m


def coat(t, least):
    """How much a clear coat on a floor throws back of what comes by so flat: `least` of what comes straight down, nearly all along the floor (`coatOf` in `src/lib/showroom/glsl/mirror.ts`)."""
    way, parts = t.nodes.new("ShaderNodeNewGeometry"), t.nodes.new("ShaderNodeSeparateXYZ")
    t.links.new(way.outputs["Incoming"], parts.inputs[0])
    flat = reckon(t, "SUBTRACT", 1.0, reckon(t, "ABSOLUTE", parts.outputs["Z"]))
    return reckon(t, "ADD", least, reckon(t, "MULTIPLY", 1.0 - least, reckon(t, "POWER", flat, 5.0)))


def polished(name, leaves, least, stone):
    """Stone under a clear coat that mirrors: what the coat does not throw back, the stone does, every way alike."""
    m = silver(name, leaves)
    t = m.node_tree
    out, face = (next(n for n in t.nodes if n.bl_idname == f"ShaderNode{kind}") for kind in ("OutputMaterial", "BsdfAnisotropic"))
    both, body = t.nodes.new("ShaderNodeMixShader"), t.nodes.new("ShaderNodeBsdfDiffuse")
    body.inputs["Color"].default_value = (*stone, 1)
    for i, made in enumerate((coat(t, least), body.outputs[0], face.outputs[0])):
        t.links.new(made, both.inputs[i])
    t.links.new(both.outputs[0], out.inputs["Surface"])
    return m


def unseen(ob, shadows=False):
    """No ray meets it, but those that ask whether a lamp is seen, where it throws shadows."""
    ob.visible_camera = ob.visible_diffuse = ob.visible_glossy = ob.visible_transmission = ob.visible_volume_scatter = False
    ob.visible_shadow = shadows


class Mirrored:
    """A room with a mirror floor, a mirror ceiling or both. A ray that is thrown about by chance finds a wall in a mirror, but never a lamp:
    a lens in it is a point, and all the light such a floor sends up would be missing, or come as sparkle. So each lamp stands there a second
    time as its own mirror image, as far beyond the mirror as it is before it and weaker by what the mirror keeps, and shines through the
    mirror into the room. What stands in its light stands there twice, too: the room as it is, and beyond the mirror the room's own image,
    which nothing but such a lamp's light can see. Between two mirrors the images have images: room upon room, up and down, `FAR` of them.

    What the light does on its way from one wall over the mirror to the next is followed as any other.

    `coated`: the floor is no silver but stone under a clear coat: how much that throws back at least, and how light the stone is, as a share of its colour."""

    FAR = 4

    def __init__(self, pieces, colours, through, mirrors, coated=None):
        room, self.coated = pieces.room, coated
        down = lambda p: p["u"][2] * p["v"][0] - p["u"][0] * p["v"][2] < 0
        highest = lambda p: max(p["o"][1] + s * p["u"][1] + t * p["v"][1] for s in (0, 1) for t in (0, 1))
        self.high = {"floor": 0.0, "ceiling": max(highest(p) for p in pieces.rows if p["stuff"] == "ceiling" and down(p))}
        top, self.leaves = self.high["ceiling"], mirrors
        mine = {"floor": lambda p: p["stuff"] == "floor", "ceiling": lambda p: p["stuff"] == "ceiling" and down(p) and highest(p) > top - 1e-3}
        glass = lambda p: next((k for k in mirrors if mine[k](p)), None)
        over = lambda p: "ceiling" in mirrors and highest(p) > top + 1e-3  # the wells and the glazing: a mirror ceiling ends round them
        # The plates that keep daylight out: under the floor, over the ceiling and round its wells, and behind the walls.
        plates = {"under": [], "beyond": [], "round": []}
        for row in room["shut"]:
            ys = [row[1] + s * row[4] + t * row[7] for s in (0, 1) for t in (0, 1)]
            plates["under" if max(ys) < 0 else "beyond" if min(ys) > top - 1e-3 else "round"].append(row)
        nothing = lambda p: False
        self.parts = {
            "room": mesh_of(pieces, colours, False, through, "room", lambda p: not glass(p) and not over(p), []),
            "over": mesh_of(pieces, colours, False, through, "over", lambda p: not glass(p) and over(p), []),
            "live": mesh_of(pieces, colours, True, through),
            **{name: mesh_of(pieces, colours, False, {}, name, nothing, rows) for name, rows in plates.items()},
        }
        self.dust, self.ghosts, self.lets, self.ways = [], [], {}, {}
        for k, leaves in mirrors.items():
            # The light that falls on the mirror itself is asked for by a thin sheet on it that nothing else meets: the dust on it is seen by that.
            dust = mesh_of(pieces, {}, False, {}, f"dust {k}", lambda p, k=k: glass(p) == k, [])
            dust.location.z = 0.0003 if k == "floor" else -0.0003
            unseen(dust)
            self.dust.append(dust)
            face = bpy.data.objects.new(f"mirror {k}", dust.data.copy())
            face.data.materials.clear()
            body = [c * leaf * coated["stone"] for c, leaf in zip(colours["floor"], leaves)] if coated and k == "floor" else None
            face.data.materials.append(polished("coat", leaves, coated["mirrors"], body) if body else silver(f"silver {k}", leaves))
            face.data.polygons.foreach_set("material_index", np.zeros(len(face.data.polygons), np.int32))
            bpy.context.scene.collection.objects.link(face)
            self.parts[k] = face
        self.real = self.held("the room", self.parts.values())
        beyond = {"floor": ("under",), "ceiling": ("over", "beyond")}
        panes = [r for r in pieces.rows if r["stuff"] == "pane"]
        for k in mirrors:
            # From the room out through this mirror, on through the image of the other one, and so on: which are passed, and where each image of the room lies.
            self.ways[k] = passed = [k] if len(mirrors) == 1 else [k if i % 2 == 0 else other for i in range(self.FAR) for other in mirrors if other != k]
            before = [ob for name, ob in self.parts.items() if name != k and name not in beyond[k]]
            images = []
            for i, mirror in enumerate(passed):
                if mirror == "ceiling":
                    images += [self.lid(r, self.turned(passed[:i])) for r in panes]
                images += [self.image(self.parts[name], self.turned(passed[: i + 1])) for name in ("room", "live", "round")]
            self.ghosts += images
            self.lets[k] = self.held(f"before the {k}", [*before, *images])

    def held(self, name, obs):
        made = bpy.data.collections.new(name)
        for ob in obs:
            made.objects.link(ob)
        return made

    def turned(self, passed):
        """Where a height in the room lies in its image behind these mirrors: (which way up, how far up)."""
        way, off = 1, 0.0
        for k in reversed(passed):
            way, off = -way, 2 * self.high[k] - off
        return way, off

    def image(self, ob, turned):
        """The same part of the room, as it is seen behind some mirrors."""
        made = ob.copy()
        made.name = f"{ob.name} in a mirror"
        made.matrix_world = Matrix.Translation((0, 0, turned[1])) @ Matrix.Scale(turned[0], 4, (0, 0, 1)) @ ob.matrix_world
        bpy.context.scene.collection.objects.link(made)
        unseen(made, True)
        return made

    def lid(self, pane, turned):
        """The opening in a mirror ceiling sends nothing back."""
        o, u, v = ((p[0], 0, p[2]) for p in (pane["o"], pane["u"], pane["v"]))
        o = (o[0], turned[1] + turned[0] * (self.high["ceiling"] + 0.0004), o[2])
        me = bpy.data.meshes.new("lid")
        me.from_pydata([to_blender(c) for c in (o, add(o, u), add(add(o, u), v), add(o, v))], [], [(0, 1, 2, 3)])
        made = bpy.data.objects.new("lid", me)
        bpy.context.scene.collection.objects.link(made)
        unseen(made, True)
        return made

    def lamps(self, room, sun, lamps):
        """The lamps' images, by their kind; and each lamp, real or not, told what stands in its light."""
        found = {group: [] for group in GROUPS}
        for obs in lamps.values():
            for ob in obs:
                ob.visible_glossy = False
                ob.light_linking.blocker_collection = self.real
        for k, i in ((k, i) for k, passed in self.ways.items() for i in range(1, len(passed) + 1)):
            way, off = self.turned(self.ways[k][:i])
            leaves = np.prod([self.leaves[mirror] for mirror in self.ways[k][:i]], 0)
            floors = self.ways[k][:i].count("floor") if self.coated else 0
            over = lambda p: [p[0], off + way * p[1], p[2]]
            turn = lambda w: [w[0], way * w[1], w[2]]
            twin = {
                "spots": [[*over(r[0:3]), *turn(r[3:6]), *turn(r[6:9]), *r[9:]] for r in room["spots"]],
                "strips": [[*over(r[0:3]), *turn(r[3:6]), r[6], *turn(r[7:10]), *r[10:]] for r in room["strips"]],
            }
            for group, obs in lamps_of(twin, (sun[0], -sun[1])).items():
                for ob in obs:
                    if group == "sun" and (k, i) != ("floor", 1):
                        # The sun comes up from a mirror floor. It shines down past a ceiling, not up at it.
                        bpy.data.objects.remove(ob)
                        continue
                    ob.data.color = leaves
                    if floors:
                        weaker(ob, lambda t: reckon(t, "POWER", coat(t, self.coated["mirrors"]), floors))
                    ob.visible_glossy = False
                    # A ray thrown by chance ends at the mirror and can never find the image behind it: it is always asked for.
                    ob.data.cycles.use_multiple_importance_sampling = False
                    ob.light_linking.blocker_collection = self.lets[k]
                    found[group].append(ob)
        return found


def weaker(ob, by):
    """The same lamp, and of its light only such a share each way as `by` reckons in its program."""
    light = ob.data
    light.use_nodes = True
    t = light.node_tree
    strength = next(n for n in t.nodes if n.type == "EMISSION").inputs["Strength"]
    was = strength.links[0].from_socket if strength.links else strength.default_value
    t.links.new(reckon(t, "MULTIPLY", was, by(t)), strength)


def lamp(name, kind, at, way, **more):
    light = bpy.data.lights.new(name, kind)
    for key, value in more.items():
        setattr(light, key, value)
    ob = bpy.data.objects.new(name, light)
    ob.location = to_blender(at)
    ob.rotation_euler = Vector(to_blender(way)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(ob)
    return ob


def strip(name, at, half, wide, way, watts, spread=math.pi):
    """A lit strip: a rectangle as long as it runs, shining one way."""
    x, z = Vector(to_blender(half)), -Vector(to_blender(way)).normalized()
    length = 2 * x.length
    x.normalize()
    y = z.cross(x)
    ob = lamp(name, "AREA", at, way, shape="RECTANGLE", size=length, size_y=wide, energy=watts * length, spread=spread)
    ob.rotation_euler = Matrix((x, y, z)).transposed().to_euler()
    return ob


def spot(name, at, aim, side, wide, power):
    """A spot with the beam of a real one: brightest where it points, half that `wide` to each side and up, soft beyond, and a little spilt
    all round (`beam` in `solid.ts`)."""
    # A ball that gives so many watts sends each way its share of the whole round, and a surface sends back what falls on it over half a round.
    z, x = -Vector(to_blender(aim)).normalized(), Vector(to_blender(side)).normalized()
    ob = lamp(name, "POINT", at, aim, energy=power * 4 * math.pi**2, shadow_soft_size=SPOT_SIZE)
    ob.rotation_euler = Matrix((x, z.cross(x), z)).transposed().to_euler()
    light = ob.data
    light.use_nodes = True
    t = light.node_tree
    t.nodes.clear()
    out, shine, place, parts = (t.nodes.new(f"ShaderNode{kind}") for kind in ("OutputLight", "Emission", "TexCoord", "SeparateXYZ"))
    t.links.new(place.outputs["Normal"], parts.inputs[0])
    ahead = reckon(t, "MAXIMUM", reckon(t, "MULTIPLY", parts.outputs["Z"], -1.0), 1e-3)
    off = [reckon(t, "DIVIDE", reckon(t, "DIVIDE", parts.outputs[axis], ahead), wide[i]) for i, axis in enumerate("XY")]
    far = reckon(t, "ADD", reckon(t, "MULTIPLY", off[0], off[0]), reckon(t, "MULTIPLY", off[1], off[1]))
    much = reckon(t, "DIVIDE", 1.0, reckon(t, "ADD", reckon(t, "POWER", far, FALLS), 1.0))
    t.links.new(reckon(t, "ADD", much, reckon(t, "MULTIPLY", reckon(t, "POWER", ahead, 4.0), SPILL)), shine.inputs["Strength"])
    t.links.new(shine.outputs[0], out.inputs[0])
    return ob


def lamps_of(room, sun):
    """Each kind of light with its lamps, all burning white."""
    made = {group: [] for group in GROUPS}
    for i, r in enumerate(room["spots"]):
        made["spots"].append(spot(f"spot {i}", r[0:3], r[3:6], r[6:9], r[9:11], r[11]))
    for i, r in enumerate(room["strips"]):
        group = "halo" if r[12] else "strips"
        made[group].append(strip(f"{group} {i}", r[0:3], r[3:6], r[6], r[7:10], r[11] * (HALO_WATTS if r[12] else STRIP_WATTS), r[10]))
    turn, up = sun
    toward = (math.sin(turn) * math.cos(up), math.sin(up), -math.cos(turn) * math.cos(up))
    made["sun"].append(lamp("sun", "SUN", (0, 9, 0), tuple(-c for c in toward), energy=SUN, angle=math.radians(0.53)))
    return made


def sky_over(room, sun):
    """A photographed sky (Poly Haven, CC0) with its sun taken out, turned so the bright of it stands where the room's sun does; let in by the glass alone."""
    world = bpy.data.worlds.new("sky")
    bpy.context.scene.world = world
    t = world.node_tree
    back = next(n for n in t.nodes if n.type == "BACKGROUND")
    picture, turned, place = t.nodes.new("ShaderNodeTexEnvironment"), t.nodes.new("ShaderNodeMapping"), t.nodes.new("ShaderNodeTexCoord")
    picture.image = bpy.data.images.load(os.path.join(HERE, "sky.hdr"))
    turned.inputs["Rotation"].default_value = (0, 0, 2.545 - math.atan2(math.cos(sun[0]), math.sin(sun[0])))
    t.links.new(place.outputs["Generated"], turned.inputs["Vector"])
    t.links.new(turned.outputs["Vector"], picture.inputs["Vector"])
    t.links.new(picture.outputs["Color"], back.inputs["Color"])
    back.inputs["Strength"].default_value = 0.0
    # Where the sky can be seen from: it is looked for there and nowhere else.
    for r in room["pieces"]:
        name = room["stuffs"][r[0]]
        if name not in ("pane", "window"):
            continue
        o, u, v = r[3:6], r[6:9], r[9:12]
        inwards = (0, -1, 0) if name == "pane" else tuple(Vector(u).cross(Vector(v)).normalized())
        middle = add(add(add(o, u, 0.5), v, 0.5), inwards, -0.02)
        half = tuple(c / 2 for c in u)
        door = strip("door for the sky", middle, half, math.sqrt(sum(c * c for c in v)), inwards, 1.0)
        door.data.cycles.is_portal = True
    return back


def cycles(device, samples, bounces):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    c = scene.cycles
    c.samples = samples
    c.use_adaptive_sampling = False
    c.use_denoising = False
    c.max_bounces = c.diffuse_bounces = bounces
    c.sample_clamp_indirect = 12
    c.caustics_reflective = c.caustics_refractive = False
    c.device = "CPU"
    if device != "CPU":
        prefs = bpy.context.preferences.addons["cycles"].preferences
        for kind in ("OPTIX", "CUDA"):
            try:
                prefs.compute_device_type = kind
                prefs.get_devices()
            except TypeError:
                continue
            cards = [d for d in prefs.devices if d.type == kind]
            if cards:
                for d in prefs.devices:
                    d.use = d.type == kind
                c.device = "GPU"
                return f"{kind} on {cards[0].name}"
        raise RuntimeError("No graphics card was found.")
    return "CPU"


# --- What was traced, cleaned -------------------------------------------------------------------------------------------------------------


def masks(pieces):
    """Which samples are on a piece, which sheet of the room each belongs to, and which to trust: not one that something lies on."""
    size = pieces.size
    ids = np.zeros((size, size), np.int32)
    covered = np.zeros((size, size), bool)
    parent = list(range(len(pieces.rows) + 1))

    def root(i):
        while parent[i] != i:
            i = parent[i]
        return i

    touches = [np.array(r, np.float64).reshape(3, 3) for r in pieces.room["touches"]]
    for i, p in enumerate(pieces.rows, 1):
        if not p["rect"]:
            continue
        x, y, w, h = p["rect"]
        part = ids[y : y + h, x : x + w]
        for other in np.unique(part[part > 0]):
            parent[root(int(other))] = root(i)
        if p["hole"] >= 0:
            s, t = np.meshgrid(np.linspace(-1, 1, w), np.linspace(-1, 1, h))
            r = np.hypot(s, t)
            part[(r <= 1.0) & (r >= p["hole"])] = i
            continue
        part[:] = i
        o, u, v = (np.array(p[k], np.float64) for k in "ouv")
        n = np.cross(u, v)
        n /= np.linalg.norm(n)
        for to, tu, tv in touches:
            tn = np.cross(tu, tv)
            if abs(np.dot(tn / np.linalg.norm(tn), n)) < 0.999 or abs(np.dot(to - o, n)) > 0.002:
                continue
            s, t = np.meshgrid(np.linspace(0, 1, w), np.linspace(0, 1, h))
            at = o + s[..., None] * u + t[..., None] * v - to
            a, b = (at @ tu) / (tu @ tu), (at @ tv) / (tv @ tv)
            # A sample whose square reaches under the thing is not to be trusted either.
            ea, eb = (0.5 * max(np.linalg.norm(u) / (w - 1), np.linalg.norm(v) / (h - 1)) / np.linalg.norm(k) for k in (tu, tv))
            covered[y : y + h, x : x + w] |= (a > -ea) & (a < 1 + ea) & (b > -eb) & (b < 1 + eb)
    look = np.array([root(i) for i in range(len(parent))])
    return look[ids], covered


def filled(a, known):
    """Spreads what is known into what is not, from coarse to fine."""
    if known.all() or a.shape[0] <= 2:
        return np.where(known[..., None], a, a[known].mean(0) if known.any() else 1e-4)
    h = a.shape[0] // 2
    w = known.astype(np.float32)
    total = (a * w[..., None]).reshape(h, 2, h, 2, 3).sum((1, 3))
    count = w.reshape(h, 2, h, 2).sum((1, 3))
    coarse = filled(total / np.maximum(count, 1e-6)[..., None], count > 0)
    return np.where(known[..., None], a, np.repeat(np.repeat(coarse, 2, 0), 2, 1))


def grown(a, ids, known, steps=24):
    """Fills the samples of a sheet that are not to be trusted from those beside them on the same sheet."""
    a, known = a.copy(), known.copy()
    wanted = (ids > 0) & ~known
    for _ in range(steps):
        if not wanted.any():
            break
        total, count = np.zeros_like(a), np.zeros(known.shape, np.float32)
        for move in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            good = np.roll(known, move, (0, 1)) & (np.roll(ids, move, (0, 1)) == ids)
            total += np.roll(a, move, (0, 1)) * good[..., None]
            count += good
        new = wanted & (count > 0)
        a[new] = total[new] / count[new][:, None]
        known |= new
        wanted &= ~new
    return a, known


def beyond(a, known, aside=5):
    """Light for where there is none, past a sheet's edges and in its holes: what lies as far on the other side of the nearest edge, taken a
    few samples beside, at random. Stretched or truly mirrored the grain makes a pattern, and a pattern is what the cleaner keeps."""
    a, blank, known, axis = a.copy(), ~known, known.copy(), 1
    while not known.all():
        n = a.shape[axis]
        where = np.arange(n) if axis else np.arange(n)[:, None]
        before = np.maximum.accumulate(np.where(known, where, -1), axis)
        after = np.flip(np.minimum.accumulate(np.flip(np.where(known, where, 2 * n), axis), axis), axis)
        back = (before >= 0) & ((where - before <= after - where) | (after >= n))
        pick = np.where(back, 2 * before + 1 - where, 2 * after - 1 - where)
        inside = (pick >= 0) & (pick < n)
        pick = np.where(inside, pick, 0)
        found = ~known & inside & np.take_along_axis(known, pick, axis)
        a[found] = np.take_along_axis(a, pick[..., None], axis)[found]
        known |= found
        axis = 1 - axis
    chance, at = np.random.default_rng(5), np.nonzero(blank)
    a[at] = a[tuple(np.clip(i + chance.integers(-aside, aside + 1, i.size), 0, n - 1) for i, n in zip(at, blank.shape))]
    return a


def sheets_of(ids):
    """Every sheet of the room by itself: where its samples start on the sheet of light, and how many there are each way."""
    order = np.argsort(ids, axis=None, kind="stable")
    held = ids.ravel()[order]
    starts = np.flatnonzero(np.diff(held, prepend=-1))
    made = []
    for at, end in zip(starts, [*starts[1:], ids.size]):
        if held[at] > 0:
            ys, xs = np.unravel_index(order[at:end], ids.shape)
            made.append((int(xs.min()), int(ys.min()), int(xs.max() - xs.min()) + 1, int(ys.max() - ys.min()) + 1))
    return made


def trusted(ids, covered, sheets):
    """The samples the cleaning goes by: not those something lies on, unless a sheet has nearly no others."""
    known = (ids > 0) & ~covered
    for x, y, w, h in sheets:
        part = np.s_[y : y + h, x : x + w]
        if known[part].sum() < 0.1 * (ids[part] > 0).sum():
            known[part] = ids[part] > 0
    return known


def slender(w, h, most):
    """Whether a sheet is long and no more samples wide than that."""
    return min(w, h) <= most and max(w, h) >= 4 * min(w, h)


class Cleaner:
    """Intel's Open Image Denoise, as it comes with Blender. Every sheet of the room is laid out by itself for it, and its own light goes on
    past its edges: the cleaner takes a sheet that ends for one that turns dark, and drew a dark line round every wall."""

    MARGIN = 12  # samples past a sheet's edges
    NARROW = 4  # a slender sheet no wider than this has too little for it to go by, and is only smoothed along itself (`combed`)

    def __init__(self, known, sheets):
        # Beside the package itself, some folders over the module that names itself `bpy`.
        libs = next(str(up / "lib") for up in Path(bpy.__file__).parents if (up / "lib").is_dir() and list((up / "lib").glob("libOpenImageDenoise.so*")))
        for name in sorted(glob.glob(libs + "/libOpenImageDenoise_core.so*")):
            ctypes.CDLL(name, ctypes.RTLD_GLOBAL)
        self.o = o = ctypes.CDLL(sorted(glob.glob(libs + "/libOpenImageDenoise.so*"))[0])
        V, C, S = ctypes.c_void_p, ctypes.c_char_p, ctypes.c_size_t
        o.oidnNewDevice.restype = o.oidnNewFilter.restype = o.oidnNewSharedBuffer.restype = V
        o.oidnNewDevice.argtypes, o.oidnCommitDevice.argtypes = [ctypes.c_int], [V]
        o.oidnNewFilter.argtypes, o.oidnNewSharedBuffer.argtypes = [V, C], [V, V, S]
        o.oidnSetFilterImage.argtypes = [V, C, V, ctypes.c_int, S, S, S, S, S]
        o.oidnSetFilterBool.argtypes = [V, C, ctypes.c_bool]
        o.oidnCommitFilter.argtypes = o.oidnExecuteFilter.argtypes = o.oidnReleaseFilter.argtypes = o.oidnReleaseBuffer.argtypes = [V]
        o.oidnGetDeviceError.argtypes, o.oidnGetDeviceError.restype = [V, ctypes.POINTER(C)], ctypes.c_int
        self.device = o.oidnNewDevice(1)
        o.oidnCommitDevice(self.device)
        self.lay(known, sheets)

    def lay(self, known, sheets):
        """Where each sheet goes on the picture the cleaner is given: rows of them, the tallest first."""
        self.known, m, self.sheets = known, self.MARGIN, []
        wide, x, y, high = known.shape[1] + 2 * m, 0, 0, 0
        for sheet in sorted(sheets, key=lambda s: (-s[3], -s[2])):
            w, h = sheet[2] + 2 * m, sheet[3] + 2 * m
            if slender(*sheet[2:], self.NARROW):
                continue
            if x + w > wide:
                x, y, high = 0, y + high, 0
            self.sheets.append((*sheet, x, y))
            x, high = x + w, max(high, h)
        self.shape = (y + high, wide, 3)
        # Each sheet is told as a grey of its own, so light is never smeared from one into the next. As a colour it tinted what came out by up to
        # two hundredths: two white walls met in a corner as pink and green.
        shades = np.random.default_rng(3).random(len(self.sheets)).astype(np.float32)
        self.guide = np.zeros(self.shape, np.float32)
        for (_, _, w, h, x, y), shade in zip(self.sheets, shades):
            self.guide[y : y + h + 2 * m, x : x + w + 2 * m] = shade

    def __call__(self, a):
        m, given = self.MARGIN, np.zeros(self.shape, np.float32)
        for x, y, w, h, to_x, to_y in self.sheets:
            part, known = np.pad(a[y : y + h, x : x + w], ((m, m), (m, m), (0, 0))), np.pad(self.known[y : y + h, x : x + w], m)
            given[to_y : to_y + h + 2 * m, to_x : to_x + w + 2 * m] = beyond(part, known)
        cleaned, out = self.clean(given), np.zeros_like(a, np.float32)
        for x, y, w, h, to_x, to_y in self.sheets:
            part, known = cleaned[to_y + m : to_y + m + h, to_x + m : to_x + m + w], self.known[y : y + h, x : x + w]
            # Taken as a whole a sheet keeps the light, and the colour, it was traced with.
            was, now = (one[known].mean(0) for one in (a[y : y + h, x : x + w], part))
            out[y : y + h, x : x + w] = part * np.clip(was / np.maximum(now, 1e-6), 0.95, 1.05)
        return np.where(self.known[..., None], out, 0)

    def clean(self, a):
        o = self.o
        out = np.zeros_like(a)
        h, w, _ = a.shape
        f = o.oidnNewFilter(self.device, b"RT")
        held = []
        for name, picture in ((b"color", a), (b"albedo", self.guide), (b"output", out)):
            held.append(o.oidnNewSharedBuffer(self.device, picture.ctypes.data, picture.nbytes))
            o.oidnSetFilterImage(f, name, held[-1], 3, w, h, 0, 0, 0)
        o.oidnSetFilterBool(f, b"hdr", True)
        o.oidnSetFilterBool(f, b"cleanAux", True)
        o.oidnCommitFilter(f)
        o.oidnExecuteFilter(f)
        why = ctypes.c_char_p()
        if o.oidnGetDeviceError(self.device, ctypes.byref(why)):
            raise RuntimeError(f"The light could not be cleaned: {why.value}")
        o.oidnReleaseFilter(f)
        for one in held:
            o.oidnReleaseBuffer(one)
        return out


def smooth(a, wide):
    """Along the first way of a sheet, by its neighbours that near."""
    n = a.shape[0]
    d = np.arange(n)[:, None] - np.arange(n)[None, :]
    w = np.exp(-0.5 * (d / wide) ** 2).astype(np.float32)
    return np.einsum("ij,j...->i...", w / w.sum(1, keepdims=True), a)


def steadied(found):
    """A narrow sheet's strength along itself: taken over a long stretch where a short one differs from it by no more than the grain would
    have it, or the grain would stay as blotches; and as fine as it was where the light really changes, as beside a lamp."""
    one = found.mean(2)
    near, far = smooth(one, 2.0), smooth(one, 8.0)
    step = np.diff(one, axis=0, prepend=one[:1]) ** 2 / 2
    grain = np.sqrt(smooth(step, 8.0) / 7.1)  # what is left of it in the short stretch, which is about seven samples
    differs = np.abs(near - far) / (grain + 1e-7)
    return far + (near - far) * np.clip((differs - 1.5) / 1.5, 0, 1)


def combed(raw, clean, sheets, known):
    """Long and narrow sheets, such as an oak slat or the front of a ledge: too narrow for the cleaner to tell grain from light, so they are
    smoothed along themselves. The light's colour changes far more slowly than its strength and is taken over a longer way."""
    out = clean.copy()
    for x, y, w, h in sheets:
        if not slender(w, h, 12) or not known[y : y + h, x : x + w].all():
            continue
        cut = lambda a: a[y : y + h, x : x + w].swapaxes(0, 1) if w > h else a[y : y + h, x : x + w]
        found = cut(raw)
        strength = steadied(found)[..., None] if slender(w, h, Cleaner.NARROW) else cut(clean).mean(2, keepdims=True)
        colour = smooth(found.mean(1, keepdims=True), 10.0) + 1e-7
        cut(out)[...] = strength * colour / colour.mean(2, keepdims=True)
    return out


def cleaned(raw, ids, known, sheets, cleaner):
    """The light as it was traced, without its grain. What something lies on is made up last, from what is beside it: made up first, its
    grain ran on under there in streaks, the cleaner took them for light, and a bare ceiling had clouds and every label a smudge."""
    raw = np.clip(raw, 0, 60000)
    clean, _ = grown(np.clip(cleaner(raw), 0, 60000), ids, known)
    return combed(grown(raw, ids, known)[0], clean, sheets, ids > 0)


def trace(job, device="CPU", samples=64, bounces=12, groups=GROUPS, say=print):
    """Every kind of light on the whole room: {kind: (size, size, 3) light, rows from the bottom up}, and how long each part took."""
    started = time.time()
    room, sun = job["room"], job.get("sun", (2.35, 0.8345))
    pieces = Pieces(room, frozenset(job.get("baked", ())))
    size = pieces.size
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mirrored = Mirrored(pieces, job["colours"], job.get("through", {}), job["mirrors"], job.get("coated")) if job.get("mirrors") else None
    if mirrored:
        live, rest = mirrored.parts["live"], [mirrored.parts["room"], mirrored.parts["over"], *mirrored.dust]
        rest = [ob for ob in rest if len(ob.data.polygons) > 0]
    else:
        room_, live = (mesh_of(pieces, job["colours"], part, job.get("through", {})) for part in (False, True))
        rest = [room_]
    if job.get("outside"):
        garden_of(job["outside"])
    lamps, back = lamps_of(room, sun), sky_over(room, sun)
    images = mirrored.lamps(room, sun, lamps) if mirrored else {}
    where = cycles(device, samples, bounces)
    if mirrored:
        # A mirror passes on what it is shown, however often the light was thrown about before, and as sharp as it came.
        c = bpy.context.scene.cycles
        c.caustics_reflective, c.glossy_bounces, c.blur_glossy = True, bounces, 0.0
    picture = bpy.data.images.new("light", size, size, alpha=False, float_buffer=True)
    picture.colorspace_settings.name = "Non-Color"
    for m in (*(m for ob in rest for m in ob.data.materials), *live.data.materials):
        node = m.node_tree.nodes.new("ShaderNodeTexImage")
        node.image = picture
        m.node_tree.nodes.active = node

    def fall(on, straight, clear):
        """The light that falls on these parts of the room, onto the sheet. `straight`: with what comes straight from the lamps, or that alone (`only`)."""
        for ob in (*rest, live):
            ob.select_set(ob in on)
        bpy.context.view_layer.objects.active = on[0]
        bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT"} if straight == "only" else {"DIRECT", "INDIRECT"} if straight else {"INDIRECT"}, margin=0, use_clear=clear)

    def shine(kind, real=True):
        """Puts out every lamp but those of a kind, or all but their images."""
        for name, all_of in lamps.items():
            for one in all_of:
                one.hide_render = name != kind or not real
        for name, all_of in images.items():
            for one in all_of:
                one.hide_render = name != kind
        # The sky comes past a mirror ceiling as past any other: the room's image over it is there for the lamps alone.
        for ghost in mirrored.ghosts if mirrored else ():
            ghost.hide_render = kind == "sky"

    def fallen():
        raw = np.empty(size * size * 4, np.float32)
        picture.pixels.foreach_get(raw)
        return raw.reshape(size, size, 4)[:, :, :3]

    ids, covered = masks(pieces)
    sheets = sheets_of(ids)
    known = trusted(ids, covered, sheets)
    cleaner = Cleaner(known, sheets)
    took, light = {"building": time.time() - started}, {}
    say(f"room built in {took['building']:.1f} s, traced by {where}")
    for group in groups:
        t = time.time()
        shine(group)
        back.inputs["Strength"].default_value = SKY if group == "sky" else 0.0
        if group == "spots":
            fall(rest, True, True)
            fall([live], False, False)
        else:
            fall([*rest, live], group != "sun", True)
        raw = fallen()
        if group == "spots" and mirrored:
            # The browser works out what a spot shines straight on, but not what it shines on by way of a mirror.
            shine(group, False)
            fall([live], "only", True)
            raw = raw + fallen()
        if group in ("sky", "sun"):
            raw = raw * np.array(GLASS, np.float32)
        light[group] = cleaned(raw, ids, known, sheets, cleaner)
        took[group] = time.time() - t
        say(f"{group}: {took[group]:.1f} s, mean {light[group][ids > 0].mean():.4f}, most {light[group].max():.2f}")
    return light, ids, took, where


def felt(room, light):
    """How much of each kind of light falls on the middle of a work, taken over all of them: the browser sets its camera by it."""
    works = [row for row in room["pieces"] if room["stuffs"][row[0]] == "work" and len(row) > 16]
    if not works:
        return {}
    middles = [(int(y + h / 3), int(y + h - h / 3) + 1, int(x + w / 3), int(x + w - w / 3) + 1) for x, y, w, h in (row[16:20] for row in works)]
    return {group: [round(float(v), 4) for v in np.mean([a[y0:y1, x0:x1].reshape(-1, 3).mean(0) for y0, y1, x0, x1 in middles], 0)] for group, a in light.items()}


if __name__ == "__main__":
    import sys

    source, out, samples, device, only = (sys.argv[1:] + ["", "", "32", "CPU", ""])[:5] if len(sys.argv) < 6 else sys.argv[1:6]
    with open(source) as f:
        job = json.load(f)
    light, ids, took, where = trace(job, device, int(samples), groups=tuple(only.split(",")) if only else GROUPS)
    os.makedirs(out, exist_ok=True)
    np.save(out + "/ids.npy", ids)
    for group, a in light.items():
        np.save(f"{out}/{group}.npy", a.astype(np.float16))
    with open(out + "/took.json", "w") as f:
        json.dump({"took": took, "where": where, "felt": felt(job["room"], light)}, f)
