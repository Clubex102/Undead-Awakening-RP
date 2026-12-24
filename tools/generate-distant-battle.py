"""Genera los sonidos de batalla lejana (sounds/distant/) a partir de los del addon.

No sintetiza nada: todo sale de grabaciones del addon. De lejos se pierden los
agudos y llega el eco, asi que cada sonido se filtra y se repite a si mismo,
cada vez mas flojo y apagado. Las descargas y el griterio van ya mezclados en
un archivo. Los golpes de metal son los de Minecraft y los lanza el script
(udaw.distant.blade y udaw.distant.shield en sound_definitions.json).

Necesita ffmpeg, numpy y scipy. Uso: python3 tools/generate-distant-battle.py
"""
import os, subprocess
import numpy as np
from scipy.signal import butter, sosfilt

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "sounds")
OUT = os.path.join(ROOT, "distant")
SR = 32000
rng = np.random.default_rng(46)


def load(path, pitch=1.0):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", os.path.join(ROOT, path), "-ac", "1", "-ar", str(int(SR / pitch)), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy()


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
