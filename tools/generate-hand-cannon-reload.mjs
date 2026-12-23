#!/usr/bin/env node
/**
 * Generador de las dos recargas del CANON DE MANO (metralla y aceite), en
 * primera y tercera persona.
 *
 * Misma idea que generate-arquebus-reload.mjs: todo sigue los tiempos de
 * SOUND, medidos sobre sounds/items/reload1.ogg (metralla) y reload4.ogg
 * (aceite). Los dos audios son iguales hasta el segundo golpe; el de aceite
 * anade al final el encaje de la botella.
 *
 * Escribe seis animaciones de animations/hand_cannon.animation.json, tres por
 * modo (1 = metralla, 2 = aceite): first_person_reload, third_person_reload y
 * arm_reload. No las edites a mano.
 *
 * Uso: node tools/generate-hand-cannon-reload.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { add, apply, boneAngles, boneMatrix, compose, flip, frame, length, mix, mul, sub, thin, transpose, unit } from "./bone-math.mjs";
import { BIND_ORIGIN, FP, FP_ARM, LEFT_ARM, RIGHT_ARM, RIGHT_ITEM, animation, cam, camDir, clamp01, dual, hit, kick, leftArm, objectEnd, pulse, smooth, track } from "./reload-kit.mjs";

const RP = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (path) => JSON.parse(readFileSync(join(RP, path), "utf8").replace(/^\uFEFF/, ""));

/* ================= TIEMPOS DEL SONIDO (segundos) ================= */

const SOUND = {
    uncork: 0.15,                 // destapa el frasco
    pour: [1.25, 2.2],            // cae la polvora
    cork: 3.2,                    // lo tapa
    ball: [4.05, 4.18],           // apoya la carga y la mete
    pull: [5.06, 5.74, 5.85, 6.48], // saca la baqueta en dos tirones
    push: [7.12, 7.76],           // la empuja por el canon
    thump: [8.07, 8.42],          // dos golpes
    seat: 9.89,                   // solo aceite: encaja la botella
};
// "end" es igual que "use_duration" en items/hand_cannon.json y
// items/hand_cannon_oil.json (BP). "lower": el arma vuelve a su sitio.
const MODES = [
    { id: 1, oil: false, lower: 8.5, end: 9 },
    { id: 2, oil: true, lower: 10.1, end: 10.6 },
];
const RAISE = 0.5;
const POCKET = 3.6;               // la mano ya ha dejado el frasco

/* ================= MODELO ================= */

const MODEL = Object.fromEntries(readJson("models/entity/hand_cannon.geo.json")["minecraft:geometry"][0].bones.map((b) => [b.name, b]));
const GUN = "root_item";
const ROD = "root_item2";
const FLASK = "root_item1";
const BOTTLE = "oil_bottle";
const SHOT = "root_item3";
const POWDER = "root_item4";
const WAD = "root_item5";
const rest = (bone) => MODEL[bone].rotation ?? [0, 0, 0];

const MUZZLE = [0, 12.287, 7.844];
const GRIP = [0, 10.4, 21.5];            // donde sujeta la mano derecha
const ROD_TIP = [0, 10.5, 5];
const ROD_DROP = 1.787;                  // de debajo del canon al anima
const ROD_OUT = 12.6;
const FLASK_SPOUT = [2.04, 2.98, -0.1];  // del pivote al pitorro, sin el giro del hueso

const FILE = "animations/hand_cannon.animation.json";
const NAME = "animation.hand_cannon.";
const ANIMS = readJson(FILE).animations;
const staticPose = (name) => ANIMS[NAME + name].bones;
const TP_HOLD_RIGHT = { rotation: [-75, 0, 0], position: [0, 0, -1] };
const TP_HOLD_LEFT = { rotation: [-90, 45, 0], position: [-1, 0, -1.5] };

/* ================= BAQUETA (en el espacio del arma) ================= */

const jolt = (t) => pulse(t, SOUND.thump[0], 0.06) + pulse(t, SOUND.thump[1], 0.06) + 0.45 * pulse(t, SOUND.ball[1], 0.05) + 0.3 * pulse(t, SOUND.ball[0], 0.05);

