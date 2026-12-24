#!/usr/bin/env node
/**
 * Generador del ragdoll PROCEDURAL de los cadaveres.
 *
 * No hay animaciones pre hechas: cada cadaver simula su caida en Molang,
 * fotograma a fotograma, dentro de scripts.pre_animation del client entity.
 *
 *   - Pelvis:  cae con gravedad mientras las piernas dejan de sujetarla.
 *   - Torso:   pendulo invertido de 12 px apoyado en la pelvis. Cae hacia
 *              donde lo empuja el golpe y rueda hasta quedar plano.
 *   - Cabeza, brazos y piernas: pendulos con masa en la punta, longitud
 *              fija, limites de articulacion, suelo y rozamiento.
 *
 * El "suelo" es el plano y=0 del propio cadaver: no hay colision con el
 * mundo. Del choque real se encarga la caja de colision de la entidad.
 *
 * Este script lee los modelos (pivotes, rotaciones de reposo y grosor del
 * cuerpo), asi que si cambias un modelo en Blockbench basta con volver a
 * ejecutarlo. NO edites a mano entity/corpse_*.entity.json: se sobrescriben.
 *
 * Uso: node tools/generate-ragdoll.mjs
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const RP = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/* ================= AJUSTES (lo que se puede tocar) ================= */
// Unidades: pixeles de modelo (16 = 1 bloque), segundos y grados.

const TUNE = {
    gravity: 370,          // gravedad de torso y extremidades
    pelvisHold: 0.12,      // parte de la gravedad que nota la pelvis al morir
    pelvisLimp: 0.55,      // ... y la que nota cuando las piernas ya no sujetan
    limpTime: 0.35,        // segundos que tardan en fallar las piernas
    kickTorso: 62,         // empujon del golpe en el pecho
    kickLegs: 46,          // los pies se quedan atras y salen al reves
    kickHead: 40,          // latigazo de la cabeza
    kickArms: 34,          // los brazos se quedan atras
    kickSide: 26,          // desvio lateral aleatorio
    twist: 150,            // giro aleatorio del torso (grados/s)
    slideSpeed: 80,        // velocidad de deslizamiento que lee como maxima
    carryTorso: 0.35,      // inercia al frenar o chocar
    carryLimbs: 0.8,
    rollTorque: 700,       // fuerza con la que el torso rueda hasta aplanarse
    friction: 11,          // rozamiento de lo que toca el suelo
    simTime: 3,            // a los N segundos la simulacion se duerme
};

/* ================= CADAVERES ================= */
// armPose: angulo de los brazos [derecho, izquierdo] en el momento de morir
// (0 = colgando, -90 = estirados al frente), para que enlace con la pose viva.

const CORPSES = {
    zombiecomun: { armPose: [-85, -80] },
    zombie_cuirassier: { armPose: [-20, -15] },
    zombierange: { armPose: [-40, 5] },
    zombieminer: { armPose: [10, -70] },
    zombie_lance: { armPose: [-37, -65] },
    zombie_igniter: { armPose: [-28, -15] },
    zombie_shovel: { armPose: [-60, -35] },
    zombiewc: { armPose: [-55, -45] },
    zombie_fisher: { armPose: [-48, -35] },
    zombie_boarder: { armPose: [-85, -80] },
    zombie_ballast: { armPose: [-20, -12] },
    zombie_caulker: { armPose: [-16, -30] },
    zombie_lantern: { armPose: [-14, -8] },
    plzombie: { armPose: [-15, -20] },
    pillagerzombie: { armPose: [-35, -35] },
    vindicatorzombie: { armPose: [-10, -10] },
    evocatorzombie: { armPose: [-10, -20] },
    zombietnt: { armPose: [-65, -70] },
    // Variantes del mismo zombi. base: de quien copian modelo y textura;
    // lying: ya estaba en el suelo boca abajo al morir; hide: huesos que no lleva.
    zombiecomun_legless: { base: "zombiecomun", armPose: [-85, -80], lying: true, hide: ["rightLeg", "leftLeg"] },
    zombiecomun_lying: { base: "zombiecomun", armPose: [-85, -80], lying: true },
    zombietnt_unarmed: { base: "zombietnt", armPose: [-65, -70], hide: ["tnt"] },
};

