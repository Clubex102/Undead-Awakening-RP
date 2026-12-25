#!/usr/bin/env python3
"""Modelos, texturas e iconos de la KALTHOFF y la LORENZONI.

Salen de las piezas del arcabuz y la flintlock: aqui se cambian el cajon, la
llave y los adornos, y se anade la palanca. El frasco, la bala y la polvora de
la recarga son los del arcabuz. No edites a mano los archivos que escribe.

Uso: python3 tools/generate-repeaters.py (y despues generate-repeaters.mjs)
"""
import json,math,random,sys
from pathlib import Path
from PIL import Image
# Modelos y texturas retocados a mano por el equipo: solo se rehacen con --rehacer.
REMAKE='--rehacer' in sys.argv
RP=Path(__file__).resolve().parent.parent
BIND='q.item_slot_to_bone_name(c.item_slot)'
W=[(74,55,30),(94,70,38),(115,85,50),(126,94,52),(146,108,62)]
ST=[(108,111,112),(140,144,146),(168,172,182),(188,193,200),(222,226,230)]
BR=[(120,84,34),(160,116,48),(188,142,62),(208,166,84),(236,206,128)]
DK=[(44,44,48),(58,58,62),(72,72,78)]
COLORS={'B':BR[3],'b':BR[1],'S':ST[4],'s':ST[1],'D':DK[0],'I':(232,222,196),'W':W[0]}
PROPS={'root_item2':'flask','root_item3':'ball','root_item4':'powder'}
class G:
    def __init__(s,src,tex,seed):
        s.old={b['name']:b for b in json.load(open(RP/f'models/entity/{src}.geo.json'))['minecraft:geometry'][0]['bones']}
        s.im=Image.new('RGBA',(256,256));s.im.paste(Image.open(RP/f'textures/items/{tex}.png').convert('RGBA'),(0,0))
        s.x,s.y,s.row=66,0,0;s.r=random.Random(seed);s.bones=[]
    def tile(s,w,h,m,pat=None,shade=0):
        w=max(1,min(60,round(w/.28)));h=max(1,round(h/.28))
        if s.x+w>256:s.x=66;s.y+=s.row+1;s.row=0
        P={'w':W,'s':ST,'b':BR,'d':DK}[m];X,Y=s.x,s.y;ph=s.r.random()*6
        for i in range(w):
            for j in range(h):
                if m=='w':v=1.6+1.5*math.sin(i*.55+ph+j*.9)+s.r.choice([-.7,0,0,.7])
                elif m=='d':v=s.r.random()*2.4
                else:v=(3.4 if j==0 and h>1 else 2.3 if j<h-1 else 1)+1.1*math.sin(i*.35+ph)*(.8 if w>6 else .3)+s.r.choice([-.4,0,.4])
                c=P[max(0,min(len(P)-1,round(v+shade)))]
                if pat and j<len(pat) and i<len(pat[j]):c=COLORS.get(pat[j][i],c)
                s.im.putpixel((X+i,Y+j),c+(255,))
        s.x+=w+1;s.row=max(s.row,h);return{'uv':[X/4,Y/4],'uv_size':[w/4,h/4]}
    def cube(s,o,z,m,rot=None,piv=None,pat={}):
        w,h,d=z;c={'origin':o,'size':z,'uv':{}}
        for f,(a,b) in dict(north=(w,h),south=(w,h),east=(d,h),west=(d,h),up=(w,d),down=(w,d)).items():
            c['uv'][f]=s.tile(a,b,m,pat.get(f),{'up':.6,'down':-.9}.get(f,0))
        if rot:c['rotation']=rot;c['pivot']=piv or [o[i]+z[i]/2 for i in range(3)]
        return c
    def save(s,n,arquebus,shift):
        """`shift`: donde va la textura del arcabuz dentro de la hoja, en unidades de uv."""
        if shift:s.im.paste(Image.open(RP/'textures/items/texturearquebus.png').convert('RGBA'),(shift*4,shift*4))
        for old,name in PROPS.items():
            cubes=json.loads(json.dumps(arquebus[old]['cubes']))
            for c in cubes:
                for f in c['uv'].values():f['uv']=[v+shift for v in f['uv']]
            s.bones.append({'name':name,'parent':'root_item','pivot':arquebus[old]['pivot'],'cubes':cubes})
        geo={'format_version':'1.16.0','minecraft:geometry':[{'description':{'identifier':f'geometry.udaw.{n}','texture_width':64,'texture_height':64,'visible_bounds_width':4,'visible_bounds_height':3.5,'visible_bounds_offset':[0,1.25,0]},'bones':s.bones}]}
        if not REMAKE: return
        (RP/f'models/entity/{n}.geo.json').write_text(json.dumps(geo,indent='\t')+'\n');s.im.save(RP/f'textures/items/{n}.png')