function rodOffset(mode, t) {
    const { pull, push, thump } = SOUND;
    const y = ROD_DROP;
    const back = -3.6;
    const after = mode.oil ? [
        // Hay que sacarla del todo: la botella va en la boca.
        { t: thump[1] + 0.06, v: [0, y, 0] },
        { t: 8.82, v: [0, y, -ROD_OUT] },
        { t: 8.94, v: [0, 0, -ROD_OUT] },
        { t: 9.22, v: [0, 0, 0] },
    ] : [
        { t: thump[1] + 0.06, v: [0, y, 0] },
        { t: thump[1] + 0.24, v: [0, 0, 0] },
    ];
    return track([
        { t: pull[0], v: [0, 0, 0] },
        { t: pull[1], v: [0, 0, -ROD_OUT / 2] },
        { t: pull[2], v: [0, 0, -ROD_OUT / 2] },
        { t: pull[3], v: [0, 0, -ROD_OUT] },
        { t: pull[3] + 0.14, v: [0, 0.2, -ROD_OUT - 0.6] },
        { t: push[0] - 0.14, v: [0, y, -ROD_OUT - 0.6] },
        { t: push[0], v: [0, y, -ROD_OUT] },
        { t: push[1], v: [0, y, -0.6] },
        { t: push[1] + 0.1, v: [0, y, back] },
        { t: thump[0], v: [0, y, 0], ease: hit },
        { t: thump[0] + 0.16, v: [0, y, back] },
        { t: thump[1], v: [0, y, 0], ease: hit },
        ...after,
    ], t);
}
/** Donde agarra la mano la baqueta, desde la punta. */
const rodGrip = (t) => track([
    { t: SOUND.pull[1], v: [1] }, { t: SOUND.pull[2], v: [7.4] }, { t: SOUND.push[0], v: [7.4] },
    { t: SOUND.push[0] + 0.3, v: [4] }, { t: SOUND.push[1], v: [1] },
    { t: SOUND.thump[1] + 0.06, v: [1] }, { t: 8.82, v: [5] }, { t: 8.94, v: [5] }, { t: 9.22, v: [1] },
], t)[0];

/* ================= VISTAS ================= */

const GUN_AXES = frame(flip([0, 0, -1]), [0, 1, 0]);
const gunPoint = (gun, p) => add(gun.at, apply(gun.R, flip(sub(p, MODEL[GUN].pivot))));

function gunWorld(arm, item, pose) {
    const R = boneMatrix(arm.rotation);
    const offset = add(add(sub(RIGHT_ITEM, RIGHT_ARM), item), add(sub(MODEL[GUN].pivot, BIND_ORIGIN), pose.position));
    return { R: compose(R, boneMatrix(pose.rotation)), at: add(flip(add(RIGHT_ARM, arm.position)), apply(R, flip(offset))) };
}
function aimGun(muzzle, out, top) {
    const gun = { R: compose(frame(out, top), transpose(GUN_AXES)), at: [0, 0, 0] };
    return { ...gun, at: sub(muzzle, gunPoint(gun, MUZZLE)) };
}
function blendGun(a, b, u) {
    const axes = (g) => transpose(compose(g.R, GUN_AXES));
    const [x, y] = [axes(a), axes(b)];
    const gun = { R: compose(frame(mix(x[0], y[0], u), mix(x[1], y[1], u)), transpose(GUN_AXES)), at: [0, 0, 0] };
    return { ...gun, at: sub(mix(gunPoint(a, GRIP), gunPoint(b, GRIP), u), gunPoint(gun, GRIP)) };
}

