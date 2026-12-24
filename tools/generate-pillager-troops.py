"""Genera los dos pillagers de polvora: soldado (arcabuz) y oficial (flintlock y sable).

Parten del pillager base (mismos huesos y cara) y llevan dentro el modelo real
de su arma. La recarga sale de las animaciones del jugador, asi que si cambian
arquebus o flint_gun basta con volver a ejecutar esto.

Escribe geometrias, texturas, huevos y animations/pillager_troops.animation.json.
Necesita numpy y pillow. Uso: python3 tools/generate-pillager-troops.py [pillager.png vanilla]
Sin argumento, la cara se toma de la textura ya generada.
"""
import copy, json, math, os, re, sys
import numpy as np
from PIL import Image

R = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "")
OUT = R + "textures/entity/pillager_%s.png"
VAN = np.array(Image.open(sys.argv[1] if len(sys.argv) > 1 else OUT % "soldier").convert("RGBA")).astype(float)
SKIN=(134,146,146)
PALS={'negro':dict(coat='2b2e37',coat2='23252d',face='7a2230',pants='8d8a84',officer='2b2e37',ofd='22242c',offace='7a2230',sash='7a2230',cape='1c1d22',cape2='7a2230')}
COM=dict(white='d6d0bd',brass='c9983a',gold='dcb24c',black='1f1f23',fur='1c1a1d',boot='201d1f',leather='4a3324',wool='7d7f7c',steel='a7adb3',steel2='c9ced2',iron='6a6e74',plume='c03a34',wood='5a3d28')
hx=lambda s:tuple(int(s[i:i+2],16) for i in(0,2,4))
def build(kind,pal='negro',seed=3):
    rng=np.random.default_rng(seed);C={**COM,**PALS[pal]};C={k:hx(v) for k,v in C.items()};C['skin']=SKIN
    K=dict(w='white',b='brass',g='gold',k='black',l='leather',f='offace' if kind=='officer' else 'face',c='coat',s='steel',S='steel2',p='plume',h='skin',i='iron',W='wool',r='sash',d='coat2')
    T=np.zeros((128,128,4));bones=[];free=[[64,0,64,64],[0,64,64,64]];shelf={0:[64,0,0],1:[0,64,0]}
    def alloc(w,h):
        for z,(x0,y0,W,H) in enumerate(free):
            x,y,sh=shelf[z]
            if x+w>x0+W:x,y,sh=x0,y+sh,0
            if y+h<=y0+H and x+w<=x0+W:shelf[z]=[x+w,y,max(sh,h)];return x,y
        raise SystemExit('sin sitio')
    def paint(x,y,w,h,col,rows=None,mode='cloth',face=''):
        a=np.array(C[col],float)[None,None]*np.ones((h,w,1))
        n=rng.random((h,w));
        if mode=='fur':a*=(.62+.85*n)[...,None]
        elif mode=='metal':a*=(.95+.1*n)[...,None];a[0]*=1.18;a[:,0]*=1.1;a[-1]*=.8
        else:
            folds=.96+.08*rng.random((1,w));a*=(folds*(.94+.12*n))[...,None]
        a*=np.linspace(1.06,.86,h)[:,None,None]
        if face in('left','right'):a*=.95
        al=np.full((h,w),255.)
        for j,row in enumerate(rows or []):
            for i,ch in enumerate(row):
                if j<h and i<w and ch not in'. ':
                    if ch=='_':al[j,i]=0;continue
                    a[j,i]=np.array(C[K[ch]])*(.92+.12*n[j,i])*(1.05-.12*j/h)
        T[y:y+h,x:x+w,:3]=a;T[y:y+h,x:x+w,3]=al
    def cube(o,s,col,uv=None,inf=0,mode='cloth',cols={},**rows):
        w,h,d=[int(math.ceil(v)) for v in s];u,v=uv or alloc(2*(w+d),h+d)
        for n,(x,y,W,H) in dict(top=(u+d,v,w,d),bottom=(u+d+w,v,w,d),right=(u,v+d,d,h),front=(u+d,v+d,w,h),left=(u+d+w,v+d,d,h),back=(u+2*d+w,v+d,w,h)).items():
            if W and H:paint(x,y,W,H,cols.get(n,col),rows.get(n,rows.get('all')),mode,n)
        c={'origin':o,'size':s,'uv':[u,v]};
        if inf:c['inflate']=inf
        return c
    def bone(n,p,pv,cubes=(),rot=None,mirror=False):
        b={'name':n,'pivot':pv}
        if p:b['parent']=p
        if rot:b['rotation']=rot
        if mirror:b['mirror']=True
        if cubes:b['cubes']=list(cubes)
        bones.append(b)
    of=kind=='officer';coat='officer' if of else 'coat';C['coat2']=C['ofd'] if of else C['coat2']
    # base del pillager: mismos huesos, cubos y sitio en la textura
    T[0:18,0:32]=VAN[0:18,0:32]
    bone('waist',None,[0,12,0])
    body=[cube([-4,12,-3],[8,12,6],coat,[16,20])]
    if of:
        L=['ffhhhhff','fgffffgf','.gkwwkg.','.g.wk.g.','.gkwwkg.','.g.wk.g.','.gkwwkg.','.g.wk.g.','.gkwwkg.','rrrrrrrr','rrgggrrr','rrrrrrrr','.fkkkkf.','.fkkkkf.','.fkkkkf.','.fkkkkf.','.fkkkkf.','ggkkkkgg']
        body.append(cube([-4,6,-3],[8,18,6],coat,[0,38],.5,front=L,left=['ffffff']+['']*8+['rrrrrr']*3+['']*5+['gggggg'],right=['ffffff']+['']*8+['rrrrrr']*3+['']*5+['gggggg'],back=['ffffffff','...gg...']+['']*7+['rrrrrrrr']*3+['...ff...']*5+['gggffggg']))
    else:
        X=[['.']*8 for _ in range(12)]
        for y in range(1,12):
            i=round((y-1)*7/10);X[y][i]='w';X[y][7-i]='w'
        X=[''.join(r) for r in X];X[0]='ffffffff';X[6]=X[6][:3]+'bb'+X[6][5:];X[5]=X[5][:3]+'bb'+X[5][5:];X[11]='kkkbbkkk'
        body.append(cube([-4,12,-3],[8,12,6],coat,[0,38],.45,front=X,back=X,left=['ffffff']+['']*10+['kkkkkk'],right=['ffffff']+['']*10+['kkkkkk']))
    bone('body','waist',[0,0,0],body)
    bone('head','body',[0,24,0],[{'origin':[-4,24,-4],'size':[8,10,8],'uv':[0,0]}]);bone('nose','head',[0,26,0],[{'origin':[-1,23,-6],'size':[2,4,2],'uv':[24,0]}])
    # brazos: manga, vuelta y mano
    cuff=['']*7+(['gggg','ffff','ffff','wwww','wwww'] if of else ['']+['ffff','fbff','hhhh','hhhh'])
    arm=lambda s:[cube([4 if s>0 else -8,12,-2],[4,12,4],coat,[40,46],all=cuff,bottom=['wwww']*4 if of else ['hhhh']*4,top=[])]
    for s,n in((-1,'right'),(1,'left')):
        c=arm(s) if s<0 else copy.deepcopy(A0);A0=c
        if s>0:c[0]['origin']=[4,12,-2]
        if of:
            e=cube([4.0 if s>0 else -8.8,23.2,-2.4],[4.8,1.4,4.8],'gold',mode='metal',top=['','.bbb','.b.b','.bbb']);f=cube([6.6 if s>0 else -8.9,21.6,-2.5],[2.3,2,5],'brass',all=['.g.g.','g.g.g']);c=c[:1]+[e,f]
        else:c=c[:1]+[cube([3.9 if s>0 else -8.7,22.4,-2.4],[4.8,2.2,4.8],'white',mode='fur')]
        bone(n+'Arm','body',[5*s,22,0],c,mirror=s>0)
    bone('rightItem','rightArm',[-6,15,1]);bone('leftItem','leftArm',[6,15,1])
    boots=dict(col='boot',mode='metal') 
    lg=cube([0,0,-2],[4,12,4],'black' if of else 'pants',[0,22],left=['..f.']*12 if of else ['..c.']*12,right=['..f.']*12 if of else ['..c.']*12)
    bt=cube([0,0,-2],[4,6 if of else 5,4],'boot',None,.3,front=(['llll','.ll.'] if of else ['']),left=(['llll'] if of else ['','..b.','','..b.']),right=(['llll'] if of else ['','..b.','','..b.']))
    for s,n in((1,'leftLeg'),(-1,'rightLeg')):
        c=copy.deepcopy([lg,bt])
        if s<0:
            for q in c:q['origin']=[-4,0,-2]
        bone(n,'body',[2*s,12,0],c,mirror=s<0)
    if of:
        bone('hat','head',[0,33,0],[cube([-4.5,32,-4.5],[9,2,9],'black',all=['ggggggggg'],top=[]),cube([-8,33.2,-2.6],[16,4,5],'black',front=['gggggggggggggggg','g..............g','..........ppp...','..........ppp...'],back=['gggggggggggggggg','g..............g'],left=['ggggg'],right=['ggggg']),cube([-4.5,37.2,-2.6],[9,2,5],'black',front=['ggggggggg'],back=['ggggggggg'],left=['ggggg'],right=['ggggg'])])
        bone('plume','hat',[3.5,36,0],[cube([2.8,36,-1.5],[2,7,3],'plume',mode='fur')],[0,0,-14])
        bone('cape','body',[0,23.5,3.6],[cube([-4.5,8,3.7],[9,15.5,.6],'cape',front=['f'*9]*16 and [],back=['ggggggggg','','','','','','','','','','','','','','ggggggggg'],cols={'front':'cape2'})],[7,0,0])
        bone('scabbard','body',[4.6,13,0],[cube([4.6,0.5,-.6],[1,12.5,1.6],'black',mode='metal',all=['gg','','','gg','','','','','','','','gg','gg'])],[24,0,-6])
        hilt=[cube([4.4,13,-.8],[1.4,1,2.6],'gold',mode='metal'),cube([4.6,14,-.2],[1,3.4,1],'leather'),cube([4.5,17.2,-.3],[1.2,1,1.2],'gold',mode='metal')];bone('hilt','scabbard',[4.6,13,0],hilt)
        # sable desenvainado, en la mano derecha
        g=[cube([-6.5,14.6,-3],[1,1,5],'leather'),cube([-6.8,13.6,-4],[1.6,3,1],'gold',mode='metal'),cube([-6.3,12.4,-3.6],[.6,1,5.2],'gold',mode='metal'),cube([-6.7,14.4,2],[1.4,1.4,1],'gold',mode='metal'),cube([-6.2,14.3,-13],[.4,1.6,9],'steel2',mode='metal'),cube([-6.2,14.9,-19],[.4,1.4,6],'steel2',mode='metal')]
        bone('saber','rightItem',[-6,15,0],g)
    else:
        bone('hat','head',[0,33,0],[cube([-4.6,31.8,-4.6],[9.2,10.5,9.2],'fur',mode='fur',cols={'top':'coat'}),cube([-2.5,33,-5.3],[5,5,1],'brass',mode='metal',front=['g.g.g','.k.k.','..k..','.kkk.','g.k.g'])])
        bone('cord','hat',[0,40,0],[cube([-4.6,38.4,-4.6],[9.2,1,9.2],'white',None,.12)],[0,0,7])
        bone('plume','hat',[4.6,38,0],[cube([4.5,36.5,-1],[2,7,2],'white',mode='fur',all=['pp']*3)],[0,0,-6])
        bone('pack','body',[0,18,3.5],[cube([-3.5,14.5,3.5],[7,6,3],'leather',back=['.w...w.','.w...w.','kwkkkwk','.b...b.','.w...w.','.w...w.'],top=['.w...w.']*3),cube([-4.5,20.5,3.6],[9,2.6,2.6],'wool',back=['.w.....w.']*3,top=['.w.....w.']*3)])
        bone('pouch','body',[-4,12,2],[cube([-5.6,10.6,.6],[2,4,4],'black',right=['','','.bb.'],mode='metal')])
        bone('tails','body',[0,12,3],[cube([-4.2,5.2,2.9],[8.4,7.4,.8],coat,back=['','','f......f.','ff....ff.','fff..fff.','fff..fff.','ffff.ffff','ffff.ffff'])],[6,0,0])
    # arma real del addon, con sus piezas moviles
    f,t,pre=('flintlock','texture_gun','') if of else('arcabuz','texturearquebus','')
    G=json.load(open(R+f'models/entity/{f}.geo.json'))['minecraft:geometry'][0]
    T[64:128,64:128]=np.array(Image.open(R+f'textures/items/{t}.png').convert('RGBA'))
    # en el objeto de mano la raiz cuelga de [0,24,0]; aqui, de rightItem
    off=[-6,-9,1];mv=lambda v:[round(x+y,5) for x,y in zip(v,off)]
    for b in G['bones']:
        q=copy.deepcopy(b);q.setdefault('parent','rightItem');q['pivot']=mv(q['pivot'])
        for c in q.get('cubes',[]):
            c['origin']=mv(c['origin'])
            if 'pivot' in c:c['pivot']=mv(c['pivot'])
            for z in c['uv'].values():z['uv']=[64+z['uv'][0]*4,64+z['uv'][1]*4];z['uv_size']=[v*4 for v in z['uv_size']]
        bones.append(q)
    # UV por cara: con medidas decimales, la UV de caja se descuadraria
    for b in bones:
        m=b.pop('mirror',False)
        for c in b.get('cubes',[]):
            if not isinstance(c['uv'],list):continue
            u,v=c['uv'];X,Y,Z=[int(math.ceil(k)) for k in c['size']]
            f=dict(east=[u,v+Z,Z,Y],west=[u+Z+X,v+Z,Z,Y],up=[u+Z+X,v+Z,-X,-Z],down=[u+Z+2*X,v+Z,-X,-Z],south=[u+2*Z+X,v+Z,X,Y],north=[u+Z,v+Z,X,Y])
            if m:
                f['east'],f['west']=f['west'],f['east'];f={k:[x+w,y,-w,h] for k,(x,y,w,h) in f.items()}
            c['uv']={k:{'uv':[x,y],'uv_size':[w,h]} for k,(x,y,w,h) in f.items()}
    Image.fromarray(T.clip(0,255).astype(np.uint8),'RGBA').save(OUT%kind)
    geo={'format_version':'1.12.0','minecraft:geometry':[{'description':{'identifier':f'geometry.pillager_{kind}','texture_width':128,'texture_height':128,'visible_bounds_width':4,'visible_bounds_height':4,'visible_bounds_offset':[0,1.5,0]},'bones':bones}]}
    json.dump(geo,open(R+f'models/entity/pillager_{kind}.geo.json','w'),indent=1)