// Modelos con un brazo que no cuelga del cuerpo. El cadaver usa una copia con
// la jerarquia corregida; el modelo del zombi vivo no se toca.
const REPARENT = {
    "geometry.zombie_shovel": { leftArm: { parent: "body" } },
    // leftArm colgaba de rightArm y heredaba sus -80 grados.
    "geometry.zombie_tnt": { leftArm: { parent: "body", rotation: [-80, 0, 0] } },
};

/* ================= LECTURA DE MODELOS ================= */

const readJson = (p) => JSON.parse(readFileSync(p, "utf8").replace(/^\uFEFF/, ""));

function loadGeometries() {
    const out = new Map();
    const dir = join(RP, "models/entity");
    for (const file of readdirSync(dir)) {
        if (!file.endsWith(".json") || file.startsWith("corpse_")) continue;
        let json;
        try { json = readJson(join(dir, file)); } catch { continue; }
        for (const geo of json["minecraft:geometry"] ?? []) {
            out.set(geo.description.identifier, { geo, format: json.format_version });
        }
        // Formato antiguo: el modelo cuelga de la clave "geometry.nombre".
        for (const [key, legacy] of Object.entries(json)) {
            if (!key.startsWith("geometry.")) continue;
            const id = key.split(":")[0];
            const geo = { description: { identifier: id }, bones: legacy.bones };
            out.set(id, { geo, format: json.format_version, legacy });
        }
    }
    return out;
}

const BONE_NAMES = {
    head: ["head"],
    ra: ["rightArm", "rightarm"],
    la: ["leftArm", "leftarm"],
    rl: ["rightLeg", "leg0"],
    ll: ["leftLeg", "leg1"],
};

function readRig(geo) {
    const bones = new Map(geo.bones.map((b) => [b.name, b]));
    const find = (names) => names.map((n) => bones.get(n)).find(Boolean);

    // La raiz es "waist" si el cuerpo cuelga de ella; si no, el propio cuerpo.
    const body = bones.get("body");
    const root = body.parent ? bones.get(body.parent) : body;

    // Medio ancho, espalda y pecho del torso, sin contar planos decorativos.
    let half = 0, front = 0, back = 0, low = 12;
    for (const c of body.cubes ?? []) {
        if (Math.min(...c.size) < 1 || c.rotation) continue;
        half = Math.max(half, -c.origin[0], c.origin[0] + c.size[0]);
        front = Math.min(front, c.origin[2]);
        back = Math.max(back, c.origin[2] + c.size[2]);
        low = Math.min(low, c.origin[1]);
    }
    const limbs = {};
    for (const [key, names] of Object.entries(BONE_NAMES)) {
        const bone = find(names);
        if (!bone) throw new Error(`falta el hueso ${names[0]}`);
        limbs[key] = { name: bone.name, pivot: bone.pivot, bind: bone.rotation ?? [0, 0, 0] };
    }
    return { rootName: root.name, rootY: root.pivot[1], half, front, back, robe: 12 - low, limbs };
}

/* ================= MOLANG ================= */

const n = (x) => {
    const r = Math.round(x * 10000) / 10000;
    return Object.is(r, -0) ? "0" : String(r);
};
// Suma con signo limpio: "a + -5" -> "a - 5".
const plus = (x) => (x < 0 ? ` - ${n(-x)}` : ` + ${n(x)}`);
const rad = (d) => (d * Math.PI) / 180;

// Extremidades. lim: limites de la direccion en ejes del torso
//   a = lateral (+ izquierda), b = a lo largo del torso (+ hacia la cabeza).
const LIMBS = {
    hd: { rig: "head", len: 4, radius: 4.3, a: [-0.6, 0.6], b: [0.55, 1], maxSpeed: 200 },
    ra: { rig: "ra", len: 10, radius: 2, a: [-1, 0.25], b: [-1, 0.9], maxSpeed: 240 },
    la: { rig: "la", len: 10, radius: 2, a: [-0.25, 1], b: [-1, 0.9], maxSpeed: 240 },
    rl: { rig: "rl", len: 12, radius: 2, a: [-0.6, 0.1], b: [-1, -0.3], maxSpeed: 130 },
    ll: { rig: "ll", len: 12, radius: 2, a: [-0.1, 0.6], b: [-1, -0.3], maxSpeed: 130 },
};

