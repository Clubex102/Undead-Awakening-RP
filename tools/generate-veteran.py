#!/usr/bin/env python3
"""Modelo provisional del veterano y todo lo que se ve de sus ataques.

    python3 tools/generate-veteran.py

El veterano usa por ahora el cuerpo del soldado caido (geometry.fallen_swordman) con sus
armas. Para poner el modelo definitivo basta con cambiar geometry.udaw_veteran y su
textura, respetando estos huesos y puntos de giro, que son los que mueven las animaciones:

    root > body > head, rightArm, leftArm, rightLeg, leftLeg
    rightArm > blade (sable), pole (estandarte en la mano)
    leftArm  > blade2 (segunda hoja)
    body     > back (espadas a la espalda), flag (estandarte a la espalda)

Los efectos son una sola entidad, udaw:veteran_fx, con una forma por cada udaw:shape.
"""
import json, math
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "textures/entity"
dump = lambda path, data: (ROOT / path).write_text(json.dumps(data, indent=1) + "\n")

# ───────── Modelo provisional ─────────
soldier = next(g for g in json.loads((ROOT / "models/entity/fallen_soldier.geo.json").read_text())["minecraft:geometry"] if g["description"]["identifier"] == "geometry.fallen_swordman")
part = {b["name"]: b for b in soldier["bones"]}
atlas = Image.new("RGBA", (128, 192))
atlas.paste(Image.open(ENT / "fallen_swordman.png").convert("RGBA"), (0, 0))
atlas.paste(Image.open(ROOT / "tools/veteran-weapons.png").convert("RGBA"), (0, 128))
atlas.save(ENT / "veteran.png")

def uv(x, y, w, h): return {"uv": [x, 128 + y], "uv_size": [w, h]}
def shift(cubes, dx): return [{**c, "origin": [c["origin"][0] + dx, *c["origin"][1:]]} for c in cubes]
def sabre(x): return {"origin": [x, 9.5, -26], "size": [0, 7, 30], "uv": {"east": uv(0, 0, 30, 7), "west": uv(30, 0, -30, 7)}}
def standard(x, y, z, cloth):
    """El asta (39 de alto en la mano, 29 a la espalda), el pano y el travesano."""
    tall = 39 if cloth > 0 and z < 0 else 29
    top = y + tall
    return [
        {"origin": [x - .6, y, z], "size": [1.2, tall, 1.2], "uv": {"north": uv(32, 7, 2, 29), "south": uv(34, 7, 2, 29), "east": uv(36, 7, 2, 29), "west": uv(38, 7, 2, 29), "up": uv(40, 7, 2, 2), "down": uv(42, 7, 2, 2)}},
        {"origin": [x - 5, top - 15, z + 1.4], "size": [10, 14, 0], "uv": {"north": uv(46, 0, 10, 14), "south": uv(66, 0, -10, 14)}},
        {"origin": [x - 5.5, top - 1.4, z + .2], "size": [11, 1, 1], "uv": {"north": uv(46, 16, 11, 1), "south": uv(57, 16, 11, 1), "east": uv(68, 16, 1, 1), "west": uv(69, 16, 1, 1), "up": uv(70, 16, 11, 1), "down": uv(81, 16, 11, 1)}}]
def crossed(z, turn, u): return {"origin": [-4, 6, z], "size": [8, 24, 0], "pivot": [0, 19, z], "rotation": [0, 0, turn], "uv": {"north": uv(u, 8, 8, 24), "south": uv(u + 16, 8, -8, 24)}}

bones = [
    {"name": "root", "pivot": [0, 0, 0]},
    {"name": "body", "parent": "root", "pivot": [0, 24, 0], "cubes": part["body"]["cubes"]},
    {"name": "head", "parent": "body", "pivot": [0, 24, 0], "cubes": part["head"]["cubes"]},
    {**part["helmet"], "parent": "head"}, {**part["nose"], "parent": "head"},
    {"name": "rightArm", "parent": "body", "pivot": [-5, 22, 0], "cubes": shift(part["left_arm"]["cubes"], 0)},
    {"name": "leftArm", "parent": "body", "pivot": [5, 22, 0], "cubes": shift(part["right_arm"]["cubes"], 0)},
    {"name": "rightLeg", "parent": "body", "pivot": [-2, 12, 0], "cubes": part["left_leg"]["cubes"]},
    {"name": "leftLeg", "parent": "body", "pivot": [2, 12, 0], "cubes": part["right_leg"]["cubes"]},
    {"name": "blade", "parent": "rightArm", "pivot": [-6, 13, 0], "cubes": [sabre(-6)]},
    {"name": "blade2", "parent": "leftArm", "pivot": [6, 13, 0], "cubes": [sabre(6)]},
    {"name": "pole", "parent": "rightArm", "pivot": [-6, 13, 0], "cubes": standard(-6, -5, -.6, 1)},
    {"name": "back", "parent": "body", "pivot": [0, 20, 3.6], "cubes": [crossed(3.8, 38, 0), crossed(4.1, -38, 16)]},
    {"name": "flag", "parent": "body", "pivot": [0, 20, 4], "cubes": standard(0, 13, 4.4, 0)}]
