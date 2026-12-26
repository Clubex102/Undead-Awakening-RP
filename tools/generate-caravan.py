#!/usr/bin/env python3
"""Genera la caravana (udaw:caravan): el carro con su carga, la mula y el carretero.

Son tres formas con el mismo esqueleto, una por textura: la del carro la pinta este
script; la mula y el aldeano usan las de Minecraft. El frente es -z.

    root (inclinacion) > cart > wheels, lamp
                       > mule > body, neck > head, patas
                       > driver > head, arms

Uso: python3 tools/generate-caravan.py
"""
import json, random
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
dump = lambda path, data: (ROOT / path).write_text(json.dumps(data, indent=1) + "\n")

# ───────── Textura del carro: una paleta de materiales de 32 x 32 ─────────
random.seed(8)
W = 128
tex = Image.new("RGBA", (W, W))
MATERIALS = {}


def material(name, at, paint):
    MATERIALS[name] = at
    for y in range(32):
        for x in range(32):
            tex.putpixel((at[0] * 32 + x, at[1] * 32 + y), (*[max(0, min(255, int(v))) for v in paint(x, y)], 255))


def shade(c, k):
    return [v * k for v in c]


def planks(base, wide=8):
    grain = [random.uniform(0.9, 1.08) for _ in range(32)]
    def paint(x, y):
        if y % wide == wide - 1: return shade(base, 0.62)
        if (x + (y // wide) * 11) % 32 == 0: return shade(base, 0.7)
        return shade(base, grain[y] * random.choice((0.95, 1, 1, 1.04)))
    return paint


def cloth(base, fold):
    return lambda x, y: shade(base, (0.86 if x % fold == 0 else 1.05 if x % fold == 1 else 1) * random.choice((0.97, 1, 1.03)))


def crate(x, y):
    u, v = x % 16, y % 16
    if u in (0, 15) or v in (0, 15): return shade((122, 88, 48), 0.72)
    if u in (1, 14) or v in (1, 14): return shade((158, 118, 68), random.choice((0.97, 1.03)))
    return shade((134, 98, 55), (0.75 if v % 5 == 0 else 1) * random.choice((0.96, 1, 1.03)))


def sack(x, y):
    return shade((176, 150, 106), (0.86 if (x + y) % 2 else 1) * (0.8 if y % 16 < 2 else 1))


def barrel(x, y):
    if y % 16 in (3, 12): return shade((96, 100, 106), random.choice((0.9, 1.05)))
    return shade((116, 82, 46), (0.68 if x % 4 == 0 else 1) * random.choice((0.95, 1.03)))


material("oak", (0, 0), planks((162, 130, 78)))
material("dark", (1, 0), planks((92, 64, 36), 4))
material("iron", (2, 0), lambda x, y: shade((104, 108, 114), random.choice((0.9, 1, 1.08))))
material("canvas", (3, 0), cloth((214, 202, 170), 8))
material("crate", (0, 1), crate)
material("sack", (1, 1), sack)
material("barrel", (2, 1), barrel)
material("green", (3, 1), cloth((74, 112, 62), 6))
material("rope", (0, 2), lambda x, y: shade((150, 122, 74), 0.8 if (x + y) % 3 == 0 else 1))
material("light", (1, 2), lambda x, y: (255, 214, 120) if (x // 2 + y // 2) % 2 else (255, 190, 84))
material("straw", (2, 2), lambda x, y: shade((206, 172, 92), 0.82 if (x + y) % 4 == 0 else random.choice((0.95, 1, 1.05))))
(ROOT / "textures/entity").mkdir(exist_ok=True)
tex.save(ROOT / "textures/entity/caravan_cart.png")


def box(name, origin, size, **extra):
    """Cada cara coge su trozo del material, al tamaño de los pixeles del juego."""
    u, v = (n * 32 for n in MATERIALS[name])
    w, h, d = (max(0.5, min(32, abs(s))) for s in size)
    face = lambda a, b: {"uv": [u, v], "uv_size": [a, b]}
    return {"origin": origin, "size": size, "uv": {"north": face(w, h), "south": face(w, h), "east": face(d, h), "west": face(d, h), "up": face(w, d), "down": face(w, d)}, **extra}


# ───────── Carro ─────────
R = 10                                                 # radio de la rueda
AXLE = [0, R, 15]
cart = [
    box("oak", [-9, 13, 1], [18, 2, 27]),              # la caja
    box("dark", [-9, 15, 1], [1, 6, 27]), box("dark", [8, 15, 1], [1, 6, 27]),
    box("dark", [-8, 15, 27], [16, 6, 1]), box("dark", [-8, 15, 1], [16, 4, 1]),
    box("dark", [-7, 11, 3], [2, 2, 23]), box("dark", [5, 11, 3], [2, 2, 23]),
    box("iron", [-11, 9, 14], [22, 2, 2]),             # eje
    box("oak", [-7, 19, 3], [14, 1, 5]),               # asiento
    box("dark", [-7, 15, 4], [1, 4, 3]), box("dark", [6, 15, 4], [1, 4, 3]),
    box("dark", [-7, 12, -27], [1, 2, 30]), box("dark", [6, 12, -27], [1, 2, 30]),   # varas
    # Los postes de las esquinas y el toldo, enrollado
    box("dark", [-9, 21, 26], [2, 8, 2]), box("dark", [7, 21, 26], [2, 8, 2]),
    box("canvas", [-8, 27, 25.5], [16, 3, 3]), box("rope", [-4, 26.8, 25.3], [1, 3.4, 3.4]), box("rope", [3, 26.8, 25.3], [1, 3.4, 3.4]),
    # Carga
    box("crate", [-8, 15, 18], [8, 8, 8]), box("crate", [0.5, 15, 19], [7, 7, 7]),
    box("barrel", [1.5, 15, 10.5], [6, 8, 6]), box("sack", [-7.5, 15, 10.5], [7, 4, 6]), box("sack", [-7, 19, 11], [6, 3, 5]),
    box("sack", [-7, 23, 19], [6, 3, 5]), box("green", [1, 22, 20], [6, 3, 5]),
]


def wheel(side):
    """Un aro de ocho tablas, con radios."""
    x = 9.5 if side > 0 else -11.5
    parts = [box("iron", [x - 0.3, R - 1.5, 13.5], [2.6, 3, 3])]
    for k in range(8):
        turn = {"pivot": AXLE, "rotation": [k * 45, 0, 0]}
        parts.append(box("dark", [x, 0, 11.2], [2, 2, 7.6], **turn))
        parts.append(box("iron", [x + 0.2, -0.3, 11.2], [1.6, 0.4, 7.6], **turn))
        parts.append(box("oak", [x + 0.5, 2, 14.4], [1, 7, 1.2], **turn))
    return parts


BONES = lambda **cubes: [{"name": n, **({"parent": p} if p else {}), "pivot": v, **({"rotation": r} if r else {}), **({"cubes": cubes[n]} if n in cubes else {})} for n, p, v, r in SKELETON]
Z = -17                                                # la mula va delante
SKELETON = [
    ("root", None, [0, 0, 0], None), ("cart", "root", [0, 13, 15], None), ("wheels", "root", AXLE, None), ("lamp", "cart", [-8, 29, 29], None),
    ("mule", "root", [0, 13, Z], None), ("tail", "mule", [0, 20, Z + 11], [25, 0, 0]),
    ("leg_bl", "mule", [3, 11, Z + 9], None), ("leg_br", "mule", [-3, 11, Z + 9], None), ("leg_fl", "mule", [3, 11, Z - 9], None), ("leg_fr", "mule", [-3, 11, Z - 9], None),
    ("neck", "mule", [0, 17, Z - 8], [30, 0, 0]), ("mule_head", "neck", [0, 28, Z - 11], None),
    ("ear_l", "mule_head", [0, 17, Z - 8], [0, 0, 15]), ("ear_r", "mule_head", [0, 17, Z - 8], [0, 0, -15]),
    ("driver", "cart", [0, 20, 5], None), ("driver_head", "driver", [0, 32, 5], None), ("driver_arms", "driver", [0, 30, 5], [-42, 0, 0]),
    ("driver_leg_l", "driver", [2, 20, 5], [-78, 6, 0]), ("driver_leg_r", "driver", [-2, 20, 5], [-78, -6, 0]),
]
lamp = [box("iron", [-9, 23, 28.5], [3, 1, 3]), box("light", [-8.5, 24, 29], [2, 3, 2]), box("iron", [-9, 27, 28.5], [3, 1, 3])]
z = lambda o: [o[0], o[1], o[2] + Z]                   # los cubos de la mula de Minecraft, adelantados
c = lambda o, s, uv, **e: {"origin": z(o), "size": s, "uv": uv, **e}
mule = {
    "mule": [c([-5, 11, -11], [10, 10, 22], [0, 32])], "tail": [c([-1.5, 6, 9], [3, 14, 4], [42, 36])],
    "leg_bl": [c([1, 0, 7], [4, 11, 4], [48, 21], mirror=True)], "leg_br": [c([-5, 0, 7], [4, 11, 4], [48, 21])],
    "leg_fl": [c([1, 0, -11], [4, 11, 4], [48, 21], mirror=True)], "leg_fr": [c([-5, 0, -11], [4, 11, 4], [48, 21])],
    "neck": [c([-2, 16, -11], [4, 12, 7], [0, 35]), c([-1, 17, -3.95], [2, 16, 2], [56, 36])],
    "mule_head": [c([-3, 28, -11], [6, 5, 7], [0, 13]), c([-2, 28, -16], [4, 5, 5], [0, 25]), c([-2, 28, -13], [4, 5, 2], [19, 0], inflate=0.25), c([-3, 28, -11], [6, 5, 7], [0, 0], inflate=0.25)],
    "ear_l": [c([-3, 32, -5.01], [2, 7, 1], [0, 12], mirror=True)], "ear_r": [c([1, 32, -5.01], [2, 7, 1], [0, 12])],
}
v = lambda o, s, uv, **e: {"origin": [o[0], o[1] + 8, o[2] + 5], "size": s, "uv": uv, **e}    # y el aldeano, sentado
driver = {
    # La tunica, sin el faldon: va sentado
    "driver": [v([-4, 12, -3], [8, 12, 6], [16, 20]), v([-4, 13, -3], [8, 11, 6], {"north": {"uv": [6, 44], "uv_size": [8, 11]}, "south": {"uv": [20, 44], "uv_size": [8, 11]}, "east": {"uv": [0, 44], "uv_size": [6, 11]}, "west": {"uv": [14, 44], "uv_size": [6, 11]}, "up": {"uv": [6, 38], "uv_size": [8, 6]}}, inflate=0.5)],
    "driver_head": [v([-4, 24, -4], [8, 10, 8], [0, 0]), v([-1, 23, -6], [2, 4, 2], [24, 0])],
    "driver_arms": [v([-4, 16, -2], [8, 4, 4], [40, 38]), v([-8, 16, -2], [4, 8, 4], [44, 22]), v([4, 16, -2], [4, 8, 4], [44, 22], mirror=True)],
    "driver_leg_r": [v([-4, 0, -2], [4, 12, 4], [0, 22])], "driver_leg_l": [v([0, 0, -2], [4, 12, 4], [0, 22], mirror=True)],
}
shape = lambda name, w, bones: {"description": {"identifier": f"geometry.udaw_caravan.{name}", "texture_width": w, "texture_height": w, "visible_bounds_width": 7, "visible_bounds_height": 5, "visible_bounds_offset": [0, 1.5, 0]}, "bones": bones}
# El arnes y el sombrero del carretero, con la textura del carro
hat = [box("straw", [-7, 40, -2], [14, 1, 14]), box("straw", [-4, 41, 1], [8, 3, 8], inflate=0.3), box("green", [-4, 41, 1], [8, 1, 8], inflate=0.5)]
harness = [box("dark", [-6, 13, Z - 7], [12, 9, 2], inflate=0.1), box("green", [-5.4, 17.6, Z - 3], [10.8, 3.8, 9]), box("rope", [-6.2, 12.4, Z - 4], [0.8, 1, 26]), box("rope", [5.4, 12.4, Z - 4], [0.8, 1, 26])]
dump("models/entity/caravan.geo.json", {"format_version": "1.16.0", "minecraft:geometry": [
    shape("cart", W, BONES(cart=cart, wheels=wheel(1) + wheel(-1), lamp=lamp, mule=harness, driver_head=hat)),
    shape("mule", 64, BONES(**mule)), shape("driver", 64, BONES(**driver)),
]})

# ───────── Movimiento ─────────
TURN = 360 / (2 * 3.14159 * R / 16)                    # grados de rueda por bloque
step = lambda sign, size=26: f"math.cos(variable.road * 150) * {sign * size} * variable.pace"
dump("animations/caravan.animation.json", {"format_version": "1.8.0", "animations": {
    "animation.udaw_caravan.move": {"loop": True, "bones": {
        "root": {"rotation": ["-variable.tilt", 0, 0]},
        "wheels": {"rotation": [f"math.mod(variable.road * {TURN:.2f}, 360)", 0, 0]},
        "cart": {"rotation": ["math.sin(variable.road * 190) * 0.7 * variable.pace", 0, "math.sin(variable.road * 137) * 1.1 * variable.pace"]},
        "lamp": {"rotation": ["math.sin(variable.road * 137 + 40) * 9 * variable.pace + math.sin(query.life_time * 70) * 2", 0, 0]},
        "mule": {"position": [0, "math.abs(math.sin(variable.road * 150)) * 0.5 * variable.pace", 0]},
        "leg_fl": {"rotation": [step(1), 0, 0]}, "leg_br": {"rotation": [step(1), 0, 0]},
        "leg_fr": {"rotation": [step(-1), 0, 0]}, "leg_bl": {"rotation": [step(-1), 0, 0]},
        "neck": {"rotation": ["math.cos(variable.road * 300) * 3 * variable.pace + (1 - variable.pace) * (8 + math.sin(query.life_time * 40) * 6)", "(1 - variable.pace) * math.sin(query.life_time * 23) * 9", 0]},
        "tail": {"rotation": [0, 0, "math.sin(query.life_time * 110) * 7"]},
        "driver_head": {"rotation": ["query.target_x_rotation * 0.5", "math.sin(query.life_time * 31) * 16", 0]},
        "driver_arms": {"rotation": ["math.sin(variable.road * 150) * 4 * variable.pace", 0, 0]},
    }},
}})
dump("render_controllers/caravan.render_controllers.json", {"format_version": "1.8.0", "render_controllers": {
    f"controller.render.udaw_caravan.{n}": {"geometry": f"Geometry.{n}", "materials": [{"*": "Material.default"}], "textures": [f"Texture.{n}"]} for n in ("cart", "mule", "driver")}})
dump("entity/caravan.entity.json", {"format_version": "1.10.0", "minecraft:client_entity": {"description": {
    "identifier": "udaw:caravan", "materials": {"default": "entity_alphatest"},
    "textures": {"cart": "textures/entity/caravan_cart", "mule": "textures/entity/horse2/mule", "driver": "textures/entity/villager/farmer"},
    "geometry": {n: f"geometry.udaw_caravan.{n}" for n in ("cart", "mule", "driver")},
    "animations": {"move": "animation.udaw_caravan.move"},
    "scripts": {
        "initialize": ["variable.road = 0;", "variable.pace = 0;", "variable.tilt = 0;"],
        # La marcha la dice el script (2.1 bloques por segundo), asi las patas no dependen de como lo mueva el juego
        "pre_animation": [
            "variable.pace = variable.pace + ((query.property('udaw:rolling') ? 1 : 0) - variable.pace) * math.min(1, query.delta_time * 5);",
            "variable.road = variable.road + query.delta_time * 2.1 * variable.pace;",
            "variable.tilt = variable.tilt + (query.property('udaw:tilt') - variable.tilt) * math.min(1, query.delta_time * 4);"],
        "animate": ["move"]},
    "render_controllers": [f"controller.render.udaw_caravan.{n}" for n in ("cart", "mule", "driver")]}}})
print("caravana generada")