for k in ('soldier','officer'):build(k)

# Poses del soldado: arma al hombro y culatazo (t, brazo dcho, brazo izdo, cintura)
EASE_ARM, EASE_ROT, EASE_POS = [-34, 0, 0], [-46, 0, -6], [-1, 21, -4]
G_POS = [-1, 20, -3]
BUTT = [  # el quinto valor es el giro del arma: la culata sale por delante
    (0, [-52, 0, 0], [-66, 45, 0], [0, 0, 0], [-10, 0, 0]),
    (.1, [-34, -8, 0], [-52, 48, 0], [-6, 16, 0], [-46, 0, 0]),
    (.22, [-84, 6, 0], [-88, 42, 0], [10, -18, 0], [-62, 0, 0]),
    (.36, [-84, 6, 0], [-88, 42, 0], [10, -18, 0], [-62, 0, 0]),
    (.66, [-52, 0, 0], [-66, 45, 0], [0, 0, 0], [-10, 0, 0]),
]

# ───────── Animaciones ─────────
def num(v):
    """Las del jugador distinguen primera y tercera persona; aqui solo vale la tercera."""
    if not isinstance(v, str): return v
    m = re.fullmatch(r"variable\.is_first_person && !variable\.is_paperdoll \? \S+ : (\S+)", v.strip())
    if m: return float(m[1])
    return float(eval(re.sub(r"!variable\.is_first_person", "1", re.sub(r"q\.\w+", "0", v))))