# ───── Kalthoff sobre el arcabuz
k=G('arcabuz','texturearquebus',3);c=k.old['root_item']['cubes'];K=k.cube
keep=[c[i] for i in(0,21,23,24,25,26,27,28)]
eng=['BBBBBBBBBBBBBBBBBBBBBB','B....................B','B..B..............B..B','B.B.B...BB.BB....B.B.B','B..B...B..B..B....B..B','B.B.B...BB.BB....B.B.B','B..B..............B..B','B....................B','BBBBBBBBBBBBBBBBBBBBBB']
rec=K([-.45,4.15,.4],[3.3,2.75,6.2],'s',pat={'west':eng,'east':eng})
cu=keep+[rec,
 K([.2,6.85,.2],[2,.5,4.2],'s'),
 K([.05,4.55,-12.95],[2.3,3.1,.55],'b'),K([.05,4.75,-7.6],[2.3,2.4,.55],'b'),K([.02,4.45,-3.3],[2.36,2.5,.55],'b'),
 K([.98,7.4,-12.6],[.45,.55,.6],'b'),
 # tubo de balas bajo el cañon
 K([.72,3.95,-12.3],[.96,.96,9.4],'d'),K([.66,3.88,-12.6],[1.08,1.08,.5],'b'),
 # cantonera y placa de la culata
 K([-.2,3.0,15.55],[2.8,3.45,.5],'b'),K([-.18,4.0,11.9],[.1,1.6,2.8],'b',pat={'east':['BBBBBBBBBB','BIIBIIBIIB','BIBBBIBBIB','BIIBIIBIIB','BBBBBBBBBB'],'west':['BBBBBBBBBB','BIIBIIBIIB','BIBBBIBBIB','BIIBIIBIIB','BBBBBBBBBB']}),
 # llave: placa, rueda, cazoleta, pie de gato fino como el del arcabuz
 K([-.95,4.5,1.0],[.55,1.9,4.9],'s'),K([-1.3,4.55,2.6],[.4,1.75,1.75],'s',pat={'west':['.BBBB.','BD..DB','B.BB.B','B.BB.B','BD..DB','.BBBB.'],'east':['.BBBB.','BD..DB','B.BB.B','B.BB.B','BD..DB','.BBBB.']}),
 K([-1.5,6.45,2.55],[1.3,.5,1.5],'s'),
 K([-1.2,5.9,5.0],[.4,2.6,.36],'s',[-20,0,0],[-1,5.9,5.2]),K([-1.2,8.1,5.75],[.4,1.1,.36],'s',[38,0,0],[-1,8.2,5.9]),K([-1.2,8.75,4.3],[.4,.4,1.35],'s',[-12,0,0]),K([-1.4,8.1,3.55],[.8,.95,.95],'s',[-20,0,0]),K([-1.25,7.7,3.45],[.5,.55,.55],'d',[-20,0,0]),
 K([1.05,2.7,4.9],[.3,1.6,.36],'s',[-22,0,0])]
k.bones=[{'name':'root_item','binding':BIND,'pivot':k.old['root_item']['pivot'],'cubes':cu},{'name':'lever','parent':'root_item','pivot':[1.2,4.1,2.2],'cubes':[
 K([.8,3.45,1.8],[.8,.8,.8],'b'),K([.95,1.9,1.95],[.5,1.7,.5],'b'),K([.95,1.75,2.2],[.5,.42,5.2],'b'),K([.95,1.95,7.1],[.5,.42,1.5],'b',[-32,0,0],[1.2,2.1,7.1]),K([.85,2.6,8.1],[.7,.7,.7],'b')]}]
