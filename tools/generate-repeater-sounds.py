#!/usr/bin/env python3
"""Sonido de recarga de la KALTHOFF y la LORENZONI, con trozos de reload3.ogg.

El frasco (destapar, verter, tapar) va entero y la bala se repite en cada tiro.
Los tiempos son los de RELOAD en generate-repeaters.mjs. La palanca no va aqui:
la pone scripts/repeaters.js (BP). Necesita ffmpeg con libvorbis.

Uso: python3 tools/generate-repeater-sounds.py
"""
import subprocess
from pathlib import Path
ITEMS=Path(__file__).resolve().parent.parent/'sounds/items'
FLASK=(0,2.85)
BALL=(3.52,3.95)                    # la bala entra en el 3,57 de reload3.ogg
LEAD=0.05
GUNS={'kalthoff':(9,3.2,0.5,8),'lorenzoni':(6,3.1,0.28,6)}
PITCH=(1,1.06,0.95,1.03,0.98,1.08,0.96,1.02)
for gun,(end,first,every,count) in GUNS.items():
    n=count+1
    parts=[f'[0:a]asplit={n}'+''.join(f'[s{i}]' for i in range(n)),
           f'[s0]atrim={FLASK[0]}:{FLASK[1]},afade=t=out:st={FLASK[1]-.1}:d=0.1[o0]']
    for i in range(count):
        p=PITCH[i];at=round((first+i*every-LEAD/p)*1000);cut=min(BALL[1]-BALL[0],every*p)
        parts.append(f'[s{i+1}]atrim={BALL[0]}:{BALL[0]+cut:.3f},asetpts=PTS-STARTPTS,asetrate={round(48000*p)},aresample=48000,afade=t=out:st={cut/p-.05:.3f}:d=0.05,adelay={at}:all=1[o{i+1}]')
    parts.append(''.join(f'[o{i}]' for i in range(n))+f'amix=inputs={n}:normalize=0:duration=longest,apad,atrim=0:{end}[out]')
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i',ITEMS/'reload3.ogg','-filter_complex',';'.join(parts),'-map','[out]','-map_metadata','-1','-c:a','libvorbis','-q:a','4',ITEMS/f'reload_{gun}.ogg'],check=True)
# Los mismos trozos sueltos: al rellenar, repeaters.js los pone uno a uno.
for name,(start,stop) in {'repeater_flask':FLASK,'repeater_ball':BALL}.items():
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i',ITEMS/'reload3.ogg','-af',f'atrim={start}:{stop},asetpts=PTS-STARTPTS,afade=t=out:st={stop-start-.05:.3f}:d=0.05','-map_metadata','-1','-c:a','libvorbis','-q:a','4',ITEMS/f'{name}.ogg'],check=True)
print('Recargas de la Kalthoff y la Lorenzoni montadas.')