def clean(ch):
    if isinstance(ch, list): return [num(v) for v in ch]
    if isinstance(ch, dict): return {k: clean(v) for k, v in ch.items()}
    return num(ch)


def merge(*anims):
    out = {}
    for a in anims:
        for bone, ch in a["bones"].items():
            if bone.lower() in ("rightitem", "leftitem"): continue
            out.setdefault(bone, {}).update({k: clean(v) for k, v in ch.items()})
    return out


src = lambda f: json.load(open(R + f"animations/{f}.animation.json", encoding="utf-8-sig"))["animations"]
ARQ, FLINT = src("arquebus"), src("flint_gun")
HIDE = {"scale": 0}
A = {}
PITCH = "math.clamp(query.target_x_rotation,-35,35)"


def anim(name, bones, length=None, loop=None):
    d = {}
    if loop is not None: d["loop"] = loop
    if length: d["animation_length"] = length
    d["bones"] = bones
    A["animation.pillager_troop." + name] = d


def aimed(bones):
    b = copy.deepcopy(bones)
    for arm in ("rightArm", "leftArm"):
        if arm in b and (arm == "rightArm" or b[arm]["rotation"][0] < -45): b[arm]["rotation"][0] = f"{b[arm]['rotation'][0]:g}+{PITCH}"
    return b