function buildInitialize(rig, cfg) {
    const out = [
        "v.t_last = 0; v.h = 0; v.sim = 0; v.on = 0; v.gap = 0; v.kicked = 0; v.kick = 0; v.byaw = 0; v.dyaw = 0; v.spd = 0; v.dv = 0; v.drag = 0;",
        "v.dx = 0; v.dz = 1; v.s1 = 0; v.s2 = 0; v.s3 = 0; v.k = 0;",
        "v.py = 12; v.pvy = 0; v.ux = 0; v.uy = 1; v.uz = 0; v.nvx = 0; v.nvy = 0; v.nvz = 0; v.tw = 0; v.twv = 0; v.hit = 0;",
        "v.xx = 1; v.xy = 0; v.xz = 0; v.zx = 0; v.zy = 0; v.zz = 1; v.sup = 0;",
        "v.root_rx = 0; v.root_ry = 0; v.root_rz = 0; v.root_x = 0; v.root_y = 0; v.root_z = 0;",
    ];
    for (const [id, limb] of Object.entries(LIMBS)) {
        const p = rig.limbs[limb.rig].pivot;
        let dy = -1, dz = 0;
        if (id === "hd") dy = 1;
        const pose = id === "ra" ? cfg.armPose[0] : id === "la" ? cfg.armPose[1] : 0;
        if (pose) { dy = -Math.cos(rad(pose)); dz = Math.sin(rad(pose)); }
        const rx = Math.asin(dz) * 180 / Math.PI * (id === "hd" ? -1 : 1);
        out.push(
            `v.${id}_x = ${n(p[0])}; v.${id}_y = ${n(p[1] + dy * limb.len)}; v.${id}_z = ${n(p[2] + dz * limb.len)}; ` +
            `v.${id}_vx = 0; v.${id}_vy = 0; v.${id}_vz = 0; v.${id}_rx = ${n(rx)}; v.${id}_rz = 0;`
        );
    }
    // Mientras llega la semilla espera tumbado, no de pie.
    if (cfg.lying) out.push("v.root_rx = 84; v.root_y = -9; v.hd_rx = -40; v.ra_rx = -150; v.la_rx = -150;");
    return out;
}

