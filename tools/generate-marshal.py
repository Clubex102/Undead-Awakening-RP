#!/usr/bin/env python3
"""El mariscal y todo lo que se ve de sus ataques.

    python3 tools/generate-marshal.py

El cuerpo, la armadura y el estandarte salen de tools/marshal.bbmodel (Blockbench). Para
retocarlo basta con guardarlo ahi, con los mismos grupos, y volver a ejecutar esto. El
sable y la pistola son los del addon: se levantan pixel a pixel desde sus iconos.

Los puntos de giro no se toman del modelo, porque son los que mueven las animaciones:

    root > body > head, rightArm, leftArm, rightLeg, leftLeg
    rightArm > blade (sable), pole (estandarte en la mano)
    leftArm  > shield (fase 1), gun (la pistola, fase 2)
    body     > hip (el sable envainado), hip2 (la pistola al cinto), flag (estandarte a la espalda)

Los efectos son una sola entidad, udaw:marshal_fx, con una forma por cada udaw:shape.
"""
import base64, io, json, math
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ENT = ROOT / "textures/entity"
dump = lambda path, data: (ROOT / path).write_text(json.dumps(data, indent=1) + "\n")

# ───────── Modelo ─────────
source = json.loads((ROOT / "tools/marshal.bbmodel").read_text())
skin = Image.open(io.BytesIO(base64.b64decode(source["textures"][0]["source"].split(",")[1]))).convert("RGBA")
elements = {e["uuid"]: e for e in source["elements"]}
groups = {}
def collect(nodes, name=None):
    for n in nodes:
        if isinstance(n, dict): collect(n["children"], next(g["name"] for g in source["groups"] if g["uuid"] == n["uuid"]))
        else: groups.setdefault(name, []).append(elements[n])
collect(source["outliner"])
def cube(e):
    """De Blockbench a Bedrock: el eje x va al reves."""
    (x0, y0, z0), (x1, y1, z1) = e["from"], e["to"]
    c = {"origin": [-x1, y0, z0], "size": [x1 - x0, y1 - y0, z1 - z0], "uv": e["uv_offset"] if "uv_offset" in e else [0, 0]}
    if e.get("inflate"): c["inflate"] = e["inflate"]
    if any(e.get("rotation", [0])): c |= {"pivot": [-e["origin"][0], *e["origin"][1:]], "rotation": [-e["rotation"][0], -e["rotation"][1], e["rotation"][2]]}
    if e.get("mirror_uv"): c["mirror"] = True
    return c
part = {name: [cube(e) for e in cubes] for name, cubes in groups.items()}

# El sable y la pistola del addon, en un hueco libre de la textura
ICONS = {"diamondsable_icon": (96, 0), "flintgun_iconitem": (112, 0)}
atlas = skin.copy()
for icon, at in ICONS.items(): atlas.paste(Image.open(ROOT / f"textures/items/{icon}.png").convert("RGBA"), at)

# El escudo: tablas, herraje de acero y la cara del estandarte
BOARD, BACK = (96, 20), (112, 20)                        # 12 x 18 cada lado
px = atlas.load()
for y in range(18):
    for x in range(12):
        out = (abs(x - 5.5) / 6) ** 2 + max(0, (y - 11) / 8) ** 2 * 1.15 > 1   # acaba en punta
        n = (x * 5 + y * 3 + x * y) % 4
        rim = x in (0, 11) or y == 0 or (abs(x - 5.5) / 5.1) ** 2 + max(0, (y - 11) / 7) ** 2 * 1.15 > 1
        face = (118 + n * 12, 124 + n * 12, 138 + n * 12, 255) if rim else (104 + n * 7, 24 + n * 3, 34 + n * 3, 255)
        px[BOARD[0] + x, BOARD[1] + y] = (0, 0, 0, 0) if out else face
        px[BACK[0] + x, BACK[1] + y] = (0, 0, 0, 0) if out else (70 + n * 7, 48 + n * 5, 30 + n * 4, 255)
badge = skin.crop((4, 19, 12, 30))
atlas.alpha_composite(badge, (BOARD[0] + 2, BOARD[1] + 3))
atlas.save(ENT / "marshal.png")