def keys(**bones):
    """pose=(t, valores)... -> canales de rotacion con fotogramas"""
    return {b: {"rotation": {f"{t:g}": v for t, v in k}} for b, k in bones.items()}


def nod(t0, t1, a):
    return {"rotation": {"0.0": [0, 0, 0], f"{t0:g}": [a, 0, 0], f"{t1:g}": [a, 0, 0], f"{t1 + .4:g}": [0, 0, 0]}}


SW = "math.cos(query.modified_distance_moved*38.17)*math.clamp(query.modified_move_speed*1.4,0,1)"
anim("walk", {
    "leftLeg": {"rotation": [f"-{SW}*42", 0, 0]}, "rightLeg": {"rotation": [f"{SW}*42", 0, 0]},
    "head": {"rotation": ["math.sin(query.life_time*70)*1.5", 0, 0]},
    "tails": {"rotation": ["math.abs(%s)*14+math.sin(query.life_time*90)*1.5" % SW, 0, 0]},
    "cape": {"rotation": ["math.clamp(query.modified_move_speed*1.4,0,1)*22+math.sin(query.life_time*110)*2.5", 0, 0]},
    "scabbard": {"rotation": [f"{SW}*10", 0, 0]},
}, loop=True)

# --- soldado
S_AIM = merge(ARQ["animation.udaw.arquebus.arm_hold"], ARQ["animation.udaw.arquebus.thirdperson"])
anim("soldier.aim", aimed(S_AIM), loop=True)
anim("soldier.ease", {"rightArm": {"rotation": EASE_ARM, "position": [0, 0, 0]}, "leftArm": {"rotation": [f"{SW}*-26+4", 0, -3]}, "root_item": {"rotation": EASE_ROT, "position": EASE_POS}}, loop=True)
b = merge(ARQ["animation.udaw.arquebus.arm_reload"], ARQ["animation.udaw.arquebus.thirdpersonreload"]); b["head"] = nod(.4, 6.6, 14)
anim("soldier.reload", b, 7.4, "hold_on_last_frame")