const VIEWS = {
    first: (() => {
        const load = gunWorld(FP_ARM, FP_ARM.item, { rotation: [-10.6769, 5.4118, -125.7672], position: [-8, 19, -23] });
        load.at = add(load.at, camDir([3, -2.5, 3]));
        const near = (v) => add(gunPoint(load, MUZZLE), camDir(v));
        const pocket = cam([-13, -21, 14]);
        return {
            start: gunWorld(FP_ARM, FP_ARM.item, staticPose("first_person_empty")[GUN]),
            load,
            finish: gunWorld(FP_ARM, FP_ARM.item, staticPose("firstperson_hold")[GUN]),
            down: camDir([0, -1, 0]),
            side: camDir([0, 0, -1]),
            shoulder: cam([-18, -21, 6]),
            back: camDir([0.2, 0.3, 1]),
            armScale: [0.58, 1.6, 0.58],
            flask: { away: () => ({ at: pocket }), show: near([-6.5, -3, -1]), over: near([-3, 4.2, -0.3]) },
            pocket,
            rest: cam([-17, -28, 12]),
            upright: camDir([0.35, 0.9, 0.2]),
            pouring: camDir([0.62, -0.78, 0]),
            // Botella guardada dentro del canon: [antes, despues].
            bottle: [[0, 0, 5], [0, 0, 0]],
        };
    })(),
    third: (() => {
        const load = aimGun(flip([1.6, 23.6, -8.6]), flip([5.8, 26.5, -1.2]), flip([-0.15, 0, 1]));
        const near = (v) => add(gunPoint(load, MUZZLE), flip(v));
        const pose = staticPose("third_person");
        const hold = gunWorld(TP_HOLD_RIGHT, [0, 0, 0], pose[GUN]);
        // El frasco cuelga del arma y vuelve a su sitio al acabar.
        const hang = add(MODEL[FLASK].pivot, pose[FLASK].position);
        const pocket = flip([5.8, 11, -3.6]);
        return {
            start: hold,
            load,
            finish: hold,
            down: flip([0, -1, 0]),
            side: flip([0, 0, 1]),
            shoulder: flip(LEFT_ARM),
            back: flip([0, 0.5, 1]),
            armScale: [1, 1, 1],
            flask: { away: (gun) => ({ at: gunPoint(gun, hang), R: compose(gun.R, boneMatrix(rest(FLASK))) }), show: flip([5.4, 16.5, -9]), over: near([2.9, 3.6, 0]) },
            pocket,
            rest: pocket,
            upright: flip([-0.3, 0.95, -0.1]),
            pouring: flip([-0.65, -0.76, 0]),
            bottle: [pose[BOTTLE].position, pose[BOTTLE].position],
        };
    })(),
};

const lowering = (mode, t) => smooth(clamp01((t - mode.lower) / (mode.end - mode.lower)));
const raised = (mode, t) => (t < RAISE ? smooth(clamp01(t / RAISE)) : 1 - lowering(mode, t));
function gunAt(view, mode, t) {
    const gun = blendGun(t < 5 ? view.start : view.finish, view.load, raised(mode, t));
    const press = mode.oil ? 0.6 * pulse(t, SOUND.seat, 0.06) : 0;
    return { ...gun, at: add(gun.at, mul(apply(gun.R, flip([0, 0, 1])), 0.75 * jolt(t) + press)) };
}

/** Frasco: posicion del pivote y giro. */
const FLASK_AXES = frame(flip(FLASK_SPOUT), flip([0, 0, 1]));
function flaskAt(view, mode, t) {
    const { uncork, pour, cork } = SOUND;
    const { show, over } = view.flask;
    const away = view.flask.away(gunAt(view, mode, t));
    const tap = (at) => add(at, mul(view.down, 0.9));
    const at = track([
        { t: 0, v: away.R ? away.at : mix(away.at, show, 0.5) },
        { t: uncork, v: show, ease: kick },
        { t: uncork + 0.07, v: tap(show), ease: kick },
        { t: uncork + 0.22, v: show },
        { t: 0.65, v: show },
        { t: pour[0] - 0.08, v: over },
        { t: pour[1], v: over },
        { t: 2.8, v: show },
        { t: cork - 0.08, v: show },
        { t: cork, v: tap(show), ease: hit },
        { t: cork + 0.12, v: show },
        { t: POCKET, v: away.at },
    ], t);
    if (away.R && (t === 0 || t >= POCKET)) return { at, R: away.R };

    const tilt = track([{ t: 0.6, v: [0] }, { t: pour[0], v: [1] }, { t: pour[1], v: [1] }, { t: 2.75, v: [0] }], t)[0];
    const shaking = clamp01((t - pour[0]) / 0.1) * clamp01((pour[1] - t) / 0.1);
    const shake = shaking * 0.4 * Math.sin((t - pour[0]) * 2 * Math.PI * 6);
    const mid = unit(add(add(view.upright, view.pouring), mul(sub(view.pouring, mul(view.down, 0.7)), 1.2)));
    let spout = tilt < 0.5 ? mix(view.upright, mid, tilt * 2) : mix(mid, view.pouring, tilt * 2 - 1);
    let side = view.side;
    if (away.R) {
        // Se descuelga del arma y se vuelve a colgar girando poco a poco.
        const hung = transpose(compose(away.R, FLASK_AXES));
        const u = Math.max(1 - smooth(clamp01(t / uncork)), smooth(clamp01((t - cork - 0.12) / (POCKET - cork - 0.12))));
        spout = mix(unit(spout), hung[0], u);
        side = mix(side, hung[1], u);
    }
    return { at: add(at, mul(view.down, shake)), R: compose(frame(spout, side), transpose(FLASK_AXES)) };
}
const flaskSpout = (view, mode, t) => { const f = flaskAt(view, mode, t); return add(f.at, apply(f.R, flip(FLASK_SPOUT))); };

