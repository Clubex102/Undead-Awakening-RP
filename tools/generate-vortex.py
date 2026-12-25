#!/usr/bin/env python3
"""Genera el vortice de la fortaleza y su resplandor.

  models/entity/vortex.geo.json      el embudo en 3D, para verlo de cerca
  textures/entity/vortex.png         sus espirales y las piedras que flotan
  textures/particle/udaw_vortex_*    lo mismo dibujado en particulas: glow (el
                                     resplandor del horizonte), beam (la luz que
                                     sube) y far (el embudo visto de lejos)

De lejos el juego no dibuja entidades, asi que scripts/vortex_glow.js cambia a las
particulas. La espiral se repite cada 120 grados: por eso las animaciones casan.

Uso: python3 tools/generate-vortex.py
"""
import json, math, os, random
from PIL import Image

RP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
TONES = [(230, 255, 240), (111, 240, 180), (31, 156, 120), (12, 74, 72)]
rnd = random.Random(2)
noise = lambda x, y, s: math.modf(abs(math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453))[0]


def tone(v):
    return 0 if v > .72 else 1 if v > .5 else 2 if v > .3 else 3 if v > .16 else None


def disc_value(rad, angle, seed, hole):
    if rad > 1 or rad < hole: return 0
    v = .5 + .5 * math.sin(angle * 3 + math.log(rad + .05) * 5.5 + seed)
    return (v * v * (1 - rad * .55) + (.25 if rad < .35 else 0)) * min(1, (1 - rad) * 5)


def shell_value(angle, v, seed):                        # v: 0 arriba, 1 abajo
    a = .5 + .5 * math.sin(angle * 3 + v * 9 + seed + math.sin(v * 7 + seed) * .6)
    return a ** 5 * min(1, v * 3) * min(1, (1 - v) * 2.4)


# ───────── Modelo ─────────
B = 16
GAP = .4                                                # entre el anverso y el reverso de cada plano, para que no parpadeen
SIZE = 512
atlas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
for n, (seed, hole) in enumerate(((0, 0), (2.4, .3))):
    for i in range(128):
        for j in range(128):
            a, b = i - 63.5, j - 63.5
            v = disc_value(math.hypot(a, b) / 64, math.atan2(b, a), seed, hole)
            k = tone(v * .92 + (noise(i >> 1, j >> 1, seed) - .5) * .16 if v else 0)
            if k is not None: atlas.putpixel((n * 128 + i, j), (*TONES[k], 255))
for n in range(3):
    for i in range(192):
        for j in range(96):
            v = shell_value(i / 192 * math.tau, j / 96, n * 2)
            k = tone(v * .95 + (noise(i >> 1, j >> 1, n) - .5) * .14 if v > .03 else 0)
            if k is not None: atlas.putpixel((i, 128 + n * 96 + j), (*TONES[k], 255))
for i in range(16):                                     # piedra negra con vetas y el ojo
    for j in range(16):
        c = 26 + int(noise(i >> 1, j >> 1, 9) * 20); vein = noise(i, j, 5) > .93
        atlas.putpixel((256 + i, j), (*((70, 200, 150) if vein else (c, c - 3, c + 6)), 255))
        atlas.putpixel((272 + i, j), (5, 4, 9, 255))
atlas.save(os.path.join(RP, "textures/entity/vortex.png"))


def face(u, v, w, h): return {"uv": [u, v], "uv_size": [w, h]}


bones = [{"name": "root", "pivot": [0, 0, 0]}]
for i in range(8):
    f = i / 7; R = (2.4 + f * f * 13) * B; y = round(f * 13 * B, 2); u = 128 if i > 4 else 0
    bones.append({"name": f"disc_{i}", "parent": "root", "pivot": [0, y, 0], "rotation": [round(math.sin(i * 1.7) * 4, 2), i * 29, round(math.cos(i * 2.1) * 4, 2)],
                  "cubes": [{"origin": [round(-R, 2), y - gap, round(-R, 2)], "size": [round(2 * R, 2), 0, round(2 * R, 2)], "uv": uv}
                            for gap, uv in ((0, {"up": face(u, 0, 128, 128)}), (GAP, {"down": face(u, 128, 128, -128)}))]})