# --- oficial
O_AIM = {**merge(FLINT["animation.gun.arm_hold"], FLINT["animation.gun.thirdperson"]), "saber": HIDE}
anim("officer.aim", aimed(O_AIM), loop=True)
b = copy.deepcopy(O_AIM); b["rightArm"]["rotation"] = [f"{SW}*18-8", 0, 2]; b["leftArm"] = {"rotation": [f"{SW}*-34", 0, -3]}
anim("officer.ease", b, loop=True)
b = {**merge(FLINT["animation.gun.arm_reload"], FLINT["animation.gun.thirdpersonreload"]), "saber": HIDE, "head": nod(.3, 2.5, 12)}
anim("officer.reload", b, 3, "hold_on_last_frame")

# --- retroceso al disparar, en la misma animacion: asi el sonido va siempre con los brazos
KICK = .45


def after_kick(name, power, both):
    a = A["animation.pillager_troop." + name]; a["animation_length"] = round(a["animation_length"] + KICK, 3)
    for bone, ch in a["bones"].items():
        for c, v in ch.items():
            if isinstance(v, dict): ch[c] = {f"{float(t) + KICK:g}": x for t, x in v.items()}
    for arm in ("rightArm", "leftArm") if both else ("rightArm",):
        ch = a["bones"][arm]["rotation"]; x, y, z = ch[f"{KICK:g}"]
        ch.update({"0.0": [x, y, z], "0.05": [x - power, y, z], "0.15": [x - power * .7, y, z]})
        a["bones"][arm]["rotation"] = dict(sorted(ch.items(), key=lambda k: float(k[0])))
    a["bones"]["waist"] = {"rotation": {"0.0": [0, 0, 0], "0.05": [-6, 0, 0], "0.42": [0, 0, 0]}}
    a["sound_effects"] = {f"{KICK:g}": {"effect": "reload"}}