GRIP = (11.6, 11.6)                                      # el pixel por donde se agarra
def item(icon, hand, turn, p=1.35, thick=1.1, grip=GRIP):
    """Un bloque por cada tira de pixeles, como los objetos en la mano. Con turn 45 la hoja apunta al frente."""
    u, v = ICONS[icon]; px = atlas.load(); x, y, z = hand; cubes = []
    r3 = lambda n: round(n, 3)
    for j in range(16):
        i = 0
        while i < 16:
            if px[u + i, v + j][3] < 128: i += 1; continue
            k = i
            while k < 16 and px[u + k, v + j][3] >= 128: k += 1
            one = lambda c: {"uv": [u + c, v + j], "uv_size": [1, 1]}
            cubes.append({"origin": [r3(x - thick / 2), r3(y + (grip[1] - j - 1) * p), r3(z + (i - grip[0]) * p)], "size": [thick, p, r3((k - i) * p)],
                "pivot": [x, y, z], "rotation": [turn, 0, 0],
                "uv": {"west": {"uv": [u + i, v + j], "uv_size": [k - i, 1]}, "east": {"uv": [u + k, v + j], "uv_size": [i - k, 1]},
                       "north": one(i), "south": one(k - 1), "down": one(i), "up": one(k - 1)}})
            i = k
    return cubes

sabre = lambda hand, turn: item("diamondsable_icon", hand, turn)
pistol = lambda hand, turn: item("flintgun_iconitem", hand, turn, 0.95, 1.4, (12, 9.5))
def board(x, y, z):
    """El escudo, por fuera del brazo izquierdo y mirando al frente cuando el brazo se levanta."""
    side = lambda at, flip: {"uv": [at[0] + (12 if flip else 0), at[1]], "uv_size": [-12 if flip else 12, 18]}
    front = {"origin": [x - 6, y - 9, z - 0.6], "size": [12, 18, 0], "uv": {"north": side(BOARD, False), "south": side(BOARD, True)}}
    back = {"origin": [x - 6, y - 9, z + 0.6], "size": [12, 18, 0], "uv": {"south": side(BACK, False), "north": side(BACK, True)}}
    metal = {"uv": [BOARD[0], BOARD[1]], "uv_size": [1, 1]}
    box = lambda o, s: {"origin": o, "size": s, "uv": {f: metal for f in ("north", "south", "east", "west", "up", "down")}}
    return [front, back, box([x - 6, y + 8, z - 0.6], [12, 1, 1.2]), box([x - 6, y - 2.5, z - 0.6], [1, 10.5, 1.2]), box([x + 5, y - 2.5, z - 0.6], [1, 10.5, 1.2])]

banner = part["Bandera"]                                 # tela, travesano y asta
def held(x, y, z):
    """El estandarte en la mano, un poco mas largo: `y` es donde empieza el asta."""
    out = []
    for c in banner:
        o = c["origin"]
        out.append({**c, "origin": [o[0] + x, o[1] - 20 + y + 8, o[2] - 3.5 + z]})
    pole = max(out, key=lambda c: c["size"][1])
    out.append({**pole, "origin": [pole["origin"][0], pole["origin"][1] - 9, pole["origin"][2]], "size": [1, 9, 1]})
    return out

bones = [
    {"name": "root", "pivot": [0, 0, 0], "locators": {"feet": [0, 1, 0]}},
    {"name": "body", "parent": "root", "pivot": [0, 24, 0], "cubes": part["Body"], "locators": {"chest": [0, 17, 0]}},
    {"name": "head", "parent": "body", "pivot": [0, 24, 0], "cubes": part["Head"]},
    {"name": "rightArm", "parent": "body", "pivot": [-5, 22, 0], "cubes": part["RightArm"]},
    {"name": "leftArm", "parent": "body", "pivot": [5, 22, 0], "cubes": part["LeftArm"]},
    {"name": "rightLeg", "parent": "body", "pivot": [-2, 12, 0], "cubes": part["RightLeg"]},
    {"name": "leftLeg", "parent": "body", "pivot": [2, 12, 0], "cubes": part["LeftLeg"]},
    {"name": "blade", "parent": "rightArm", "pivot": [-6, 13, 0], "cubes": sabre((-6, 13, 0), 45)},
    {"name": "shield", "parent": "leftArm", "pivot": [6, 13, 0], "cubes": board(6.5, 15, -3.2)},
    {"name": "gun", "parent": "leftArm", "pivot": [6, 13, 0], "cubes": pistol((6, 13, 0), 0), "locators": {"muzzle": [6, 14.5, -11]}},
    {"name": "pole", "parent": "rightArm", "pivot": [-6, 13, 0], "cubes": held(-6, -7, 0), "locators": {"banner": [-6, 28, -1]}},
    {"name": "hip", "parent": "body", "pivot": [-5, 12, -3], "cubes": sabre((-5.1, 12, -2.6), -155)},
    {"name": "hip2", "parent": "body", "pivot": [5, 12, -3], "cubes": pistol((4.9, 11.5, -1), -100)},
    # Echado un poco hacia atras, para que la tela no atraviese la cabeza
    {"name": "flag", "parent": "body", "pivot": [0, 20, 3.5], "rotation": [-12, 0, 0], "cubes": banner}]
