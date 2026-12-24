"""Genera los faroles, la tripulacion y las texturas del barco fantasma.

El casco es el del barco de siempre (geometry.ship): aqui solo se le cambia la
textura. Las cuatro texturas son el mismo barco cada vez mas deshecho; el script
las recorre con la propiedad udaw:fade para que aparezca y se desvanezca.

Necesita numpy y pillow. Uso: python3 tools/generate-ghost-ship.py
"""
import json, os
import numpy as np
from PIL import Image

RP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
at = lambda *p: os.path.join(RP, *p)
load = lambda *p: json.load(open(at(*p), encoding="utf-8-sig"))
rng = np.random.default_rng(1746)

# Posiciones en el modelo del barco: x+ es la proa, y la altura, z la borda.
CREW = [
    # (x, y, z), giro propio, brazos (x de cada uno)
    ((-122, 70, 6), 0, (-62, -62)),      # al timon
    ((-66, 29, -20), 25, (-8, 4)),
    ((-20, 29, 34), -20, (3, -5)),
    ((24, 29, -20), 10, (-88, -84)),     # los brazos estirados
    ((58, 29, 20), -8, (5, -3)),
]
LAMPS = [(-166, 84, 6), (-104, 90, -30), (-104, 90, 42), (-4, 88, 6), (56, 66, -30), (56, 66, 42), (144, 92, 6)]

base = load("models/entity/big_ship.geo.json")["minecraft:geometry"][0]
bone = {b["name"]: b for b in base["bones"]}
# Los mismos huesos que el casco, para que se balanceen con el.
frame = [{k: v for k, v in bone[n].items() if k != "poly_mesh"} for n in ("ship_rot", "root")]
bounds = {k: base["description"][k] for k in ("visible_bounds_width", "visible_bounds_height", "visible_bounds_offset")}

zombie = load("models/entity/zombie.geo.json")
zombie = zombie["minecraft:geometry"][0] if "minecraft:geometry" in zombie else next(v for k, v in zombie.items() if k.startswith("geometry."))
size = zombie.get("description", zombie)
crew = []
for i, (p, turn, arms) in enumerate(CREW, 1):
    move = lambda v: [round(a + b, 3) for a, b in zip(v, p)]
    # El barco mira hacia un lado del modelo (ship_rot lo gira 90): se deshace.
    crew.append({"name": f"crew{i}", "parent": "root", "pivot": list(p), "rotation": [0, turn - 90, 0]})
    for b in zombie["bones"]:
        n = {"name": f"{b['name']}_{i}", "parent": f"{b['parent']}_{i}" if b.get("parent") else f"crew{i}", "pivot": move(b.get("pivot", [0, 0, 0]))}
        if b.get("rotation"):
            n["rotation"] = b["rotation"]
        side = {"rightarm": 0, "leftarm": 1}.get(b["name"].lower())
        if side is not None:
            n["rotation"] = [arms[side], 0, 0]
        if b.get("mirror"):
            n["mirror"] = True
        if b.get("cubes"):
            n["cubes"] = [{**c, "origin": move(c["origin"]), **({"pivot": move(c["pivot"])} if "pivot" in c else {})} for c in b["cubes"]]
        crew.append(n)

lamps = []
for i, (x, y, z) in enumerate(LAMPS, 1):
    lamps.append({
        "name": f"lamp{i}", "parent": "root", "pivot": [x, y, z],
        "cubes": [
            {"origin": [x - 3, y - 4, z - 3], "size": [6, 7, 6], "uv": [0, 0]},
            {"origin": [x - 2, y + 3, z - 2], "size": [4, 2, 4], "uv": [0, 13]},
        ],
        "locators": {f"lamp{i}": [x, y, z]},
    })


def geometry(name, w, h, bones):
    return {"description": {"identifier": name, "texture_width": w, "texture_height": h, **bounds}, "bones": frame + bones}


with open(at("models/entity/ghost_ship.geo.json"), "w") as f:
    json.dump({"format_version": "1.12.0", "minecraft:geometry": [
        geometry("geometry.udaw_ghost_crew", size.get("texture_width", size.get("texturewidth")), size.get("texture_height", size.get("textureheight")), crew),
        geometry("geometry.udaw_ghost_lamps", 32, 32, lamps),
    ]}, f, indent="\t")

# ───────── Texturas ─────────
ship = np.array(Image.open(at("textures/entity/texture_bigship.png")).convert("RGBA")).astype(float)
h, w = ship.shape[:2]
grey = ship[..., :3] @ [0.3, 0.59, 0.11] / 255
sail = np.zeros((h, w), bool)
sail[:128, 64:192] = True
tone = np.where(sail[..., None], grey[..., None] * np.array([118, 172, 164]), 12 + grey[..., None] ** 1.15 * np.array([92, 142, 138]))


def noise(cell):
    n = rng.random((h // cell + 2, w // cell + 2))
    y, x = np.mgrid[0:h, 0:w] / cell
    i, j = y.astype(int), x.astype(int)
    fy, fx = (y - i), (x - j)
    fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
    return (n[i, j] * (1 - fx) + n[i, j + 1] * fx) * (1 - fy) + (n[i + 1, j] * (1 - fx) + n[i + 1, j + 1] * fx) * fy


rags = 0.65 * noise(14) + 0.35 * noise(5)
torn = sail & (rags > np.quantile(rags[sail], 0.80))      # velas hechas jirones
grain = 0.6 * rng.random((h // 2, w // 2)).repeat(2, 0).repeat(2, 1) + 0.4 * noise(6)
grain = grain.argsort(axis=None).argsort().reshape(h, w) / grain.size
for i, gone in enumerate((0, 0.36, 0.66, 0.88)):
    out = np.dstack([tone * (1 - 0.1 * i) + 10 * i, ship[..., 3]])
    out[torn | (grain < gone), 3] = 0
    img = Image.fromarray(out.clip(0, 255).astype(np.uint8), "RGBA")
    img.quantize(64, method=Image.Quantize.FASTOCTREE).convert("RGBA").save(at(f"textures/entity/ghost_ship_{i}.png"), optimize=True)

# Farol: hierro y cristal encendido
lamp = np.zeros((32, 32, 4), np.uint8)
iron, warm, core = (28, 40, 42, 255), (196, 255, 214, 255), (240, 255, 244, 255)
lamp[:] = (0, 0, 0, 0)
lamp[0:6, 6:18] = iron
for x in range(0, 24, 6):
    lamp[6:13, x:x + 6] = iron
    lamp[7:12, x + 1:x + 5] = warm
    lamp[8:11, x + 2:x + 4] = core
lamp[13:20, 0:16] = iron
Image.fromarray(lamp, "RGBA").save(at("textures/entity/ghost_lantern.png"), optimize=True)

y, x = np.mgrid[0:32, 0:32] - 15.5
r = np.hypot(x, y) / 16
glow = np.dstack([np.full((32, 32), v) for v in (255, 255, 255)] + [255 * np.clip(1 - r, 0, 1) ** 2.2])
Image.fromarray(glow.astype(np.uint8), "RGBA").save(at("textures/particle/udaw_glow.png"), optimize=True)
print(f"{len(CREW)} tripulantes, {len(LAMPS)} faroles")