after_kick("soldier.reload", 9, True)
after_kick("officer.reload", 18, False)

# --- culatazo: las dos manos, de abajo a arriba y al frente
anim("soldier.guard", {"rightArm": {"rotation": BUTT[0][1]}, "leftArm": {"rotation": BUTT[0][2]}, "waist": {"rotation": BUTT[0][3]}, "root_item": {"rotation": BUTT[0][4], "position": G_POS}}, loop=True)
anim("soldier.butt", {**{n: {"rotation": {f"{k[0]:g}": k[i] for k in BUTT}} for n, i in (("rightArm", 1), ("leftArm", 2), ("waist", 3))}, "root_item": {"rotation": {f"{k[0]:g}": k[4] for k in BUTT}, "position": G_POS}}, BUTT[-1][0], "hold_on_last_frame")

# --- sable: tres tajos que se van turnando
GUN_OFF = {"root_item": HIDE, "hilt": HIDE}
REST = ([-48, -14, 0], [22, 0, -10], [-28, 0, 0], [0, 0, 0])
CH = ("rightArm", "leftArm", "saber", "waist")
anim("officer.guard", {**{n: {"rotation": r} for n, r in zip(CH, REST)}, **GUN_OFF}, loop=True)
SLASH = {
    # el daño sale al empezar: la carga es minima y el arco, largo
    "down": [([-165, 10, 10], [30, 0, -14], [-20, 0, 0], [-6, -14, 0]), ([-38, -34, 0], [34, 0, -20], [14, 0, 0], [12, 18, 0])],
    "left": [([-80, 62, 0], [10, 0, -26], [-10, 0, 62], [0, 30, 0]), ([-78, -58, 0], [30, 0, -16], [8, 0, 70], [6, -26, 0])],
    "thrust": [([-40, 10, 0], [-20, 0, -10], [30, 0, 0], [-4, 26, 0]), ([-92, -8, 0], [34, 0, -12], [4, 0, 0], [12, -16, 0])],
}
for n, (hi, lo) in SLASH.items():
    seq = [(0, REST), (.1, hi), (.22, lo), (.36, lo), (.62, REST)]
    anim("officer." + n, {**{c: {"rotation": {f"{t:g}": p[i] for t, p in seq}} for i, c in enumerate(CH)}, **GUN_OFF}, .62, "hold_on_last_frame")

# --- victoria
anim("soldier.cheer", {**copy.deepcopy(S_AIM), "rightArm": {"rotation": ["-155+math.sin(query.life_time*500)*14", 0, 8]}, "leftArm": {"rotation": ["-150-math.sin(query.life_time*500)*14", 0, -10]}}, loop=True)
anim("officer.cheer", {**GUN_OFF, "rightArm": {"rotation": ["-168+math.sin(query.life_time*400)*8", 0, 10]}, "leftArm": {"rotation": [14, 0, -14]}, "saber": {"rotation": [66, 0, 0]}}, loop=True)

json.dump({"format_version": "1.8.0", "animations": A}, open(R + "animations/pillager_troops.animation.json", "w"), separators=(",", ":"))

# ───────── Huevos ─────────
for kind in ("soldier", "officer"):
    egg = Image.new("RGBA", (16, 16)); px = egg.load(); rows = [(6, 10), (5, 11), (4, 12), (4, 12), (3, 13), (3, 13), (2, 14), (2, 14), (2, 14), (2, 14), (3, 13), (3, 13), (4, 12), (5, 11)]
    for j, (a0, a1) in enumerate(rows):
        for i in range(a0, a1):
            c = (43, 46, 55) if j > 5 else (134, 146, 146)
            if kind == "soldier":
                if j > 5 and i - a0 in (j - 5, a1 - a0 - 1 - (j - 5)): c = (214, 208, 189)
                if j < 3: c = (28, 26, 29)
            else:
                if j == 9 or (j > 5 and i in (6, 9)): c = (220, 178, 76)
                if j < 3: c = (220, 178, 76) if j == 2 else (31, 31, 35)
            k = 1.18 if i < a0 + 2 else .72 if i > a1 - 3 or j > 12 else 1
            px[i, j + 1] = tuple(min(255, int(v * k)) for v in c) + (255,)
    egg.save(R + f"textures/items/pillager_{kind}_spawn_egg.png")