SIDES, PARTS = 12, 4
SHELLS = [(1.6, 9, 13), (2.4, 12.5, 14), (3.4, 16, 14.5)]
for n, (a, b, h) in enumerate(SHELLS):
    bones.append({"name": f"shell_{n}", "parent": "root", "pivot": [0, 0, 0]})
    tilt = round(math.degrees(math.atan2(b - a, h)), 2); long = math.hypot(b - a, h) * B
    for i in range(SIDES):
        cubes = []
        for part in range(PARTS):                       # en tramos: abajo el embudo es mas estrecho
            w = round(2 * (a + (b - a) * (part + 1) / PARTS) * math.tan(math.pi / SIDES) * B, 2); u, v, tall = i * 192 // SIDES, 128 + n * 96 + 96 * (PARTS - 1 - part) // PARTS, 96 // PARTS
            cubes += [{"origin": [-w / 2, round(long * part / PARTS, 2), round(-a * B + gap, 2)], "size": [w, round(long / PARTS, 2), 0], "pivot": [0, 0, round(-a * B, 2)], "rotation": [tilt, 0, 0], "uv": uv}
                      for gap, uv in ((0, {"north": face(u, v, 16, tall)}), (GAP, {"south": face(u + 16, v, -16, tall)}))]
        bones.append({"name": f"shell_{n}_{i}", "parent": f"shell_{n}", "pivot": [0, 0, 0], "rotation": [0, i * 360 / SIDES, 0], "cubes": cubes})
stone = {s: face(256, 0, 16, 16) for s in ("north", "south", "east", "west", "up", "down")}
dark = {s: face(272, 0, 16, 16) for s in stone}
for n in range(2):
    cubes = []
    for i in range(12):
        t = i * 2.4 + n; rad = (5.5 + rnd.random() * 8) * B; s = round((.5 + rnd.random()) * B); y = (-2 + rnd.random() * 13) * B
        x, z = math.cos(t) * rad, math.sin(t) * rad; o = [round(x - s / 2, 1), round(y, 1), round(z - s / 2, 1)]
        cubes.append({"origin": o, "size": [s, s, s], "pivot": [o[0] + s / 2, o[1] + s / 2, o[2] + s / 2], "rotation": [i * 37 % 90, i * 53 % 90, 0], "uv": stone})
    bones.append({"name": f"stones_{n}", "parent": "root", "pivot": [0, 0, 0], "cubes": cubes})
bones.append({"name": "eye", "parent": "root", "pivot": [0, 0, 0], "cubes": [
    {"origin": [-20, -20, -20], "size": [40, 40, 40], "pivot": [0, 0, 0], "rotation": q, "uv": dark} for q in ([0, 0, 0], [45, 0, 45], [0, 45, 45])]})
geo = {"format_version": "1.12.0", "minecraft:geometry": [{"description": {
    "identifier": "geometry.udaw_vortex", "texture_width": SIZE, "texture_height": SIZE,
    "visible_bounds_width": 40, "visible_bounds_height": 40, "visible_bounds_offset": [0, 6, 0]}, "bones": bones}]}


def write(path, data):
    with open(os.path.join(RP, path), "w", encoding="utf-8", newline="\n") as out: json.dump(data, out, indent=2); out.write("\n")


write("models/entity/vortex.geo.json", geo)
spin = {f"disc_{i}": {"rotation": [0, f"query.life_time * {150 - i * 13}", 0]} for i in range(8)}
spin.update({f"shell_{n}": {"rotation": [0, f"query.life_time * {110 - n * 25}", 0]} for n in range(3)})
spin.update({f"stones_{n}": {"rotation": [0, f"query.life_time * {(14, -9)[n]}", 0], "position": [0, f"math.sin(query.life_time * {(40, 31)[n]}) * 10", 0]} for n in range(2)})
spin["eye"] = {"rotation": ["query.life_time * 23", "query.life_time * 37", 0], "scale": "1 + math.sin(query.life_time * 110) * 0.06"}
write("animations/vortex.animation.json", {"format_version": "1.8.0", "animations": {"animation.udaw_vortex.spin": {"loop": True, "bones": spin}}})
write("render_controllers/vortex.render_controllers.json", {"format_version": "1.8.0", "render_controllers": {"controller.render.udaw_vortex": {
    "geometry": "Geometry.default", "materials": [{"*": "Material.default"}], "textures": ["Texture.default"], "ignore_lighting": True}}})
