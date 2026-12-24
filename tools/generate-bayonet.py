"""Genera el arcabuz con bayoneta: una version por espada vanilla y estado del arma.

Resource pack: geometria, texturas (la del arcabuz con la espada al lado),
iconos y attachables. Behavior pack (si se da su ruta): los items, copiados de
los tres del arcabuz. Si cambias esos, vuelve a ejecutarlo.

Necesita pillow. Uso:
  python3 tools/generate-bayonet.py CARPETA_ESPADAS RUTA_BP
  CARPETA_ESPADAS contiene wood.png, stone.png... (las espadas vanilla)
"""
import copy, json, os, re, sys
from PIL import Image

R = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "")
SWORDS, BP = sys.argv[1], sys.argv[2]
MATERIALS = {"wood": "wooden", "stone": "stone", "copper": "copper", "iron": "iron", "gold": "golden", "diamond": "diamond", "netherite": "netherite"}
STATES = {"": ("arcabuz.attachable.json", "arcabuzdefault.json"), "_loaded": ("arcabuzloaded.json", "arcabuzloaded.json"), "_unusable": ("arcabuzunusable.json", "arcabuzunusable.json")}
load = lambda p: json.load(open(p, encoding="utf-8-sig"))


def save(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(json.dumps(data, indent=2, ensure_ascii=False) + "\n")


sword = {m: Image.open(os.path.join(SWORDS, m + ".png")).convert("RGBA") for m in MATERIALS}
solid = lambda x, y: 0 <= x < 16 and 0 <= y < 16 and sword["iron"].getpixel((x, y))[3] > 99

# ───────── Geometria: el arcabuz y la espada bajo la boca del canon ─────────
K = 0.62                            # tamaño de cada pixel de la espada
GRIP = [1.195, 3.4, -10.5]          # empuñadura
geo = load(R + "models/entity/arcabuz.geo.json")
model = geo["minecraft:geometry"][0]
model["description"].update(identifier="geometry.udaw.arquebus_bayonet", texture_width=32, texture_height=32, visible_bounds_width=5, visible_bounds_height=4)
cubes = []
for y in range(16):
    for x in range(16):
        if not solid(x, y): continue
        uv = {"uv": [16 + x / 4 + .02, y / 4 + .02], "uv_size": [.21, .21]}
        faces = {"east": uv, "west": uv}
        # solo las caras que se ven
        for name, (dx, dy) in dict(up=(0, -1), down=(0, 1), north=(1, 0), south=(-1, 0)).items():
            if not solid(x + dx, y + dy): faces[name] = uv
        cubes.append({"origin": [round(v, 4) for v in (GRIP[0] - .35, GRIP[1] + (12.5 - y) * K, GRIP[2] - (x - 1.5) * K)], "size": [.7, K, K], "uv": faces})
# la espada del icono va en diagonal: 45 grados la ponen paralela al canon
model["bones"].append({"name": "bayonet", "parent": "root_item", "pivot": GRIP, "rotation": [45, 0, 0], "cubes": cubes})
save(R + "models/entity/arcabuz_bayonet.geo.json", geo)

# ───────── Texturas, iconos, attachables e items ─────────
gun = Image.open(R + "textures/items/texturearquebus.png").convert("RGBA")
icon = Image.open(R + "textures/items/arcabuz.png").convert("RGBA")
names = {}
for m, vanilla in MATERIALS.items():
    sheet = Image.new("RGBA", (128, 128)); sheet.paste(gun, (0, 0)); sheet.paste(sword[m], (64, 0))
    sheet.save(R + f"textures/items/arcabuz_bayonet_{m}_model.png")
    # Icono: el arma un poco mas arriba y la hoja debajo, asomando a la izquierda
    ic = Image.new("RGBA", (16, 16)); ic.paste(icon, (0, -2))
    blade = [sword[m].getpixel(p) for p in ((13, 1), (12, 2), (11, 3), (10, 4), (9, 5), (8, 6))]
    edge = sword[m].getpixel((14, 0))
    for i, c in enumerate(blade): ic.putpixel((i + 1, 9), c); ic.putpixel((i, 10), edge if i == 0 else c)
    for y in (8, 9, 10, 11): ic.putpixel((7, y), sword[m].getpixel((3, 9)))
    ic.save(R + f"textures/items/arcabuz_bayonet_{m}.png")
    names[f"arcabuz_bayonet_{m}"] = {"textures": f"textures/items/arcabuz_bayonet_{m}"}

    for state, (att, item) in STATES.items():
        id = f"udaw:arcabuz_bayonet_{m}{state}"
        a = load(R + "attachables/" + att); d = a["minecraft:attachable"]["description"]
        d.update(identifier=id, item={id: list(d["item"].values())[0]}, textures={"default": f"textures/items/arcabuz_bayonet_{m}_model"}, geometry={"default": "geometry.udaw.arquebus_bayonet"})
        save(R + f"attachables/arcabuz_bayonet/{m}{state}.json", a)
        i = load(f"{BP}/items/{item}"); d = i["minecraft:item"]; c = d["components"]
        d["description"].update(identifier=id, menu_category={"category": "none"})
        c["minecraft:icon"] = f"arcabuz_bayonet_{m}"
        c["minecraft:display_name"] = {"value": f"%item.udaw.arcabuz\n§7+ %item.{vanilla}_sword.name\n§e%item.udaw.flintlockgun.description"}
        save(f"{BP}/items/arcabuz_bayonet/{m}{state}.json", i)

path = R + "textures/item_texture.json"
text = re.sub(r'        "arcabuz_bayonet_\w+": \{[^}]*\},\n', "", open(path, encoding="utf-8").read())
block = "".join(f'        "{k}": {{\n            "textures": "{v["textures"]}"\n        }},\n' for k, v in names.items())
text = text.replace('        "arcabuz":{', block + '        "arcabuz":{', 1)
json.loads(text)
open(path, "w", encoding="utf-8").write(text)