def geometry(name, w, h, bones, width=5, height=5, up=2):
    return {"description": {"identifier": f"geometry.{name}", "texture_width": w, "texture_height": h, "visible_bounds_width": width, "visible_bounds_height": height, "visible_bounds_offset": [0, up, 0]}, "bones": bones}
dump("models/entity/veteran.geo.json", {"format_version": "1.12.0", "minecraft:geometry": [geometry("udaw_veteran", 128, 192, bones)]})

# ───────── Marcas y cortes: un atlas por color ─────────
T = 128                                                  # cada dibujo ocupa 128 x 128
CELLS = ["fan120", "fan120_in", "fan180", "fan180_in", "donut", "donut_in", "disc", "disc_in", "ring", "slash", "crescent", "line", "line_in", "wall"]
CELL = {n: (i % 4 * T, i // 4 * T) for i, n in enumerate(CELLS)}
HOLE = 2 / 4.9                                           # el hueco seguro del molinete
def paint(name, x, y):
    """Opacidad de un pixel; el dibujo mira hacia arriba."""
    dx, dy = x - T / 2 + .5, T / 2 - y - .5
    r, a = math.hypot(dx, dy) / (T / 2), abs(math.degrees(math.atan2(dx, dy)))
    edge = 3.2 / T * 2
    grain = 1 if (x // 4 + y // 4) % 2 else .82           # tramado de pixel
    kind, inner = name.replace("_in", ""), name.endswith("_in")
    if kind in ("fan120", "fan180", "donut", "disc"):
        half = {"fan120": 60, "fan180": 90}.get(kind, 180)
        low = HOLE if kind == "donut" else 0
        if r > 1 or r < low or a > half: return 0
        if inner: return .34 * grain
        side = min(r * math.sin(math.radians(half - a)) if half < 180 and half - a < 90 else 9, 1 - r, r - low if low else 9)
        return .95 if side < edge else .2 * grain
    if kind == "ring": return .95 if .955 < r <= 1 else .4 * (r - .86) / .095 if .86 < r <= 1 else 0
    if kind == "slash":                                  # medio aro que se afina hacia las puntas
        w = .30 * math.cos(math.radians(min(90, a))) ** .6
        return 0 if r > 1 or a > 90 or r < 1 - w else (.95 if r > 1 - w * .45 else .55 * grain)
    if kind == "crescent":
        q = math.hypot(dx, dy + T * .24) / (T / 2)
        if r > 1 or q < .86 or dy < -T * .08: return 0
        return 1 if r > .9 or q > 1.12 else .72 * grain
    if kind == "line": return .95 if min(x, T - 1 - x) < T * .055 else .2 * grain
    if kind == "line_in": return .34 * grain
    if kind == "wall": return .75 * (y / T) ** 1.5 * grain
    return 0
shades = {n: [[paint(n, x, y) for x in range(T)] for y in range(T)] for n in CELLS}
for key, (r, g, b) in {"w": (255, 255, 255), "g": (53, 229, 143), "a": (255, 176, 46)}.items():
    sheet = Image.new("RGBA", (512, 512)); px = sheet.load()
    for n, (ox, oy) in CELL.items():
        for y, row in enumerate(shades[n]):
            for x, v in enumerate(row):
                if v > 0:
                    k = .35 if v >= .9 else 0              # los bordes, mas claros
                    px[ox + x, oy + y] = (*[round(c + (255 - c) * k) for c in (r, g, b)], round(255 * v))
    sheet.save(ENT / f"veteran_fx_{key}.png", optimize=True)

# Piedra y estandarte
solid = Image.new("RGBA", (128, 64)); px = solid.load()
for y in range(16):
    for x in range(16):
        n = (x * 7 + y * 13 + x * y * 3) % 11
        mortar = y % 8 == 7 or (x + (y // 8) * 8) % 16 == 15
        px[x, y] = (26, 24, 30, 255) if mortar else ((60, 56, 68, 255) if n < 5 else (48, 44, 55, 255) if n < 9 else (74, 70, 84, 255))
solid.paste(Image.open(ROOT / "tools/veteran-weapons.png").convert("RGBA").crop((0, 0, 128, 36)), (0, 20))
solid.save(ENT / "veteran_fx_solid.png")

# Ecos: los soldados caidos, hechos de luz verde
for i, src in enumerate(("fallen_swordman", "fallen_pikeman")):
    im = Image.open(ENT / f"{src}.png").convert("RGBA"); px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a: v = (r * .3 + g * .59 + b * .11) / 255; px[x, y] = (round(20 + 90 * v), round(110 + 145 * v), round(75 + 120 * v), 165)
    im.save(ENT / f"veteran_echo{i}.png")

# ───────── Formas de udaw:veteran_fx (en bloques: 16 pixeles) ─────────
def cell(n, w=T, h=T): x, y = CELL[n]; return {"uv": [x, y], "uv_size": [w, h]}
def plate(n, origin, size=(16, 16), z=0):
    """Un cartel de pie. Tumbado con [90, 0, 0], lo de arriba queda hacia delante."""
    return {"origin": [*origin, z], "size": [*size, 0], "uv": {"north": cell(n), "south": {"uv": [CELL[n][0] + T, CELL[n][1]], "uv_size": [-T, T]}}}
LAY = [90, 0, 0]
def ground(name, cubes_edge, cubes_in, width=24):
    return geometry(name, 512, 512, [
        {"name": "mark", "pivot": [0, 0, 0]},
        {"name": "edge", "parent": "mark", "pivot": [0, 0, 0], "rotation": LAY, "cubes": cubes_edge},
        {"name": "grow", "parent": "mark", "pivot": [0, 0, 0], "rotation": LAY, "cubes": cubes_in}], width, 4, 1)
geos = [ground("udaw_veteran_fx_line", [plate("line", (-8, 0), z=1)], [plate("line_in", (-8, 0), z=1.4)], 60)]
for n in ("fan120", "fan180", "donut", "disc"):
    geos.append(ground(f"udaw_veteran_fx_{n}", [plate(n, (-16, -16), (32, 32), 1)], [plate(n + "_in", (-16, -16), (32, 32), 1.4)]))
W = 2 * 16 * math.tan(math.pi / 20)
geos.append(geometry("udaw_veteran_fx_wave", 512, 512, [
    {"name": "wave", "pivot": [0, 0, 0]},
    {"name": "floor", "parent": "wave", "pivot": [0, 0, 0], "rotation": LAY, "cubes": [plate("ring", (-16, -16), (32, 32), 1)]},
    *[{"name": f"wall{i}", "parent": "wave", "pivot": [0, 0, 0], "rotation": [0, i * 18, 0], "cubes": [plate("wall", (-W / 2, 0), (W, 9), -16)]} for i in range(20)]], 40, 6, 1))
geos.append(geometry("udaw_veteran_fx_moon", 512, 512, [
    {"name": "fly", "pivot": [0, 0, 0]}, {"name": "roll", "parent": "fly", "pivot": [0, 0, 0]},
    {"name": "moon", "parent": "roll", "pivot": [0, 0, 0], "rotation": LAY, "cubes": [plate("crescent", (-24, -24), (48, 48))]}], 60, 8, 1))
geos.append(geometry("udaw_veteran_fx_slash", 512, 512, [
    {"name": "cut", "pivot": [0, 0, 0]}, {"name": "roll", "parent": "cut", "pivot": [0, 0, 0]},
    {"name": "blade", "parent": "roll", "pivot": [0, 0, 0], "rotation": LAY, "cubes": [plate("slash", (-16, -16), (32, 32))]}], 16, 8, 1))
face = {"uv": [0, 0], "uv_size": [16, 16]}
geos.append(geometry("udaw_veteran_fx_rocks", 128, 64, [
    {"name": "fall", "pivot": [0, 0, 0]},
    *[{"name": f"rock{i}", "parent": "fall", "pivot": [(-3, 3, 0)[i % 3], 6 + i * 5 % 9, -24 - i * 48], "rotation": [i * 50, i * 77, i * 31],
       "cubes": [{"origin": [(-3, 3, 0)[i % 3] - 6, i * 5 % 9, -30 - i * 48], "size": [12, 12, 12], "uv": {f: face for f in ("north", "south", "east", "west", "up", "down")}}]} for i in range(8)]], 60, 24, 5))
stand = standard(0, -20, -.6, 1)
for c in stand:
    for f in c["uv"].values(): f["uv"] = [f["uv"][0], f["uv"][1] - 128 + 20]
geos.append(geometry("udaw_veteran_fx_flag", 128, 64, [
    {"name": "fly", "pivot": [0, 0, 0]}, {"name": "flagpole", "parent": "fly", "pivot": [0, 0, 0], "cubes": stand}], 60, 8, 1))
dump("models/entity/veteran_fx.geo.json", {"format_version": "1.12.0", "minecraft:geometry": geos})

# ───────── Como se mueve cada forma ─────────
P = lambda n: f"query.property('udaw:{n}')"
AGE, TIME, LONG, WIDE = "query.life_time", P("time"), P("long"), P("wide")
SHOW = f"math.clamp({AGE} * 10, 0, 1) * math.clamp(({TIME} + 0.12 - {AGE}) * 9, 0, 1)"          # aparece y se va
FILL = f"math.clamp({AGE} / {TIME}, 0.02, 1)"
SHOT = f"math.clamp({AGE} * 9, 0, 1)"
flat = lambda k: {"position": [0, f"{k}", 0]}
anims = {
    "line": {"mark": {"scale": [f"{WIDE} * ({SHOW})", 1, LONG]}, "grow": {"scale": [1, FILL, 1]}},
    "round": {"mark": {"scale": [f"{LONG} * ({SHOW})", 1, f"{LONG} * ({SHOW})"]}, "grow": {"scale": [FILL, FILL, 1]}},
    "wave": {"wave": {"scale": [f"0.6 + {AGE} * {LONG}", f"math.clamp(({TIME} - {AGE}) * 5, 0, 1)", f"0.6 + {AGE} * {LONG}"]}},
    "moon": {"fly": {"position": [0, 0, f"-{AGE} * {LONG} * 16"], "scale": f"math.clamp(({TIME} - {AGE}) * 6, 0, 1) * (0.7 + 0.3 * {SHOT})"}, "roll": {"rotation": [0, 0, WIDE]}},
    "slash": {"cut": {"scale": [f"{LONG} * (0.75 + 0.25 * {SHOT})", 1, f"{LONG} * (0.75 + 0.25 * {SHOT})"]}, "roll": {"rotation": [0, 0, WIDE]},
              "blade": {"rotation": [0, f"-70 + 140 * {SHOT}", 0], "scale": f"math.clamp(({TIME} - {AGE}) * 8, 0, 1)"}},
    "rocks": {"fall": {"position": [0, f"{AGE} < {TIME} - 0.35 ? 150 - 14 * math.min({AGE}, 1) : 136 * math.max(0, 1 - math.pow(({AGE} - {TIME} + 0.35) / 0.35, 2))", 0], "scale": f"math.clamp({AGE} * 5, 0, 1) * math.clamp(({TIME} + 0.6 - {AGE}) * 4, 0, 1)"}},
    "flag": {"fly": {"position": [0, f"20 + 22 * math.max(0, 1 - {AGE} / {TIME})", f"-math.min({AGE} / {TIME}, 1) * {LONG} * 16"]},
             "flagpole": {"rotation": [f"{AGE} < {TIME} ? 95 : 14", 0, 0]}},
    "echo": {"root": {"position": [0, 0, f"-math.max(0, {AGE} - {TIME}) * {LONG} * 16"], "scale": f"math.clamp({AGE} * 3, 0, 1)"},
             "body": {"rotation": [10, 0, 0]},
             "right_arm": {"rotation": [-46, 0, -18]},
             "right_leg": {"rotation": [f"{AGE} > {TIME} ? math.sin({AGE} * 800) * 38 : -14", 0, 0]}, "left_leg": {"rotation": [f"{AGE} > {TIME} ? -math.sin({AGE} * 800) * 38 : 14", 0, 0]}}}
dump("animations/veteran_fx.animation.json", {"format_version": "1.8.0", "animations": {f"animation.udaw_veteran_fx.{k}": {"loop": True, "bones": b} for k, b in anims.items()}})

# El orden es el de udaw:shape; el mismo que SHAPE en scripts/entities/veteran.js
SHAPES = [("line", "line", "line"), ("fan120", "fan120", "round"), ("fan180", "fan180", "round"), ("donut", "donut", "round"), ("disc", "disc", "round"),
          ("wave", "wave", "wave"), ("moon", "moon", "moon"), ("slash", "slash", "slash"), ("rocks", "rocks", "rocks"), ("flag", "flag", "flag"), ("echo0", None, "echo"), ("echo1", None, "echo")]
geo = {n: f"geometry.udaw_veteran_fx_{g}" if g else {"echo0": "geometry.fallen_swordman", "echo1": "geometry.fallen_pikeman"}[n] for n, g, _ in SHAPES}
shape, tint = P("shape"), P("tint")
dump("entity/veteran_fx.entity.json", {"format_version": "1.10.0", "minecraft:client_entity": {"description": {
    "identifier": "udaw:veteran_fx", "materials": {"default": "entity_alphablend"},
    "textures": {"default": "textures/entity/veteran_fx_w", **{f"t{i}": f"textures/entity/{t}" for i, t in enumerate(("veteran_fx_w", "veteran_fx_g", "veteran_fx_a", "veteran_fx_solid", "veteran_echo0", "veteran_echo1"))}},
    "geometry": {"default": "geometry.udaw_veteran_fx_line", **geo},
    "animations": {k: f"animation.udaw_veteran_fx.{k}" for k in anims},
    "scripts": {"animate": [{k: " || ".join(f"{shape} == {i}" for i, (_, _, a) in enumerate(SHAPES) if a == k)} for k in anims]},
    "render_controllers": ["controller.render.udaw_veteran_fx"]}}})
dump("render_controllers/veteran.render_controllers.json", {"format_version": "1.8.0", "render_controllers": {
    "controller.render.udaw_veteran": {
        "geometry": "Geometry.default", "materials": [{"*": "Material.default"}], "textures": ["Texture.default"],
        "part_visibility": [{"*": True}, {"blade": f"{P('phase')} < 3"}, {"blade2": f"{P('phase')} == 2"}, {"back": f"{P('phase')} != 2"},
                            {"flag": f"{P('phase')} < 3"}, {"pole": f"{P('phase')} == 3 && {P('armed')}"}]},
    "controller.render.udaw_veteran_fx": {
        "arrays": {"geometries": {"Array.shapes": [f"Geometry.{n}" for n, _, _ in SHAPES]}, "textures": {"Array.tints": [f"Texture.t{i}" for i in range(6)]}},
        "geometry": f"Array.shapes[{shape}]", "materials": [{"*": "Material.default"}], "textures": [f"Array.tints[{tint}]"], "ignore_lighting": True}}})

# ───────── El destello del arma: el aviso ─────────
star = Image.new("RGBA", (32, 32)); px = star.load()
for y in range(32):
    for x in range(32):
        a, b = abs(x - 15.5), abs(y - 15.5); near, far = min(a, b), max(a, b)
        if near < 1 and far < 15.5: px[x, y] = (255, 255, 255, 255)
        elif near < 2 and far < 6 or a + b < 6: px[x, y] = (255, 255, 255, 230)
        elif abs(a - b) < 1 and far < 8: px[x, y] = (255, 255, 255, 200)
star.save(ROOT / "textures/particle/udaw_veteran_cue.png")
size = "variable.size * math.sin(180 * variable.particle_age / variable.particle_lifetime)"
dump("particles/veteran_cue.particle.json", {"format_version": "1.10.0", "particle_effect": {
    "description": {"identifier": "udaw:veteran_cue", "basic_render_parameters": {"material": "particles_add", "texture": "textures/particle/udaw_veteran_cue"}},
    "components": {
        "minecraft:emitter_rate_instant": {"num_particles": 1}, "minecraft:emitter_lifetime_once": {"active_time": 0.1}, "minecraft:emitter_shape_point": {},
        "minecraft:particle_lifetime_expression": {"max_lifetime": 0.45},
        "minecraft:particle_appearance_billboard": {"size": [size, size], "facing_camera_mode": "lookat_xyz", "uv": {"texture_width": 32, "texture_height": 32, "uv": [0, 0], "uv_size": [32, 32]}},
        "minecraft:particle_appearance_tinting": {"color": ["variable.r", "variable.g", "variable.b", 1]}}}})
print("modelo provisional, 12 efectos y el destello")