def geometry(name, w, h, bones, width=5, height=5, up=2):
    return {"description": {"identifier": f"geometry.{name}", "texture_width": w, "texture_height": h, "visible_bounds_width": width, "visible_bounds_height": height, "visible_bounds_offset": [0, up, 0]}, "bones": bones}
dump("models/entity/marshal.geo.json", {"format_version": "1.12.0", "minecraft:geometry": [geometry("udaw_marshal", 128, 128, bones)]})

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
    sheet.save(ENT / f"marshal_fx_{key}.png", optimize=True)

# El estandarte clavado
solid = Image.new("RGBA", (128, 128))
for c in banner:                                         # lo que usa el estandarte, en su mismo sitio
    (u, v), (w, h, d) = c["uv"], c["size"]
    box = (int(u), int(v), int(u + 2 * (w + d)), int(v + h + d))
    solid.paste(skin.crop(box), box)
solid.save(ENT / "marshal_fx_solid.png")

# ───────── Formas de udaw:marshal_fx (en bloques: 16 pixeles) ─────────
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
geos = [ground("udaw_marshal_fx_line", [plate("line", (-8, 0), z=1)], [plate("line_in", (-8, 0), z=1.4)], 60)]
for n in ("fan120", "fan180", "donut", "disc"):
    geos.append(ground(f"udaw_marshal_fx_{n}", [plate(n, (-16, -16), (32, 32), 1)], [plate(n + "_in", (-16, -16), (32, 32), 1.4)]))
W = 2 * 16 * math.tan(math.pi / 20)
geos.append(geometry("udaw_marshal_fx_wave", 512, 512, [
    {"name": "wave", "pivot": [0, 0, 0]},
    {"name": "floor", "parent": "wave", "pivot": [0, 0, 0], "rotation": LAY, "cubes": [plate("ring", (-16, -16), (32, 32), 1)]},
    *[{"name": f"wall{i}", "parent": "wave", "pivot": [0, 0, 0], "rotation": [0, i * 18, 0], "cubes": [plate("wall", (-W / 2, 0), (W, 9), -16)]} for i in range(20)]], 40, 6, 1))
geos.append(geometry("udaw_marshal_fx_blaze", 512, 512, [
    {"name": "fly", "pivot": [0, 0, 0]},                  # la polvora ardiendo: tres filas de llamas, la primera mas alta
    *[{"name": f"row{i}", "parent": "fly", "pivot": [0, 0, 0], "cubes": [plate("wall", (-8, 0), (16, 13 - i * 4), i * 7)]} for i in range(3)]], 60, 8, 1))
geos.append(geometry("udaw_marshal_fx_slash", 512, 512, [
    {"name": "cut", "pivot": [0, 0, 0]}, {"name": "roll", "parent": "cut", "pivot": [0, 0, 0]},
    {"name": "blade", "parent": "roll", "pivot": [0, 0, 0], "rotation": LAY, "cubes": [plate("slash", (-16, -16), (32, 32))]}], 16, 8, 1))
glint = {"uv": list(CELL["line"]), "uv_size": [4, 4]}
geos.append(geometry("udaw_marshal_fx_ball", 512, 512, [
    {"name": "fly", "pivot": [0, 0, 0], "cubes": [{"origin": [-0.7, -0.7, -10], "size": [1.4, 1.4, 20], "uv": {f: glint for f in ("north", "south", "east", "west", "up", "down")}}]}], 60, 6, 1))
geos.append(geometry("udaw_marshal_fx_flag", 128, 128, [
    {"name": "fly", "pivot": [0, 0, 0]}, {"name": "flagpole", "parent": "fly", "pivot": [0, 0, 0], "cubes": held(0, -20, 0)}], 60, 8, 1))
dump("models/entity/marshal_fx.geo.json", {"format_version": "1.12.0", "minecraft:geometry": geos})