function limbLines(id, limb, rig) {
    const p = rig.limbs[limb.rig].pivot;
    const L = n(limb.len);
    const v = `v.${id}_`;
    // Articulacion en ejes del torso, medida desde la pelvis (0, 12, 0).
    const jx = n(p[0]), jy = n(p[1] - 12);
    const clampAxis = (expr, [lo, hi]) => `math.clamp(${expr}, ${n(lo)}, ${n(hi)})`;
    return [
        // 1. Gravedad, resistencia del aire, inercia al frenar y al girar.
        `v.on ? { ${v}vx = (${v}vx + v.dx * v.dv * ${n(TUNE.carryLimbs)}) / (1 + v.drag * v.h); ` +
        `${v}vz = (${v}vz + v.dz * v.dv * ${n(TUNE.carryLimbs)}) / (1 + v.drag * v.h); ` +
        `${v}vy = (${v}vy - ${n(TUNE.gravity)} * v.h) / (1 + v.drag * v.h); ` +
        `v.ox = ${v}x; v.oy = ${v}y; v.oz = ${v}z; ` +
        `${v}x = v.ox + ${v}vx * v.h - v.oz * v.dyaw; ${v}y = v.oy + ${v}vy * v.h; ${v}z = v.oz + ${v}vz * v.h + v.ox * v.dyaw; };`,
        // 2. Articulacion: la punta siempre a distancia L del hombro/cadera.
        `v.on ? { v.jx = ${jx} * v.xx + ${jy} * v.ux; v.jy = v.py + ${jx} * v.xy + ${jy} * v.uy; v.jz = ${jx} * v.xz + ${jy} * v.uz; ` +
        `v.ex = ${v}x - v.jx; v.ey = ${v}y - v.jy; v.ez = ${v}z - v.jz; ` +
        `v.q = 1 / math.max(0.001, math.sqrt(v.ex * v.ex + v.ey * v.ey + v.ez * v.ez)); };`,
        // 3. Limites de la articulacion, en ejes del torso.
        `v.on ? { v.a = ${clampAxis("v.q * (v.ex * v.xx + v.ey * v.xy + v.ez * v.xz)", limb.a)}; ` +
        `v.b = ${clampAxis("v.q * (v.ex * v.ux + v.ey * v.uy + v.ez * v.uz)", limb.b)}; ` +
        `v.c = v.q * (v.ex * v.zx + v.ey * v.zy + v.ez * v.zz); ` +
        `v.q = ${L} / math.max(0.001, math.sqrt(v.a * v.a + v.b * v.b + v.c * v.c)); };`,
        // 4. Vuelta a ejes del modelo y suelo: la punta no baja del radio.
        `v.on ? { v.ex = v.q * (v.a * v.xx + v.b * v.ux + v.c * v.zx); v.ey = v.q * (v.a * v.xy + v.b * v.uy + v.c * v.zy); ` +
        `v.ez = v.q * (v.a * v.xz + v.b * v.uz + v.c * v.zz); ` +
        // (de pie apoya la planta, y=0; tumbada apoya el canto, y=radio)
        `v.c = ${n(limb.radius)}${id === "hd" ? "" : ` * (1 - v.ey * v.ey / ${n(limb.len ** 2)})`}; v.hit = v.jy + v.ey < v.c; ` +
        `v.ey = v.hit ? math.clamp(v.c - v.jy, -${L}, ${L}) : v.ey; ` +
        `v.q = v.hit ? math.sqrt(math.max(0, ${n(limb.len ** 2)} - v.ey * v.ey) / math.max(0.0001, v.ex * v.ex + v.ez * v.ez)) : 1; ` +
        `v.ex = v.ex * v.q; v.ez = v.ez * v.q; };`,
        // 5. Velocidad real (la que queda tras las restricciones) y rozamiento.
        `v.on ? { ${v}x = v.jx + v.ex; ${v}y = v.jy + v.ey; ${v}z = v.jz + v.ez; ` +
        `v.q = v.hit ? 1 / (1 + ${n(TUNE.friction)} * v.h) : 1; ` +
        `${v}vx = math.clamp((${v}x - v.ox) / v.h, -${n(limb.maxSpeed)}, ${n(limb.maxSpeed)}) * v.q; ${v}vy = math.clamp((${v}y - v.oy) / v.h, -${n(limb.maxSpeed)}, ${n(limb.maxSpeed)}); ` +
        `${v}vz = math.clamp((${v}z - v.oz) / v.h, -${n(limb.maxSpeed)}, ${n(limb.maxSpeed)}) * v.q; };`,
        // 6. Direccion -> angulos del hueso.
        id === "hd"
            ? `v.on ? { v.a = (v.ex * v.xx + v.ey * v.xy + v.ez * v.xz) / ${L}; v.b = (v.ex * v.ux + v.ey * v.uy + v.ez * v.uz) / ${L}; ` +
              `v.c = (v.ex * v.zx + v.ey * v.zy + v.ez * v.zz) / ${L}; ` +
              `${v}rx = -math.asin(math.clamp(v.c, -1, 1)); ${v}rz = math.atan2(v.a, v.b); };`
            : `v.on ? { v.a = (v.ex * v.xx + v.ey * v.xy + v.ez * v.xz) / ${L}; v.b = (v.ex * v.ux + v.ey * v.uy + v.ez * v.uz) / ${L}; ` +
              `v.c = (v.ex * v.zx + v.ey * v.zy + v.ez * v.zz) / ${L}; ` +
              `${v}rx = math.asin(math.clamp(v.c, -1, 1)); ${v}rz = -math.atan2(v.a, -v.b); };`,
    ];
}