k.save('kalthoff',k.old,0)
# ───── Lorenzoni sobre la flintlock (cañon en +x del modelo)
l=G('flintlock','texture_gun',5);c=l.old['root_item']['cubes'];K=l.cube
wreath=['BBBBBBBBB','B.b...b.B','B..b.b..B','B.bbDbb.B','BbbDDDbbB','B.bbDbb.B','B..b.b..B','B.b...b.B','BBBBBBBBB']
cu=[c[i] for i in(4,13,14,15,16,17,18,19,20,21)]
cu+=[K([-4.75,5.95,-.98],[2.6,2.3,1.96],'b',pat={'north':['bbbbbbbbb','b.......b','b.b.b.b.b','b..b.b..b','b.b.b.b.b','b.......b','bbbbbbbbb'],'south':['bbbbbbbbb']}),
 K([-5.05,6.35,-.8],[.5,1.6,1.6],'s'),K([-2.3,6.5,-.9],[.45,1.5,1.8],'s'),
 K([-.4,6.95,-.82],[.3,.95,1.6],'b'),
 K([-4.7,8.15,-.45],[2.4,.3,.9],'b'),
 K([-4.05,5.6,-.3],[1.2,.4,.6],'b'),
 # guardamonte y gatillo
 K([-3.0,4.75,-.2],[.25,1.3,.4],'b'),K([-4.6,4.6,-.2],[1.85,.25,.4],'b'),K([-4.85,4.7,-.2],[.35,.25,.4],'b'),K([-4.0,4.85,-.1],[.2,1.0,.2],'s',[0,0,-18]),
 # llave de chispa a la derecha, fina como la del arcabuz
 K([-4.9,6.5,-1.3],[2.7,1.2,.35],'s'),K([-4.75,7.3,-1.45],[.3,1.7,.3],'s',[0,0,16],[-4.6,7.3,-1.3]),K([-5.05,8.85,-1.45],[1.05,.28,.3],'s',[0,0,8]),K([-4.35,8.35,-1.55],[.7,.6,.5],'s',[0,0,-12]),K([-3.75,8.4,-1.45],[.35,.35,.3],'d',[0,0,-12]),K([-3.4,7.6,-1.5],[1.1,.3,.6],'b'),K([-2.75,7.85,-1.4],[.26,1.5,.45],'s',[0,0,-14]),
 # punto de mira
 K([1.95,8.2,-.12],[.3,.3,.24],'b')]
l.bones=[{'name':'root_item','binding':BIND,'pivot':l.old['root_item']['pivot'],'rotation':[0,90,0],'cubes':cu},{'name':'lever','parent':'root_item','pivot':[-3.45,7.1,1.0],'cubes':[
 K([-4.35,6.2,.98],[1.8,1.8,.32],'s',pat={'south':['.DDDD.','D....D','D.BB.D','D.BB.D','D....D','.DDDD.']}),K([-3.7,6.85,1.28],[.5,.5,.3],'b'),K([-6.1,6.9,1.34],[2.7,.4,.3],'s'),K([-6.6,6.75,1.22],[.7,.7,.7],'w')]}]
l.save('lorenzoni',k.old,48)

# ───── Iconos: los de siempre, con laton y palanca
def icon(src,out,put):
    im=Image.open(RP/f'textures/items/{src}.png').convert('RGBA')
    for c,cells in put.items():
        for x,y in cells:im.putpixel((x,y),COLORS[c]+(255,))
    im.save(RP/f'textures/items/{out}.png')
icon('arcabuz','kalthoff_icon',{'B':[(0,6),(0,7),(5,7),(8,6),(9,6),(8,8),(15,6),(15,7),(15,8),(7,9),(7,10),(8,11),(9,11),(10,11),(11,10)],'b':[(9,8)],'D':[(1,9),(2,9),(3,9),(4,9),(5,9),(6,9),(8,7),(9,7)]})
icon('flintgun_iconitem','lorenzoni_icon',{'B':[(1,5),(5,6),(9,6),(10,6),(11,6),(9,8),(10,8),(11,8),(9,7),(11,7),(8,9),(9,10),(10,10)],'S':[(12,6),(13,5),(14,4)],'D':[(10,7)],'W':[(15,3),(15,4)]})
print('Kalthoff y Lorenzoni: modelos, texturas e iconos listos.')