# ───────── Como se mueve cada forma ─────────
P = lambda n: f"query.property('udaw:{n}')"
AGE, TIME, LONG, WIDE = "query.life_time", P("time"), P("long"), P("wide")
SHOW = f"math.clamp({AGE} * 10, 0, 1) * math.clamp(({TIME} + 0.12 - {AGE}) * 9, 0, 1)"          # aparece y se va
FILL = f"math.clamp({AGE} / {TIME}, 0.02, 1)"
SHOT = f"math.clamp({AGE} * 9, 0, 1)"
flat = lambda k: {"position": [0, f"{k}", 0]}
IN = f"math.clamp({AGE} / 0.55, 0, 1)"
GONE = f"({AGE} - {TIME} - ({LONG} > 0 ? 27 / {LONG} : 0.35))"
OUT = f"math.clamp({GONE} / 0.55, 0, 1)"
VAULT = "(-30 * (1 - {u}) + 150 * {u} * (1 - {u}))"
RUN = f"({AGE} > {TIME} && {LONG} > 0)"
anims = {
    "line": {"mark": {"scale": [f"{WIDE} * ({SHOW})", 1, LONG]}, "grow": {"scale": [1, FILL, 1]}},
    "round": {"mark": {"scale": [f"{LONG} * ({SHOW})", 1, f"{LONG} * ({SHOW})"]}, "grow": {"scale": [FILL, FILL, 1]}},
    "wave": {"wave": {"scale": [f"0.6 + {AGE} * {LONG}", f"math.clamp(({TIME} - {AGE}) * 5, 0, 1)", f"0.6 + {AGE} * {LONG}"]}},
    "blaze": {"fly": {"position": [0, 0, f"-{AGE} * {LONG} * 16"], "scale": [WIDE, f"math.clamp(({TIME} - {AGE}) * 6, 0, 1) * {SHOT} * (1 + 0.25 * math.sin({AGE} * 1700))", 1]}},
    "ball": {"fly": {"position": [0, 0, f"-{AGE} * {LONG} * 16"], "scale": f"{AGE} < {TIME} ? 1 : 0"}},
    # `long`: lo lejos que cae; `wide`: desde que altura sale. Bota una vez y se queda
    "grenade": {"ball": {"position": [0, f"{AGE} < {TIME} ? 16 * ({WIDE} * (1 - {AGE} / {TIME}) + 8 * {AGE} / {TIME} * (1 - {AGE} / {TIME})) : 7 * math.abs(math.cos(({AGE} - {TIME}) * 420)) * math.max(0, 1 - ({AGE} - {TIME}) * 2.2)", f"-math.min({AGE} / {TIME}, 1) * {LONG} * 16"],
                         "rotation": [f"-{AGE} * 620 * math.clamp(1.6 - {AGE} / {TIME} * 0.8, 0.2, 1)", 0, 0]}},
    "slash": {"cut": {"scale": [f"{LONG} * (0.75 + 0.25 * {SHOT})", 1, f"{LONG} * (0.75 + 0.25 * {SHOT})"]}, "roll": {"rotation": [0, 0, WIDE]},
              "blade": {"rotation": [0, f"-70 + 140 * {SHOT}", 0], "scale": f"math.clamp(({TIME} - {AGE}) * 8, 0, 1)"}},
    "flag": {"fly": {"position": [0, f"20 + 22 * math.max(0, 1 - {AGE} / {TIME})", f"-math.min({AGE} / {TIME}, 1) * {LONG} * 16"]},
             "flagpole": {"rotation": [f"{AGE} < {TIME} ? 95 : 14", 0, 0]}},
    # Un soldado salta la muralla (IN), espera apuntando hasta `time` y, si `long` no es 0, cruza la azotea corriendo;
    # despues se va igual que vino, por la muralla de enfrente o por la suya
    "soldier": {"waist": {"position": [0, f"{AGE} < 0.55 ? {VAULT.format(u=IN)} : ({GONE} > 0 ? {VAULT.format(u=f'(1 - {OUT})')} : ({AGE} > {TIME} && {LONG} > 0 ? math.abs(math.sin({AGE} * 800)) * 1.2 : 0))",
                              f"{LONG} > 0 ? 40 * (1 - {IN}) - math.clamp({AGE} - {TIME}, 0, 9) * {LONG} * 16 : 40 * (1 - {IN}) + 40 * {OUT}"]},
                "body": {"rotation": [f"{RUN} ? 10 : 2", 0, 0]},
                "leftArm": {"rotation": [-90, 45, 0], "position": [-1, 0, -1.5]}, "rightArm": {"rotation": [-75, 0, 0], "position": [0, 0, -1]},
                "root_item": {"rotation": [92.5, 0, 0], "position": [-1, 9, 0]},
                "rightLeg": {"rotation": [f"{RUN} ? math.sin({AGE} * 800) * 38 : -14", 0, 0]}, "leftLeg": {"rotation": [f"{RUN} ? -math.sin({AGE} * 800) * 38 : 14", 0, 0]}}}