function buildPreAnimation(rig, cfg) {
    const T = TUNE;
    const lever = rig.rootY - 12;
    const seed = "q.property('udaw:corpse_seed')";
    // Hacia donde apunta la cabeza al empezar tumbado: el golpe, o el frente si ya lo estaba.
    const [fx, fz, bx, bz] = cfg.lying ? ["0", "-1", "0", "1"] : ["v.dx", "v.dz", "-v.dx", "-v.dz"];
    return [
        // --- Tiempo: se mide con life_time (delta_time puede llegar a 0).
        // v.gap: el cadaver no se estaba dibujando y hay que ponerse al dia.
        `v.h = q.life_time - v.t_last; v.t_last = q.life_time; v.gap = v.h > 0.6 && v.sim < 2; ` +
        `v.on = v.h > 0.0005 && v.sim < ${n(T.simTime)}; v.h = math.clamp(v.h, 0.0005, 0.05);`,
        // Hasta que llega la semilla del script (1-2 ticks) el cuerpo espera de
        // pie: si empezara a caer antes, lo haria sin saber hacia donde.
        `v.kick = v.on && v.kicked == 0 && (${seed} > 0 || q.life_time > 0.4); v.on = v.on && (v.kicked == 1 || v.kick);`,
        // --- Direccion del golpe en ejes del modelo (el frente es -Z).
        `v.on ? { v.sim = v.sim + v.h; v.dyaw = q.body_y_rotation - v.byaw; v.byaw = q.body_y_rotation; ` +
        `v.dyaw = v.sim > v.h * 1.5 ? (v.dyaw - 360 * math.round(v.dyaw / 360)) * 0.01745 : 0; ` +
        `v.q = q.property('udaw:corpse_push_yaw') - q.body_y_rotation; v.dx = -math.sin(v.q); v.dz = -math.cos(v.q); };`,
        // --- Inercia: lo que frena el cadaver (o un choque) lanza el cuerpo.
        `v.on ? { v.q = v.spd; v.spd = math.lerp(v.spd, q.property('udaw:corpse_flap') * ${n(T.slideSpeed)}, math.min(1, v.h * 14)); ` +
        `v.dv = math.max(0, v.q - v.spd); v.drag = 1.5 + 2 * v.sim; };`,
        // --- El golpe: una sola vez.
        `v.kick ? { v.kicked = 1; v.s1 = math.sin(${seed} * 47.3); v.s2 = math.sin(${seed} * 113.7 + 31); v.s3 = math.sin(${seed} * 211.9 + 77); ` +
        `v.k = 0.65 + 0.7 * q.property('udaw:corpse_push'); v.twv = v.s2 * ${n(T.twist)}; ` +
        `v.nvx = v.k * (v.dx * ${n(T.kickTorso)} - v.dz * v.s1 * ${n(T.kickSide)}); v.nvz = v.k * (v.dz * ${n(T.kickTorso)} + v.dx * v.s1 * ${n(T.kickSide)}); };`,
        `v.kick ? { v.hd_vx = -v.k * v.dx * ${n(T.kickHead)}; v.hd_vz = -v.k * v.dz * ${n(T.kickHead)}; ` +
        `v.ra_vx = -v.k * v.dx * ${n(T.kickArms)} - 25 - 25 * v.s3; v.ra_vz = -v.k * v.dz * ${n(T.kickArms)} + 40 * v.s1; v.ra_vy = 40 + 50 * v.s3; ` +
        `v.la_vx = -v.k * v.dx * ${n(T.kickArms)} + 25 - 25 * v.s2; v.la_vz = -v.k * v.dz * ${n(T.kickArms)} + 40 * v.s3; v.la_vy = 40 - 50 * v.s3; };`,
        `v.kick ? { v.rl_vx = -v.k * v.dx * ${n(T.kickLegs)} - 10 - 14 * v.s1; v.rl_vz = -v.k * v.dz * ${n(T.kickLegs)} + 22 * v.s2; ` +
        `v.ll_vx = -v.k * v.dx * ${n(T.kickLegs)} + 10 - 14 * v.s3; v.ll_vz = -v.k * v.dz * ${n(T.kickLegs)} - 22 * v.s2; };`,
        // --- Si no se estaba dibujando, se empieza ya tumbado.
        ...(cfg.lying ? ["v.gap = v.gap || v.kick;"] : []),
        `v.on && v.gap ? { v.sim = 1; v.py = 3; v.pvy = 0; v.ux = ${fx} * 0.995; v.uy = 0.0998; v.uz = ${fz} * 0.995; v.nvx = 0; v.nvy = 0; v.nvz = 0; v.twv = 0; v.tw = v.s2 * ${cfg.lying ? 20 : 90}; ` +
        `v.hd_x = ${fx} * 16; v.hd_y = 4; v.hd_z = ${fz} * 16; v.hd_vx = 0; v.hd_vy = 0; v.hd_vz = 0; };`,
        `v.on && v.gap ? { v.ra_x = ${fx} * 6 - 6; v.ra_y = 2; v.ra_z = ${fz} * 6 - 6 * v.s1; v.ra_vx = 0; v.ra_vy = 0; v.ra_vz = 0; ` +
        `v.la_x = ${fx} * 6 + 6; v.la_y = 2; v.la_z = ${fz} * 6 + 6 * v.s3; v.la_vx = 0; v.la_vy = 0; v.la_vz = 0; ` +
        `v.rl_x = ${bx} * 12 - 3; v.rl_y = 2; v.rl_z = ${bz} * 12; v.rl_vx = 0; v.rl_vy = 0; v.rl_vz = 0; ` +
        `v.ll_x = ${bx} * 12 + 3; v.ll_y = 2; v.ll_z = ${bz} * 12; v.ll_vx = 0; v.ll_vy = 0; v.ll_vz = 0; };`,

        // --- Pelvis: cae segun van fallando las piernas y rebota un poco.
        // v.sup = altura a la que el torso apoya en el suelo.
        `v.on ? { v.ox = 12 * v.ux; v.oy = v.py + 12 * v.uy; v.oz = 12 * v.uz; ` +
        `v.pvy = v.pvy - ${n(T.gravity)} * math.lerp(${n(T.pelvisHold)}, ${n(T.pelvisLimp)}, math.clamp(v.sim / ${n(T.limpTime)}, 0, 1)) * v.h; ` +
        `v.py = v.py + v.pvy * v.h; v.q = v.sup${rig.robe > 0 ? ` + ${n(rig.robe)} * math.max(0, v.uy)` : ""}; ` +
        `v.pvy = v.py < v.q ? (v.pvy < -35 ? -0.22 * v.pvy : 0) : v.pvy; v.py = math.max(v.py, v.q); };`,
        // --- Torso: pendulo invertido sobre la pelvis.
        `v.on ? { v.nvx = (v.nvx + v.dx * v.dv * ${n(T.carryTorso)}) / (1 + 0.6 * v.h); v.nvz = (v.nvz + v.dz * v.dv * ${n(T.carryTorso)}) / (1 + 0.6 * v.h); ` +
        `v.nvy = v.nvy - ${n(T.gravity)} * v.h; ` +
        `v.ex = v.ox + v.nvx * v.h; v.ey = v.oy + v.nvy * v.h - v.py; v.ez = v.oz + v.nvz * v.h; ` +
        `v.q = 1 / math.max(0.001, math.sqrt(v.ex * v.ex + v.ey * v.ey + v.ez * v.ez)); ` +
        `v.ux = v.ex * v.q; v.uy = v.ey * v.q; v.uz = v.ez * v.q; };`,
        `v.on ? { v.hit = v.py + 12 * v.uy < v.sup; v.uy = v.hit ? math.clamp((v.sup - v.py) / 12, -0.9, 0.9) : v.uy; ` +
        `v.q = v.hit ? math.sqrt((1 - v.uy * v.uy) / math.max(0.0001, v.ux * v.ux + v.uz * v.uz)) : 1; v.ux = v.ux * v.q; v.uz = v.uz * v.q; ` +
        `v.b = v.nvy; v.q = v.hit ? 1 / (1 + ${n(T.friction)} * v.h) : 1; ` +
        `v.nvx = (12 * v.ux - v.ox) / v.h * v.q; v.nvz = (12 * v.uz - v.oz) / v.h * v.q; ` +
        `v.nvy = v.hit && v.b < -60 ? -0.2 * v.b : math.min(120, (v.py + 12 * v.uy - v.oy) / v.h); };`,
        // --- Giro del torso sobre su eje: rueda hasta quedar de pecho o espalda.
        `v.on ? { v.q = 1 - v.uy * v.uy; ` +
        `v.twv = (v.twv + ${n(T.rollTorque)} * 4 * v.q * v.q * math.clamp(v.xy * 5, -1, 1) * v.zy * v.h) / (1 + (1.5 + 7 * v.q) * v.h); v.tw = v.tw + v.twv * v.h; };`,
        // --- Ejes del torso: X (izquierda), U (cabeza), Z (espalda).
        `v.on ? { v.q = 1 / math.max(0.02, 1 + v.uy); v.a = math.cos(v.tw); v.b = math.sin(v.tw); ` +
        `v.ex = 1 - v.q * v.ux * v.ux; v.ey = -v.ux; v.ez = -v.q * v.ux * v.uz; v.c = 1 - v.q * v.uz * v.uz; ` +
        `v.xx = v.a * v.ex - v.b * v.ez; v.xy = v.a * v.ey + v.b * v.uz; v.xz = v.a * v.ez - v.b * v.c; ` +
        `v.zx = v.b * v.ex + v.a * v.ez; v.zy = v.b * v.ey - v.a * v.uz; v.zz = v.b * v.ez + v.a * v.c; ` +
        `v.sup = ${n(rig.half)} * math.abs(v.xy) + math.max(${n(-rig.front)} * v.zy, ${n(-rig.back)} * v.zy); };`,

        ...Object.entries(LIMBS).flatMap(([id, limb]) => limbLines(id, limb, rig)),

        // --- Ejes del torso -> angulos y posicion del hueso raiz.
        `v.on ? { v.root_rx = -math.atan2(v.uz, v.zz); v.root_ry = math.asin(math.clamp(-v.xz, -1, 1)); v.root_rz = -math.atan2(v.xy, v.xx); ` +
        `v.root_x = ${n(lever)} * v.ux; v.root_y = v.py - 12${lever ? ` + ${n(lever)} * (v.uy - 1)` : ""}; v.root_z = ${n(lever)} * v.uz; };`,
    ];
}