write("entity/vortex.entity.json", {"format_version": "1.10.0", "minecraft:client_entity": {"description": {
    "identifier": "udaw:vortex", "materials": {"default": "entity_alphatest"}, "textures": {"default": "textures/entity/vortex"},
    "geometry": {"default": "geometry.udaw_vortex"}, "animations": {"spin": "animation.udaw_vortex.spin"}, "scripts": {"animate": ["spin"]},
    # Mas alla de NEAR (scripts/vortex_glow.js) lo sustituye la particula
    "render_controllers": [{"controller.render.udaw_vortex": "query.distance_from_camera < 66"}]}}})

# ───────── Particulas ─────────
FRAMES, CELL = 10, 64
sheet = Image.new("RGBA", (CELL, CELL * FRAMES), (0, 0, 0, 0))
span = 32.0                                             # bloques que ocupa el dibujo
for frame in range(FRAMES):
    turn = frame / FRAMES * math.tau / 3
    depth = {}
    def dot(x, y, z, k):                                # vista de lado, un poco desde abajo
        sx, sy = int((x / span + .5) * CELL), int(CELL - 14 - (y + z * .16) / span * CELL)
        if 0 <= sx < CELL and 0 <= sy < CELL and depth.get((sx, sy), (99,))[0] > z: depth[sx, sy] = (z, k)
    for i in range(8):
        f = i / 7; R = 2.4 + f * f * 13
        for a in range(0, 360, 2):
            for q in range(1, 40):
                rad = q / 40; t = math.radians(a); k = tone(disc_value(rad, t + turn, i * 1.1, .3 if i > 4 else 0))
                if k is not None: dot(math.cos(t) * rad * R, f * 13, math.sin(t) * rad * R, k)
    for n, (a0, b0, h) in enumerate(SHELLS):
        for a in range(0, 360, 1):
            for q in range(80):
                v = q / 80; t = math.radians(a); k = tone(shell_value(t + turn, 1 - v, n * 2) * 1.05)
                rad = a0 + (b0 - a0) * v
                if k is not None: dot(math.cos(t) * rad, v * h, math.sin(t) * rad, k)
    for x in range(-2, 2):
        for y in range(-2, 2): depth[CELL // 2 + x, CELL - 14 + y] = (-99, None)
    for (x, y), (_, k) in depth.items(): sheet.putpixel((x, frame * CELL + y), (5, 4, 9, 255) if k is None else (*TONES[k], 255))
sheet.save(os.path.join(RP, "textures/particle/udaw_vortex_far.png"))

curtain = [.6 + .4 * math.sin(i * .55) + rnd.uniform(-.18, .18) for i in range(64)]
glow, beam = Image.new("RGBA", (64, 128)), Image.new("RGBA", (32, 128))
for x in range(64):
    for y in range(128):
        dx, v = (x - 31.5) / 32, y / 127
        halo = max(0, 1 - math.hypot(dx * 1.05, (v - .86) / .42)) ** 1.7 * .62
        ray = max(0, 1 - abs(dx) / (.10 + .10 * (1 - v))) ** 1.3 * min(1, v / .55) ** 1.2 * .75
        veil = max(0, 1 - abs(dx) / .8) ** 1.2 * max(0, curtain[x]) * min(1, v / .6) ** 2 * .20
        a = round(min(1, (halo + ray + veil) * min(1, (1 - v) / .12)) * 14) / 14; k = min(1, ray * 1.3)
        glow.putpixel((x, y), (int(40 + k * 130), int(222 + k * 25), int(128 + k * 52), int(a * 255)))
for x in range(32):
    for y in range(128):
        d = 1 - abs(x - 15.5) / 16; a = d ** 2.2 * (y / 127) ** 1.1 * (.8 + .35 * noise(x >> 1, y >> 2, 3)); a = min(1, round(a * 12) / 12)
        beam.putpixel((x, y), (int(40 + d ** 5 * 130), 230, int(130 + d ** 5 * 55), int(a * 255)))
glow.save(os.path.join(RP, "textures/particle/udaw_vortex_glow.png")); beam.save(os.path.join(RP, "textures/particle/udaw_vortex_beam.png"))


def particle(name, material, size, uv, life, alpha, facing="rotate_y", **extra):
    base = {"minecraft:emitter_rate_instant": {"num_particles": 1}, "minecraft:emitter_lifetime_once": {"active_time": .1}, "minecraft:emitter_shape_point": {}, "minecraft:particle_initial_speed": 0}
    base.update(extra)
    write(f"particles/{name}.particle.json", {"format_version": "1.10.0", "particle_effect": {
        "description": {"identifier": f"udaw:{name}", "basic_render_parameters": {"material": material, "texture": uv.pop("texture")}},
        "components": {**base, "minecraft:particle_lifetime_expression": {"max_lifetime": life},
                       "minecraft:particle_appearance_billboard": {"size": size, "facing_camera_mode": facing, "uv": uv},
                       **({"minecraft:particle_appearance_tinting": {"color": [1, 1, 1, alpha]}} if alpha else {})}}})


plain = lambda name, w, h: {"texture": f"textures/particle/{name}", "texture_width": w, "texture_height": h, "uv": [0, 0], "uv_size": [w, h]}
wave = "variable.alpha * math.sin(180 * variable.particle_age / variable.particle_lifetime)"
half = ["variable.wide / 2", "variable.tall / 2"]
particle("vortex_glow", "particles_add", half, plain("udaw_vortex_glow", 64, 128), 1.6, wave)
particle("vortex_beam", "particles_add", half, plain("udaw_vortex_beam", 32, 128), 1.6, wave)
# Dura algo mas de un segundo: la siguiente ya esta puesta cuando se va
particle("vortex_far", "particles_alpha", half, {"texture": "textures/particle/udaw_vortex_far", "texture_width": CELL, "texture_height": CELL * FRAMES,
         "flipbook": {"base_UV": [0, 0], "size_UV": [CELL, CELL], "step_UV": [0, CELL], "frames_per_second": FRAMES, "max_frame": FRAMES, "loop": True}}, 1.1, None)
particle("vortex_motes", "particles_alpha", ["0.05 + variable.particle_random_1 * 0.1"] * 2, plain("udaw_vortex_mote", 4, 4), "1.5 + variable.particle_random_2 * 1.5",
         "1 - variable.particle_age / variable.particle_lifetime", "lookat_xyz", **{
             "minecraft:emitter_rate_instant": None, "minecraft:emitter_rate_steady": {"spawn_rate": 14, "max_particles": 60}, "minecraft:emitter_lifetime_once": {"active_time": 2},
             "minecraft:emitter_shape_point": None, "minecraft:emitter_shape_disc": {"radius": 13, "plane_normal": [0, 1, 0], "direction": "inwards"},
             "minecraft:particle_initial_speed": "1 + variable.particle_random_3 * 2", "minecraft:particle_motion_dynamic": {"linear_acceleration": [0, 1.6, 0]}})
mote = Image.new("RGBA", (4, 4), (*TONES[1], 255)); mote.save(os.path.join(RP, "textures/particle/udaw_vortex_mote.png"))
p = os.path.join(RP, "particles/vortex_motes.particle.json"); d = json.load(open(p)); c = d["particle_effect"]["components"]
d["particle_effect"]["components"] = {k: v for k, v in c.items() if v is not None}; write("particles/vortex_motes.particle.json", d)
print("vortice:", len(bones), "huesos")
