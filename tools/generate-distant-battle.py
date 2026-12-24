"""Genera los sonidos lejanos (batallas y barco fantasma, sounds/distant/) a partir de los del addon.

No sintetiza nada: todo sale de grabaciones del addon y de Minecraft. De lejos se pierden los
agudos y llega el eco, asi que cada sonido se filtra y se repite a si mismo,
cada vez mas flojo y apagado. Las descargas y el griterio van ya mezclados en
un archivo; los golpes de metal van sueltos (blade, shield) y los lanza el script.

Los golpes son los de Minecraft. Para rehacerlos hace falta el repositorio
Mojang/bedrock-samples y decir donde esta: VANILLA=<ruta>/resource_pack/sounds
Sin esa variable se dejan como estan.

Necesita ffmpeg, numpy y scipy. Uso: python3 tools/generate-distant-battle.py
"""
import os, struct, subprocess
import numpy as np
from scipy.signal import butter, sosfilt

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "sounds")
OUT = os.path.join(ROOT, "distant")
SR = 32000
rng = np.random.default_rng(46)


def load(path, pitch=1.0):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", os.path.join(ROOT, path), "-ac", "1", "-ar", str(int(SR / pitch)), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy()


def vanilla(path, pitch=1.0):
    """Lee un .fsb de Minecraft (FSB5 con audio FADPCM)."""
    d = open(os.path.join(os.environ["VANILLA"], path + ".fsb"), "rb").read()
    head, names, _, mode = struct.unpack_from("<4I", d, 12)
    assert d[:4] == b"FSB5" and mode == 16, path
    h = struct.unpack_from("<Q", d, 60)[0]
    rate = {8: 44100, 9: 48000}.get((h >> 1) & 15) or struct.unpack_from("<I", d, 72)[0]
    channels = ((h >> 5) & 3) + 1
    table = [(0, 0), (60, 0), (122, 60), (115, 52), (98, 55), (0, 0), (0, 0)]
    data, out = d[60 + head + names:], [[] for _ in range(channels)]
    for f in range(len(data) // 140):
        b = data[f * 140:f * 140 + 140]
        coefs, shifts = struct.unpack_from("<2I", b)
        h1, h2 = struct.unpack_from("<2h", b, 8)
        for i in range(8):
            c1, c2 = table[((coefs >> (i * 4)) & 15) % 7]
            shift = 22 - ((shifts >> (i * 4)) & 15)
            for word in struct.unpack_from("<4I", b, 12 + 16 * i):
                for k in range(8):
                    n = (word >> (k * 4)) & 15
                    n = (((n - 16 if n > 7 else n) << 28) >> shift) - h2 * c2 + h1 * c1
                    h1, h2 = max(-32768, min(32767, n >> 6)), h1
                    out[f % channels].append(h1)
    size = min(map(len, out))
    x = np.mean([np.array(c[:size]) for c in out], 0)[: h >> 34] / 32768
    t = np.arange(0, len(x) - 1, rate * pitch / SR)
    return np.interp(t, np.arange(len(x)), x)


def far(x, cut, tail, wet):
    """Lejania: sin agudos y con ecos hechos con el propio sonido."""
    low = lambda y, c: sosfilt(butter(2, c, fs=SR, output="sos"), y)
    out = np.concatenate([x, np.zeros(int(SR * tail))])
    at, gain, y = 0.0, wet * 0.5, x
    while True:
        at += rng.uniform(0.09, 0.19)              # rebotes irregulares: lomas y arboles
        if at >= tail:
            break
        y = low(y, max(260, cut * (1 - 0.6 * at / tail)))
        i = int(at * SR)
        out[i:i + len(y)] += y[: len(out) - i] * gain
        gain *= 0.8
    return sosfilt(butter(4, [70, cut], "band", fs=SR, output="sos"), out)


def mix(length, parts):
    out = np.zeros(int(SR * length))
    for at, gain, x in parts:
        i = int(at * SR)
        n = min(len(x), len(out) - i)
        out[i:i + n] += x[:n] * gain
    return out


def save(name, x, peak):
    x = x * (peak / np.abs(x).max())
    fade = int(SR * 0.25)
    x[-fade:] *= np.linspace(1, 0, fade)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-c:a", "libvorbis", "-q:a", "2", os.path.join(OUT, name + ".ogg")], input=x.astype(np.float32).tobytes(), check=True)


os.makedirs(OUT, exist_ok=True)
shots = [load("items/arcabusshot.ogg", p) for p in (0.82, 0.9, 1.0)] + [load("items/flintlockshoot.ogg", 0.9)]
for i in range(3):
    save(f"shot{i + 1}", far(shots[i + (i == 2)], 1300, 1.6, 1.1), 0.75)
for i, n in enumerate((8, 11)):
    parts = [(abs(rng.normal(0.35, 0.28)), rng.uniform(0.4, 1), shots[rng.integers(4)]) for _ in range(n)]
    save(f"volley{i + 1}", far(mix(3.2, parts), 1200, 1.8, 1.1), 0.9)
for i, p in enumerate((0.7, 0.8)):
    save(f"cannon{i + 1}", far(load("mob/cannon/cannonshoot.ogg", p)[: int(SR * 3)], 650, 2.4, 1.4), 0.95)
shouts = [load(f"mob/pillager/{f}.ogg", 0.95) for f in ("hurt1", "hurt2", "hurt3", "death1", "death2", "idle2", "idle4")]
groans = [load(f"mob/zombie/say{k}.ogg", 0.9) for k in (1, 2, 3, 5)]
for i in range(3):
    parts = [(rng.uniform(0, 4.6), rng.uniform(0.4, 0.9), shouts[rng.integers(7)]) for _ in range(8)]
    parts += [(rng.uniform(0, 4), rng.uniform(0.4, 0.8), groans[rng.integers(4)]) for _ in range(6)]
    save(f"melee{i + 1}", far(mix(6, parts), 2100, 1.5, 0.9), 0.6)
for i in range(2):
    save(f"scream{i + 1}", far(shouts[3 + i], 1700, 2, 1.3), 0.6)
save("charge", far(load("mob/zombie/cuirassier_charge.ogg", 0.9), 1300, 2, 1.1), 0.75)
save("horde", far(load("horde_sound.ogg", 0.85), 900, 2, 1.2), 0.7)

if os.environ.get("VANILLA"):
    blades = [("random/anvil_land", 1.25), ("random/anvil_land", 1.5), ("item/trident/ground_impact1", 0.75), ("item/trident/ground_impact2", 0.75), ("mob/irongolem/hit1", 1.1), ("mob/irongolem/hit3", 1.2), ("block/iron_door/close1", 1.2)]
    for i, (name, pitch) in enumerate(blades):
        # Sin graves: si no, tras el filtro solo quedaria un golpe sordo
        hit = sosfilt(butter(4, 700, "high", fs=SR, output="sos"), vanilla(name, pitch))
        save(f"blade{i + 1}", far(hit, 1900, 1.4, 1.1), 0.5)
    for i in range(3):
        save(f"shield{i + 1}", far(vanilla(f"item/shield/block{i + 1}", 0.8), 1300, 1.4, 1.1), 0.34)
    # Barco fantasma: la campana y la madera que cruje (una puerta, muy despacio)
    for i in range(2):
        save(f"ship_bell{i + 1}", far(vanilla(f"block/bell/bell_use0{i + 1}", 0.62), 1500, 2.6, 0.9), 0.6)
    for i, (name, pitch) in enumerate((("random/door_open", 0.3), ("random/door_close", 0.34), ("random/door_open", 0.24))):
        save(f"ship_creak{i + 1}", far(vanilla(name, pitch), 1500, 1.4, 0.9), 0.5)