/* ================= SALIDA ================= */

const geometries = loadGeometries();
const animations = {};
let written = 0;

for (const [name, cfg] of Object.entries(CORPSES)) {
    const path = join(RP, `entity/corpse_${name}.entity.json`);
    const json = readJson(cfg.base ? join(RP, `entity/corpse_${cfg.base}.entity.json`) : path);
    const desc = json["minecraft:client_entity"].description;

    // Un cadaver con copia propia del modelo guarda el nombre original.
    if (cfg.base) desc.identifier = `udaw:corpse_${name}`;
    const sourceId = desc.geometry.default.replace(/^geometry\.corpse\./, "geometry.");
    const source = geometries.get(sourceId);
    if (!source) throw new Error(`${name}: no encuentro el modelo ${sourceId}`);
    let { geo } = source;

    if (REPARENT[sourceId] || cfg.hide) {
        geo = structuredClone(geo);
        geo.description.identifier = cfg.base ? `geometry.corpse.${name}` : sourceId.replace(/^geometry\./, "geometry.corpse.");
        for (const bone of geo.bones) {
            Object.assign(bone, REPARENT[sourceId]?.[bone.name]);
            if (cfg.hide?.includes(bone.name)) delete bone.cubes;
        }
        const copy = source.legacy
            ? { format_version: source.format, [geo.description.identifier]: { ...source.legacy, bones: geo.bones } }
            : { format_version: source.format, "minecraft:geometry": [geo] };
        writeFileSync(
            join(RP, `models/entity/corpse_${name}.geo.json`),
            JSON.stringify(copy, null, 2) + "\n"
        );
    }

    const rig = readRig(geo);
    const bones = {
        [rig.rootName]: {
            rotation: ["v.root_rx", "v.root_ry", "v.root_rz"],
            position: ["v.root_x", "v.root_y", "v.root_z"],
        },
    };
    for (const [id, limb] of Object.entries(LIMBS)) {
        const { name: bone, bind } = rig.limbs[limb.rig];
        // Las rotaciones de reposo del modelo se suman a las de la animacion:
        // se restan para que el hueso apunte justo a donde dice la fisica.
        bones[bone] = {
            rotation: [
                `v.${id}_rx${bind[0] ? plus(-bind[0]) : ""}`,
                bind[1] ? Number(n(-bind[1])) : 0,
                `v.${id}_rz${bind[2] ? plus(-bind[2]) : ""}`,
            ],
        };
    }
    animations[`animation.corpse.ragdoll.${name}`] = { loop: true, bones };

    desc.geometry.default = geo.description.identifier;
    delete desc.queryable_geometry;
    desc.animations = { ragdoll: `animation.corpse.ragdoll.${name}` };
    desc.scripts = {
        initialize: buildInitialize(rig, cfg),
        pre_animation: buildPreAnimation(rig, cfg),
        animate: ["ragdoll"],
    };
    writeFileSync(path, JSON.stringify(json, null, 2) + "\n");
    written++;
}

writeFileSync(
    join(RP, "animations/corpse_ragdoll.animation.json"),
    JSON.stringify({ format_version: "1.8.0", animations }, null, 2) + "\n"
);
console.log(`Ragdoll procedural generado para ${written} cadaveres.`);
