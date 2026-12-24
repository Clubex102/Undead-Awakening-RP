"""Genera los sonidos de batalla lejana (sounds/distant/) a partir de los del addon.

De lejos se pierden los agudos y llega el eco: cada sonido se filtra y se le
suma una cola. Las descargas y el cuerpo a cuerpo van ya mezclados en un
archivo, para no lanzar decenas de sonidos desde el script.

Necesita ffmpeg, numpy y scipy. Uso: python3 tools/generate-distant-battle.py
"""
import os, subprocess
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "sounds")
OUT = os.path.join(ROOT, "distant")
SR = 32000
rng = np.random.default_rng(46)


def load(path, pitch=1.0):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", os.path.join(ROOT, path), "-ac", "1", "-ar", str(int(SR / pitch)), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy()


def far(x, cut, tail, wet):
    """Lejania: sin agudos y con eco."""
    n = int(SR * tail)
    echo = rng.normal(size=n) * np.exp(-np.linspace(0, 6.5, n))
    echo = sosfilt(butter(2, cut * 0.7, fs=SR, output="sos"), echo)
    echo /= np.sqrt((echo ** 2).sum())
    x = np.concatenate([x, np.zeros(n)])
    y = x + wet * fftconvolve(x, echo)[: len(x)]
    return sosfilt(butter(4, [70, cut], "band", fs=SR, output="sos"), y)


def mix(length, parts):
    out = np.zeros(int(SR * length))
    for at, gain, x in parts:
        i = int(at * SR)
        n = min(len(x), len(out) - i)
        out[i:i + n] += x[:n] * gain
    return out


def clash():
    """Choque de espadas: varios tonos que no casan entre si."""
    t = np.arange(int(SR * 0.5)) / SR
    base = rng.uniform(1300, 2100)
    x = sum(np.sin(2 * np.pi * base * k * t + rng.uniform(0, 6)) * np.exp(-t * d) * g for k, d, g in ((1, 11, 1), (1.47, 15, 0.8), (2.09, 20, 0.6), (2.56, 26, 0.4)))
    x[: SR // 200] += rng.normal(size=SR // 200) * 1.5
    return x * 0.3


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
    parts = [(rng.uniform(0, 5.2), rng.uniform(0.35, 1), clash()) for _ in range(15)]
    parts += [(rng.uniform(0, 4.6), rng.uniform(0.4, 0.9), shouts[rng.integers(7)]) for _ in range(6)]
    parts += [(rng.uniform(0, 4), rng.uniform(0.3, 0.6), groans[rng.integers(4)]) for _ in range(4)]
    save(f"melee{i + 1}", far(mix(6, parts), 2100, 1.5, 0.9), 0.6)
for i in range(2):
    save(f"scream{i + 1}", far(shouts[3 + i], 1700, 2, 1.3), 0.6)
save("horde", far(load("horde_sound.ogg", 0.85), 900, 2, 1.2), 0.7)
