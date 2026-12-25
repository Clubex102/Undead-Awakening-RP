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
# Modelos y texturas retocados a mano por el equipo: solo se rehacen con --rehacer.
REMAKE='--rehacer' in sys.argv
if REMAKE: sys.argv.remove('--rehacer')

R = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "")
OUT = R + "textures/entity/pillager_%s.png"
VAN = np.array(Image.open(sys.argv[1] if len(sys.argv) > 1 else OUT % "soldier").convert("RGBA")).astype(float)
SKIN=(134,146,146)
PALS={'negro':dict(coat='2b2e37',coat2='23252d',face='7a2230',pants='8d8a84',officer='2b2e37',ofd='22242c',offace='7a2230',sash='7a2230',cape='1c1d22',cape2='7a2230')}
COM=dict(plate='474b55',plate2='5d626d',hose='4a4648',straw='a88a55',boot2='4a3324',plume2='8f2723',white='d6d0bd',brass='c9983a',gold='dcb24c',black='1f1f23',fur='1c1a1d',boot='201d1f',leather='4a3324',wool='7d7f7c',steel='a7adb3',steel2='c9ced2',iron='6a6e74',plume='c03a34',wood='5a3d28')
hx=lambda s:tuple(int(s[i:i+2],16) for i in(0,2,4))
def build(kind,pal='negro',seed=3):
    rng=np.random.default_rng(seed);C={**COM,**PALS[pal]};C={k:hx(v) for k,v in C.items()};C['skin']=SKIN
    K=dict(w='white',b='brass',g='gold',k='black',l='leather',f='offace' if kind=='officer' else 'face',c='coat',s='steel',S='steel2',p='plume',h='skin',i='iron',W='wool',r='sash',d='coat2')
    T=np.zeros((256,256,4));bones=[];free=[[128,0,128,128],[0,128,256,128]];shelf={0:[128,0,0],1:[0,128,0]}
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
    of=kind=='officer';C['coat2']=C['coat'];coat='coat'
    K.update(a='plate',A='plate2',t='hose',n='straw',o='wood')
    T[0:18,0:32]=VAN[0:18,0:32]
    bone('waist',None,[0,12,0]);body=[cube([-4,12,-3],[8,12,6],coat,[16,20])]
    # jubon con cortes; la banda roja cruza el pecho
    back=['','...ff...','..f..f..','','..f..f..','','..f..f..','','','rrrrrrrr','rrrrrrrr','cccccccc']
    fr=['','f.gggg.f','f..gg..f','...gg...','f..gg..f','...gg...','f..gg..f','...gg...','...gg...','rrrrrrrr','rrrrrrrr','cccccccc'] if of else ['','f..kk..f','f..bk..f','...kk...','f..bk..f','...kk...','f..bk..f','...kk...','...bk...','llllllll','lllbblll','cccccccc']
    sd=['']*9+(['rrrrrr']*2 if of else ['llllll']*2)+['']
    body.append(cube([-4,12,-3],[8,12,6],coat,[0,38],.4,front=fr,back=back if of else ['']*9+['llllllll']*2+[''],left=sd,right=sd))
    bone('body','waist',[0,0,0],body)
    bone('head','body',[0,24,0],[{'origin':[-4,24,-4],'size':[8,10,8],'uv':[0,0]}]);bone('nose','head',[0,26,0],[{'origin':[-1,23,-6],'size':[2,4,2],'uv':[24,0]}])
    # peto con la bandolera (o la banda) cruzada
    M='plate';tr='g' if of else 'A'
    X=[[(tr if y in(0,8) or x in(0,8) else '.') for x in range(9)] for y in range(9)]
    for y in range(9):
        x=round(y*.95)
        for q in(x,x-1):
            if 0<=q<9:X[y][q]='r' if of else 'l'
    X=[''.join(r) for r in X]
    pl=[cube([-4.6,14.8,-3.9],[9.2,9,7.8],M,mode='metal',front=X,back=[r[::-1] for r in X],top=[]),cube([-1.5,15.4,-4.5],[3,5.5,1],M,mode='metal',front=(['...','r..','rr.','.rr','..r'] if of else ['...','l..','ll.','.ll','..l']))]
    bone('plate','body',[0,18,0],pl)
    # escarcelas: dos placas sobre los muslos
    for s in(-1,1):
        bone('tasset%d'%(s>0),'body',[2.4*s,14,-3.4],[cube([.3 if s>0 else -4.7,9.6,-4.3],[4.4,4.6,.9],M,mode='metal',front=[tr*5,'','AAAAA','',tr*5])],[-9,0,3*s])
    # cuello
    if of:bone('ruff','body',[0,24,0],[cube([-5.6,23.2,-5],[11.2,1.5,10],'white',all=['.W.W.W.W.W.W','W.W.W.W.W.W.'],top=[('W.' if j%2 else '.W')*6 for j in range(10)])])
    else:bone('ruff','body',[0,24,0],[cube([-4.5,23.3,-3.9],[9,1.2,7.8],'white',front=['','W.WW.WW.W'])])
    if not of:
        # bandolera con las cargas de polvora colgando
        P=[(3.2,20.6),(1.5,18.9),(-.3,17.2),(-2.2,15.4)]
        q=[]
        for i,(x,y) in enumerate(P):q.append(cube([x-.6,y-2.1,-5.5],[1.2,2.1,1.2],'wood',all=['oo','kk']));
        bone('charges','body',[0,18,0],q)
        bone('pouch','body',[-4,12,2],[cube([-5.8,9.6,-.6],[2,4.4,4],'leather',right=['llll','kkkk','.bb.'])])
        bone('horn','body',[4.6,12,1],[cube([4.4,9.5,-.4],[1.6,4,2],'straw',all=['bb']),cube([4.6,8.4,-1.2],[1.2,1.6,1.4],'straw',all=['bb'])],[14,0,-6])
        bone('roll','body',[0,20,3.6],[cube([-4.6,13.4,3.7],[9.2,2.8,2.8],'wool',back=['.l.....l.']*3,top=['.l.....l.']*3,bottom=['.l.....l.']*3)])
    # mangas acuchilladas
    cuff=['','f.f.','f.f.','f.f.','','.f.f','.f.f','.f.f']+(['wwww','wwww','hhhh','hhhh'])
    for s,n in((-1,'right'),(1,'left')):
        if s<0:A0=[cube([-8,12,-2],[4,12,4],coat,[40,46],all=cuff,bottom=['hhhh']*4,top=[])]
        c=copy.deepcopy(A0)
        if s>0:c[0]['origin']=[4,12,-2]
        c+=[cube([3.6 if s>0 else -8.9,19.6,-2.6],[5.3,4.8,5.2],coat,all=['.f.f.','.f.f.','.f.f.','.f.f.','ggggg' if of else 'lllll'],top=['.f.f.']*5)]
        bone(n+'Arm','body',[5*s,22,0],c,mirror=s>0)
    bone('rightItem','rightArm',[-6,15,1]);bone('leftItem','leftArm',[6,15,1])
    # calzas abombadas, medias y calzado
    lg=cube([0,0,-2],[4,12,4],'hose',[0,22])
    br=cube([-.35,6.2,-2.6],[4.6,5.9,5.2],coat,all=['.f.f.','.f.f.','.f.f.','.f.f.','.f.f.','ggggg' if of else 'lllll'],top=[],bottom=[])
    bt=[cube([0,0,-2],[4,5,4],'boot',None,.25),cube([-.4,4.4,-2.5],[4.8,1.6,5],'boot2')] if of else [cube([0,0,-2],[4,2,4],'boot',None,.25,front=['.bb.'])]
    for s,n in((1,'leftLeg'),(-1,'rightLeg')):
        c=copy.deepcopy([lg,br,*bt])
        if s<0:
            for q in c:q['origin'][0]=round(-q['origin'][0]-q['size'][0],3)
        bone(n,'body',[2*s,12,0],c,mirror=s<0)
    if of:
        bone('hat','head',[0,33,0],[cube([-8,32.3,-8],[16,.8,16],'black',all=['g'*16],top=['g'*16]+['g'+' '*14+'g']*14+['g'*16],bottom=[]),cube([-4.4,33,-4.4],[8.8,4.6,8.8],'black',all=['','','','rrrrrrrrr','rrrrrrrrr'],front=['','','','rrrrrggrr','rrrrrggrr'],top=[]),
            {**cube([7.2,32.3,-7],[1,3.6,14],'black',right=['g'*14],left=['g'*14]),'rotation':[0,0,-14],'pivot':[7.6,32.3,0]}])
        bone('plume','hat',[4.6,34,-1],[cube([4.5,34,-2.4],[2,5,3],'plume',mode='fur'),cube([4.6,37.6,-.4],[1.8,3.4,4.4],'plume',mode='fur'),cube([4.7,37.4,3.6],[1.6,2.6,4],'plume',mode='fur'),cube([4.8,35.4,7],[1.4,2.8,2],'plume2',mode='fur')],[0,0,-8])
    else:
        M,tr,comb='plate2','b','plate'      # morrion
        rot=lambda c,r,p:{**c,'rotation':r,'pivot':p}
        bone('hat','head',[0,33,0],[
            cube([-4.7,31.4,-4.7],[9.4,3.6,9.4],M,mode='metal',all=['','',tr+'...'+tr+'...'+tr,tr*10],top=[]),
            cube([-3.7,34.9,-4],[7.4,1.7,8],M,mode='metal'),cube([-2.4,36.4,-3],[4.8,.9,6],M,mode='metal'),
            cube([-6.4,31,-4.6],[12.8,.7,9.2],M,mode='metal',top=[tr+' '*11+tr]*9),
            rot(cube([-5.4,31,-8],[10.8,.7,3.7],M,mode='metal',top=[tr*11]),[-24,0,0],[0,31.3,-4.4]),
            rot(cube([-3.2,32.4,-9.7],[6.4,.7,2.3],M,mode='metal',top=[tr*6]),[-38,0,0],[0,32.7,-7.6]),
            rot(cube([-5.4,31,4.3],[10.8,.7,3.4],M,mode='metal',top=['','','',tr*11]),[24,0,0],[0,31.3,4.4]),
            rot(cube([-3.2,32.4,7.1],[6.4,.7,1.9],M,mode='metal'),[36,0,0],[0,32.7,7.2]),
            cube([-.5,35.2,-5.1],[1,2.8,10.2],comb,mode='metal'),cube([-.5,38,-4],[1,1.4,8],comb,mode='metal'),cube([-.5,39.4,-2.4],[1,1,4.8],comb,mode='metal')])
    # encajar el sombrero en la frente
    for q in bones:
        if q['name'] in('hat','plume'):
            q['pivot'][1]=round(q['pivot'][1]-.8,3)
            for c in q['cubes']:
                c['origin'][1]=round(c['origin'][1]-.8,3)
                if 'pivot' in c:c['pivot'][1]=round(c['pivot'][1]-.8,3)
    if of:
        bone('cape','body',[0,23.5,4.2],[cube([-5,11,4.3],[10,12.5,.6],'cape',back=['gggggggggg','','','','','','','','','','','','gggggggggg'],cols={'front':'cape2'})],[8,0,0])
        bone('sash','body',[4,13,-3],[cube([3.2,8.6,-3.9],[1.8,5.6,.8],'sash',front=['','','','','gg'])],[-6,0,8])
        bone('scabbard','body',[4.6,13,0],[cube([4.9,0.5,-.6],[1,12.5,1.6],'black',mode='metal',all=['gg','','','gg','','','','','','','','gg','gg'])],[24,0,-6])
        bone('hilt','scabbard',[4.6,13,0],[cube([4.7,13,-.8],[1.4,1,2.6],'gold',mode='metal'),cube([4.9,14,-.2],[1,3.4,1],'leather'),cube([4.8,17.2,-.3],[1.2,1,1.2],'gold',mode='metal')])
        bone('saber','rightItem',[-6,15,0],[cube([-6.5,14.6,-3],[1,1,5],'leather'),cube([-6.8,13.6,-4],[1.6,3,1],'gold',mode='metal'),cube([-6.3,12.4,-3.6],[.6,1,5.2],'gold',mode='metal'),cube([-6.7,14.4,2],[1.4,1.4,1],'gold',mode='metal'),cube([-6.2,14.3,-13],[.4,1.6,9],'steel2',mode='metal'),cube([-6.2,14.9,-19],[.4,1.4,6],'steel2',mode='metal')])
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
    if REMAKE: Image.fromarray(T.clip(0,255).astype(np.uint8),'RGBA').save(OUT%kind)
    geo={'format_version':'1.12.0','minecraft:geometry':[{'description':{'identifier':f'geometry.pillager_{kind}','texture_width':256,'texture_height':256,'visible_bounds_width':4,'visible_bounds_height':4,'visible_bounds_offset':[0,1.5,0]},'bones':bones}]}
    if REMAKE: json.dump(geo,open(R+f'models/entity/pillager_{kind}.geo.json','w'),indent=1)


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