/** Metralla o taco: sube con la mano hasta la boca y baja por el canon. */
function shotAt(view, mode, t) {
    const [touch, drop] = SOUND.ball;
    const mouth = (z) => gunPoint(gunAt(view, mode, t), add(MUZZLE, [0, 0, z]));
    return track([
        { t: POCKET + 0.05, v: view.pocket },
        { t: touch - 0.12, v: mouth(-2.8) },
        { t: touch, v: mouth(-0.5), ease: hit },
        { t: touch + 0.05, v: mouth(-0.5) },
        { t: drop, v: mouth(1.4), ease: hit },
        { t: drop + 0.12, v: mouth(6) },
    ], t);
}

/** Botella (modo aceite): del cinto a la boca del canon. */
const BOTTLE_TIMES = [9.32, 9.68];
function bottleAt(view, mode, t) {
    const out = (z) => gunPoint(gunAt(view, mode, t), add(MODEL[BOTTLE].pivot, [0, 0, z]));
    return track([
        { t: BOTTLE_TIMES[0], v: view.pocket },
        { t: BOTTLE_TIMES[1], v: out(-5.5) },
        { t: SOUND.seat, v: out(0), ease: hit },
        { t: mode.lower, v: out(0) },
        { t: mode.end, v: out(view.bottle[1][2]) },
    ], t);
}

const rodPoint = (view, mode, t) => gunPoint(gunAt(view, mode, t), add(add(ROD_TIP, rodOffset(mode, t)), [0, 0, rodGrip(t)]));

/** Punto que toca la palma izquierda: tramos, y entre ellos se mezcla. */
function handAt(view, mode, t) {
    const hold = (p, gap) => add(p, mul(unit(sub(view.shoulder, p)), gap));
    const neck = apply(view.load.R, flip([0, 0, -2]));
    const parts = [
        { to: POCKET - 0.05, at: () => hold(flaskAt(view, mode, t).at, 1.5) },
        { from: POCKET + 0.05, to: SOUND.ball[0], at: () => hold(shotAt(view, mode, Math.min(t, SOUND.ball[0])), 1.4) },
        { from: SOUND.pull[0] - 0.12, to: mode.oil ? 9.22 : SOUND.thump[1] + 0.2, at: () => rodPoint(view, mode, t) },
        ...(mode.oil ? [{ from: BOTTLE_TIMES[0], to: mode.lower, at: () => hold(add(bottleAt(view, mode, t), neck), 1.6) }] : []),
        { from: mode.end, to: mode.end, at: () => view.rest },
    ];
    const i = parts.findIndex((p) => t <= p.to);
    const part = parts[i];
    if (part.from === undefined || t >= part.from) return part.at();
    const before = parts[i - 1];
    return mix(before.at(), part.at(), smooth((t - before.to) / (part.from - before.to)));
}

/* ================= DE MUNDO A HUESOS ================= */

function rootFor(gun, arm, item, near) {
    const R = boneMatrix(arm.rotation);
    const local = apply(transpose(R), sub(gun.at, flip(add(RIGHT_ARM, arm.position))));
    return {
        rotation: boneAngles(compose(transpose(R), gun.R), near),
        position: sub(flip(local), add(add(sub(RIGHT_ITEM, RIGHT_ARM), item), sub(MODEL[GUN].pivot, BIND_ORIGIN))),
    };
}
const childFor = (gun, bone, at, R, near) => ({
    rotation: R ? sub(boneAngles(compose(transpose(gun.R), R), add(near, rest(bone))), rest(bone)) : [0, 0, 0],
    position: sub(flip(apply(transpose(gun.R), sub(at, gun.at))), sub(MODEL[bone].pivot, MODEL[GUN].pivot)),
});