dump("animations/marshal_fx.animation.json", {"format_version": "1.8.0", "animations": {f"animation.udaw_marshal_fx.{k}": {"loop": True, "bones": b} for k, b in anims.items()}})

# El orden es el de udaw:shape; el mismo que SHAPE en scripts/entities/marshal.js
SHAPES = [("line", "line", "line"), ("fan120", "fan120", "round"), ("fan180", "fan180", "round"), ("donut", "donut", "round"), ("disc", "disc", "round"),
          ("wave", "wave", "wave"), ("blaze", "blaze", "blaze"), ("slash", "slash", "slash"), ("ball", "ball", "ball"), ("flag", "flag", "flag"), ("soldier", None, "soldier"), ("grenade", None, "grenade")]
geo = {n: f"geometry.udaw_marshal_fx_{g}" if g else {"soldier": "geometry.pillager_soldier", "grenade": "geometry.udaw_grenade"}[n] for n, g, _ in SHAPES}
shape, tint = P("shape"), P("tint")
dump("entity/marshal_fx.entity.json", {"format_version": "1.10.0", "minecraft:client_entity": {"description": {
    "identifier": "udaw:marshal_fx", "materials": {"default": "entity_alphablend"},
    "textures": {"default": "textures/entity/marshal_fx_w", **{f"t{i}": f"textures/entity/{t}" for i, t in enumerate(("marshal_fx_w", "marshal_fx_g", "marshal_fx_a", "marshal_fx_solid", "pillager_soldier", "grenade"))}},
    "geometry": {"default": "geometry.udaw_marshal_fx_line", **geo},
    "animations": {k: f"animation.udaw_marshal_fx.{k}" for k in anims},
    "scripts": {"animate": [{k: " || ".join(f"{shape} == {i}" for i, (_, _, a) in enumerate(SHAPES) if a == k)} for k in anims]},
    "render_controllers": [{"controller.render.udaw_marshal_fx": f"{tint} < 3"}, {"controller.render.udaw_marshal_fx.solid": f"{tint} >= 3"}]}}})
dump("render_controllers/marshal.render_controllers.json", {"format_version": "1.8.0", "render_controllers": {
    "controller.render.udaw_marshal": {
        "geometry": "Geometry.default", "materials": [{"*": "Material.default"}], "textures": ["Texture.default"],
        "part_visibility": [{"*": True}, {"blade": f"{P('phase')} < 3"}, {"shield": f"{P('phase')} == 1"}, {"gun": f"{P('phase')} == 2 && {P('armed')}"}, {"hip": f"{P('phase')} == 3"}, {"hip2": f"{P('phase')} == 1"},
                            {"flag": f"{P('phase')} < 3"}, {"pole": f"{P('phase')} == 3 && {P('armed')}"}]},
    # Lo que es luz se ve igual a oscuras; los soldados, la granada y el estandarte, no
    **{f"controller.render.udaw_marshal_fx{name}": {
        "arrays": {"geometries": {"Array.shapes": [f"Geometry.{n}" for n, _, _ in SHAPES]}, "textures": {"Array.tints": [f"Texture.t{i}" for i in range(6)]}},
        "geometry": f"Array.shapes[{shape}]", "materials": [{"*": "Material.default"}], "textures": [f"Array.tints[{tint}]"], **extra} for name, extra in (("", {"ignore_lighting": True}), (".solid", {}))}}})

# ───────── El destello del arma: el aviso ─────────
star = Image.new("RGBA", (32, 32)); px = star.load()
for y in range(32):
    for x in range(32):
        a, b = abs(x - 15.5), abs(y - 15.5); near, far = min(a, b), max(a, b)
        if near < 1 and far < 15.5: px[x, y] = (255, 255, 255, 255)
        elif near < 2 and far < 6 or a + b < 6: px[x, y] = (255, 255, 255, 230)
        elif abs(a - b) < 1 and far < 8: px[x, y] = (255, 255, 255, 200)