# --- patrulla: el oficial avisa de la descarga con el sable en alto y un soldado tira la granada con la zurda
anim("officer.signal", {**GUN_OFF, "rightArm": {"rotation": [-176, 0, -24]}, "leftArm": {"rotation": [14, 0, -14]}, "saber": {"rotation": [78, 0, 0]}}, loop=True)
THROW = [(0, [4, 0, -3], [0, 0, 0]), (.3, [58, 0, -12], [-4, -18, 0]), (.5, [60, 0, -12], [-6, -20, 0]), (.64, [-120, 0, 6], [12, 16, 0]), (.8, [-70, 0, 10], [12, 18, 0]), (1.1, [4, 0, -3], [0, 0, 0])]
anim("soldier.throw", {"rightArm": {"rotation": EASE_ARM}, "root_item": {"rotation": EASE_ROT, "position": EASE_POS}, **{b: {"rotation": {f"{k[0]:g}": k[i] for k in THROW}} for b, i in (("leftArm", 1), ("waist", 2))}}, THROW[-1][0], "hold_on_last_frame")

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
                if j > 5 and i - a0 in (j - 5, a1 - a0 - 1 - (j - 5)): c = (90, 62, 44)
                if j < 3: c = (93, 98, 109)
            else:
                if j == 9 or (j > 5 and i in (6, 9)): c = (220, 178, 76)
                if j < 3: c = (220, 178, 76) if j == 2 else (31, 31, 35)
            k = 1.18 if i < a0 + 2 else .72 if i > a1 - 3 or j > 12 else 1
            px[i, j + 1] = tuple(min(255, int(v * k)) for v in c) + (255,)
    egg.save(R + f"textures/items/pillager_{kind}_spawn_egg.png")