const TP_LOAD_RIGHT = (() => {
    const hand = gunPoint(VIEWS.third.load, GRIP);
    const R = compose(frame(sub(flip(RIGHT_ARM), hand), flip([0, 0.5, 1])), transpose(frame([0, 1, 0], flip([0, 0, 1]))));
    const at = sub(hand, apply(R, flip(sub([-6, 12.6, 0], RIGHT_ARM))));
    return { rotation: boneAngles(R, TP_HOLD_RIGHT.rotation), position: sub(flip(at), RIGHT_ARM) };
})();
const rightArm = (mode, t) => ({
    rotation: mix(TP_HOLD_RIGHT.rotation, TP_LOAD_RIGHT.rotation, raised(mode, t)),
    position: mix(TP_HOLD_RIGHT.position, TP_LOAD_RIGHT.position, raised(mode, t)),
});

/* ================= MUESTREO ================= */

const RATE = 120;
const timesOf = (mode) => [...new Set([
    ...Array.from({ length: Math.round(mode.end * RATE) + 1 }, (_, i) => +(i / RATE).toFixed(4)),
    ...Object.values(SOUND).flat(), ...BOTTLE_TIMES, mode.lower, POCKET,
])].filter((t) => t <= mode.end).sort((a, b) => a - b);
function sample(times, fn, start) {
    let near = start;
    return times.map((t) => {
        const v = fn(t, near);
        near = v.rotation;
        return { t, ...v };
    });
}
const pick = (samples, key) => samples.map((s) => ({ t: s.t, v: s[key] }));
const channel = (samples, key, tolerance) => thin(pick(samples, key), tolerance);
const between = (samples, from, to) => samples.filter((s) => s.t >= from && s.t <= to);
const ON = [1, 1, 1];
const OFF = [0, 0, 0];
/** Se ve solo entre `from` y `to`, con la escala `size`. */
const shown = (from, to, size = ON) => [
    ...(from > 0 ? [{ t: 0, v: OFF }, { t: from, pre: OFF, v: size }] : [{ t: 0, v: size }]),
    ...(to === undefined ? [] : [{ t: to, pre: size, v: OFF }]),
];

function gunAnimation(view, mode, armAt, item, start) {
    const times = timesOf(mode);
    const at = (t) => gunAt(view, mode, t);
    const root = sample(times, (t, near) => rootFor(at(t), armAt(t), item, near), start[GUN].rotation);
    const rod = times.map((t) => ({ t, position: rodOffset(mode, t) }));
    const hangs = view === VIEWS.third;
    const flask = between(sample(times, (t, near) => {
        const f = flaskAt(view, mode, t);
        return childFor(at(t), FLASK, f.at, f.R, near);
    }, [0, 0, 0]), 0, POCKET);
    const shot = between(times.map((t) => ({ t, ...childFor(at(t), SHOT, shotAt(view, mode, t)) })), POCKET + 0.05, SOUND.ball[1] + 0.12);
    const powder = between(sample(times, (t, near) => {
        const from = flaskSpout(view, mode, t);
        const to = gunPoint(at(t), add(MUZZLE, [0, 0, 0.6]));
        const R = compose(frame(sub(from, to), view.side), transpose(frame([0, 1, 0], flip([0, 0, -1]))));
        return { ...childFor(at(t), POWDER, mix(from, to, 0.5), R, near), size: length(sub(from, to)) / 2 };
    }, [0, 0, 0]), SOUND.pour[0], SOUND.pour[1]);

    const load = (visible) => (visible
        ? { position: channel(shot, "position", 0.04), scale: shown(POCKET + 0.05, SOUND.ball[1] + 0.12) }
        : { scale: [{ t: 0, v: OFF }] });
    const bottle = !mode.oil ? { position: [{ t: 0, v: view.bottle[0] }] } : {
        position: channel(between(times.map((t) => ({ t, ...childFor(at(t), BOTTLE, bottleAt(view, mode, t)) })), BOTTLE_TIMES[0], mode.end), "position", 0.04),
        scale: shown(BOTTLE_TIMES[0]),
    };
    return {
        [GUN]: { rotation: channel(root, "rotation", 0.25), position: channel(root, "position", 0.04) },
        [ROD]: { position: channel(rod, "position", 0.04) },
        [FLASK]: { rotation: channel(flask, "rotation", 0.8), position: channel(flask, "position", 0.05), ...(hangs ? {} : { scale: shown(0, POCKET) }) },
        [BOTTLE]: bottle,
        [SHOT]: load(!mode.oil),
        [WAD]: load(mode.oil),
        [POWDER]: {
            rotation: channel(powder, "rotation", 1), position: channel(powder, "position", 0.05),
            scale: shown(SOUND.pour[0], SOUND.pour[1], [1, powder[Math.floor(powder.length / 2)].size, 1]),
        },
    };
}