star.save(ROOT / "textures/particle/udaw_marshal_cue.png")
size = "variable.size * math.sin(180 * variable.particle_age / variable.particle_lifetime)"
dump("particles/marshal_cue.particle.json", {"format_version": "1.10.0", "particle_effect": {
    "description": {"identifier": "udaw:marshal_cue", "basic_render_parameters": {"material": "particles_add", "texture": "textures/particle/udaw_marshal_cue"}},
    "components": {
        "minecraft:emitter_rate_instant": {"num_particles": 1}, "minecraft:emitter_lifetime_once": {"active_time": 0.1}, "minecraft:emitter_shape_point": {},
        "minecraft:particle_lifetime_expression": {"max_lifetime": 0.45},
        "minecraft:particle_appearance_billboard": {"size": [size, size], "facing_camera_mode": "lookat_xyz", "uv": {"texture_width": 32, "texture_height": 32, "uv": [0, 0], "uv_size": [32, 32]}},
        "minecraft:particle_appearance_tinting": {"color": ["variable.r", "variable.g", "variable.b", 1]}}}})

# ───────── Particulas ─────────
def particle(name, texture, material, life, size, rate, shape, color, motion=(0, 0, 0), speed=0, cells=32, once=None):
    dump(f"particles/{name}.particle.json", {"format_version": "1.10.0", "particle_effect": {
        "description": {"identifier": f"udaw:{name}", "basic_render_parameters": {"material": material, "texture": f"textures/particle/{texture}"}},
        "components": {
            **({"minecraft:emitter_rate_instant": {"num_particles": once}, "minecraft:emitter_lifetime_once": {"active_time": 0.1}} if once else
               {"minecraft:emitter_rate_steady": {"spawn_rate": rate, "max_particles": rate * 3}, "minecraft:emitter_lifetime_looping": {"active_time": 2}}),
            **shape,
            "minecraft:particle_lifetime_expression": {"max_lifetime": life},
            "minecraft:particle_initial_speed": speed,
            "minecraft:particle_motion_dynamic": {"linear_acceleration": list(motion), "linear_drag_coefficient": 0.6},
            "minecraft:particle_appearance_billboard": {"size": [size, size], "facing_camera_mode": "lookat_xyz", "uv": {"texture_width": cells, "texture_height": cells, "uv": [0, 0], "uv_size": [cells, cells]}},
            "minecraft:particle_appearance_tinting": {"color": color}}}})
R = "variable.particle_random_"
LEFT = "(1 - variable.particle_age / variable.particle_lifetime)"
PULSE = "math.sin(180 * variable.particle_age / variable.particle_lifetime)"
disc = lambda r, out: {"minecraft:emitter_shape_disc": {"radius": r, "plane_normal": [0, 1, 0], "direction": out}}
ball = lambda r: {"minecraft:emitter_shape_sphere": {"radius": r, "direction": "outwards"}}
motes = dict(texture="udaw_vortex_mote", material="particles_alpha", cells=4, color=[1, 1, 1, LEFT])
particle("undead_souls", life=f"1.6 + {R}2 * 1.6", size=f"(0.05 + {R}1 * 0.08) * (0.4 + 0.6 * {LEFT})", rate=0, shape=disc(1.4, "outwards"), motion=(0, 3.2, 0), speed=f"0.3 + {R}3 * 1.2", once=26, **motes)
glow = dict(texture="udaw_glow", material="particles_add")
smoke = dict(texture="smoke", material="particles_blend", cells=16)
particle("marshal_smoke", life=f"1.1 + {R}2 * 1.1", size=f"0.55 + {R}1 * 0.55 + variable.particle_age * 0.45", rate=0, shape=ball(0.7), motion=(0, 0.35, 0), speed=f"0.8 + {R}3 * 2.2", color=[0.72, 0.71, 0.7, f"0.92 * {LEFT}"], once=34, **smoke)
particle("marshal_fuse", life=f"0.7 + {R}2 * 0.6", size=f"0.05 + {R}1 * 0.05 + variable.particle_age * 0.12", rate=7, shape={"minecraft:emitter_shape_point": {}}, motion=(0, 0.9, 0), speed=0.1, color=[0.7, 0.7, 0.7, f"0.45 * {LEFT}"], **smoke)
particle("marshal_embers", life=f"0.9 + {R}2 * 0.9", size=f"(0.03 + {R}1 * 0.045) * {LEFT}", rate=11, shape=ball(0.5), motion=(0.3, 1.1, 0), speed=0.3, color=[1, f"0.35 + {R}3 * 0.4", 0.1, LEFT], **glow)
print("el mariscal, 12 efectos y 6 particulas")