function armAnimation(mode) {
    const { first, third } = VIEWS;
    const times = timesOf(mode);
    const fpLeft = sample(times, (t, near) => leftArm(handAt(first, mode, t), first.shoulder, first.back, first.armScale, near), [0, 0, 0]);
    const tpLeft = sample(times, (t, near) => {
        const arm = leftArm(handAt(third, mode, t), third.shoulder, third.back, third.armScale, near);
        const u = Math.min(smooth(clamp01(t / 0.12)), 1 - lowering({ lower: mode.lower + 0.1, end: mode.end }, t));
        return { rotation: mix(TP_HOLD_LEFT.rotation, arm.rotation, u), position: mix(TP_HOLD_LEFT.position, arm.position, u) };
    }, TP_HOLD_LEFT.rotation);
    const tpRight = times.map((t) => ({ t, ...rightArm(mode, t) }));
    const fpRight = times.map((t) => ({ t, ...FP_ARM }));
    const reach = tpLeft.reduce((m, s) => (length(s.position) > m[0] ? [length(s.position), s.t] : m), [0, 0]);
    console.log(`Modo ${mode.id} (${mode.end} s): estiron maximo del brazo izquierdo en tercera persona ${reach[0].toFixed(1)} px, en ${reach[1]} s.`);
    return {
        rightArm: { rotation: dual(pick(fpRight, "rotation"), pick(tpRight, "rotation"), 0.5), position: dual(pick(fpRight, "position"), pick(tpRight, "position"), 0.06) },
        leftArm: {
            rotation: dual(pick(fpLeft, "rotation"), pick(tpLeft, "rotation"), 1.2),
            position: dual(pick(fpLeft, "position"), pick(tpLeft, "position"), 0.12),
            scale: `[${first.armScale.map((x) => `"${FP} ? ${x} : 1"`).join(", ")}]`,
        },
        // La botella de la mano secundaria se esconde mientras la mano trabaja.
        ...(mode.oil ? { leftItem: { scale: [{ t: 0, v: OFF }] } } : {}),
    };
}

/* ================= ESCRITURA ================= */

let text = readFileSync(join(RP, FILE), "utf8");
function write(name, body, after) {
    const id = `"${NAME}${name}"`;
    const at = text.indexOf(id);
    if (at >= 0) {
        const start = text.indexOf("{", at);
        text = text.slice(0, start) + body + text.slice(objectEnd(text, start));
        return;
    }
    const end = objectEnd(text, text.indexOf("{", text.indexOf(`"${NAME}${after}"`)));
    text = `${text.slice(0, end)},\n\t\t${id}: ${body}${text.slice(end)}`;
}
for (const mode of MODES) {
    const fp = `first_person_reload${mode.id}`;
    const tp = `third_person_reload${mode.id}`;
    write(fp, animation(gunAnimation(VIEWS.first, mode, () => FP_ARM, FP_ARM.item, staticPose("first_person_empty")), mode.end));
    write(tp, animation(gunAnimation(VIEWS.third, mode, (t) => rightArm(mode, t), [0, 0, 0], staticPose("third_person")), mode.end), fp);
    write(`arm_reload${mode.id}`, animation(armAnimation(mode), mode.end, '\n\t\t\t"override_previous_animation": true,'), tp);
}
JSON.parse(text.replace(/^\uFEFF/, ""));
writeFileSync(join(RP, FILE), text);
