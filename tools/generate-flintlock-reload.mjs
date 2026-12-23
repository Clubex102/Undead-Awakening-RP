#!/usr/bin/env node
/**
 * Generador de la recarga de la FLINTLOCK: primera y tercera persona.
 *
 * Misma idea que generate-arquebus-reload.mjs: la varilla, la mano y el arma
 * siguen los tiempos de SOUND, medidos sobre sounds/items/reload2.ogg.
 *
 * Escribe tres animaciones de animations/flint_gun.animation.json:
 * reload (primera persona), thirdpersonreload y arm_reload (los brazos, que
 * lanza scripts/arm_pose.js con el sonido). No las edites a mano.
 *
 * Uso: node tools/generate-flintlock-reload.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { add, apply, boneAngles, boneMatrix, compose, flip, frame, length, mix, mul, sub, thin, transpose } from "./bone-math.mjs";
import { BIND_ORIGIN, FP, FP_ARM, HIDE_OFFHAND, LEFT_ARM, RIGHT_ARM, RIGHT_ITEM, animation, cam, camDir, clamp01, dual, hit, leftArm, objectEnd, pulse, smooth, track } from "./reload-kit.mjs";

const RP = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (path) => JSON.parse(readFileSync(join(RP, path), "utf8").replace(/^\uFEFF/, ""));

/* ================= TIEMPOS DEL SONIDO (segundos) ================= */

const SOUND = {
    draw: [0.15, 0.42],     // saca la varilla de su funda
    push: [1, 1.45],        // la mete por el canon
    thump: [1.62, 1.84],    // aplasta dos veces
    pull: [2.12, 2.56],     // la saca
    store: [2.66, 2.88],    // la guarda
    // Igual que "use_duration" en items/flintlockdefault.json (BP).
    end: 3,
};
const RAISE = [0, 0.2];
const LOWER = [2.8, SOUND.end];

/* ================= MODELO ================= */
// El canon apunta a +x y el hueso lleva un giro propio de 90 grados.

const GUN = "root_item";
const ROD = "root_item1";
const BONE = readJson("models/entity/flintlock.geo.json")["minecraft:geometry"][0].bones.find((b) => b.name === GUN);
const PIVOT = BONE.pivot;
const MUZZLE = [2.51, 7.41, -0.036];
const HANDLE = [-6, 5.6, -0.036];
const ROD_AXIS = [6.5, -0.036];          // altura y lado de la varilla guardada
const ROD_LENGTH = 4.315;                // del pivote a la punta
const ROD_LIFT = 0.91;                   // de la funda al canon
const ROD_OUT = 5.2;
const ROD_STRETCH = 1.4;                 // fuera de la funda se alarga

const FILE = "animations/flint_gun.animation.json";
const NAME = "animation.gun.";
const ANIMS = readJson(FILE).animations;
const staticPose = (name) => ANIMS[NAME + name].bones[GUN];
const TP_HOLD_RIGHT = { rotation: [-60, 0, -5], position: [0, 0, -1] };
const TP_REST_LEFT = { rotation: [0, 0, 0], position: [0, 0, 0] };

/* ================= VARILLA (en el espacio del arma) ================= */

function rodOffset(t) {
    const { draw, push, thump, pull, store } = SOUND;
    const y = ROD_LIFT;
    const back = 2.3;
    return track([
        { t: draw[0], v: [0, 0, 0] },
        { t: draw[1], v: [ROD_OUT, 0, 0] },
        { t: 0.55, v: [ROD_OUT + 0.9, 0.1, 0] },
        { t: 0.85, v: [ROD_OUT + 0.9, y, 0] },
        { t: push[0], v: [ROD_OUT, y, 0] },
        { t: push[1], v: [0.5, y, 0] },
        { t: push[1] + 0.07, v: [back, y, 0] },
        { t: thump[0], v: [0, y, 0], ease: hit },
        { t: thump[0] + 0.12, v: [back, y, 0] },
        { t: thump[1], v: [0, y, 0], ease: hit },
        { t: pull[0], v: [0, y, 0] },
        { t: pull[1], v: [ROD_OUT, y, 0] },
        { t: store[0], v: [ROD_OUT, 0, 0] },
        { t: store[1], v: [0, 0, 0] },
    ], t);
}
const rodStretch = (t) => track([
    { t: 0, v: [1] }, { t: SOUND.draw[0], v: [ROD_STRETCH] },
    { t: SOUND.store[1] - 0.06, v: [ROD_STRETCH] }, { t: SOUND.end, v: [1] },
], t)[0];
/** Distancia de la punta al sitio donde agarra la mano. */
const rodGrip = (t) => track([
    { t: 0, v: [0.3] }, { t: SOUND.draw[0], v: [0.3] }, { t: SOUND.draw[1], v: [1.6] },
    { t: SOUND.push[0], v: [1.6] }, { t: SOUND.push[1], v: [0.3] },
    { t: SOUND.pull[0], v: [0.3] }, { t: SOUND.pull[1], v: [1.6] }, { t: SOUND.store[1], v: [0.3] },
], t)[0];

const jolt = (t) => SOUND.thump.reduce((sum, at) => sum + pulse(t, at, 0.055), 0);

/* ================= VISTAS ================= */

const AXES = frame(flip([1, 0, 0]), [0, 1, 0]);
const scaled = (gun, v) => v.map((x, i) => x * gun.scale[i]);
const gunPoint = (gun, p) => add(gun.at, apply(gun.R, scaled(gun, flip(sub(p, PIVOT)))));

function gunWorld(arm, item, pose) {
    const R = boneMatrix(arm.rotation);
    const offset = add(add(sub(RIGHT_ITEM, RIGHT_ARM), item), add(sub(PIVOT, BIND_ORIGIN), pose.position));
    return {
        R: compose(R, boneMatrix(add(BONE.rotation, pose.rotation))),
        at: add(flip(add(RIGHT_ARM, arm.position)), apply(R, flip(offset))),
        scale: pose.scale ?? [1, 1, 1],
    };
}
function aimGun(muzzle, out, top, scale) {
    const gun = { R: compose(frame(out, top), transpose(AXES)), at: [0, 0, 0], scale };
    return { ...gun, at: sub(muzzle, gunPoint(gun, MUZZLE)) };
}
function blendGun(a, b, u) {
    const axes = (g) => transpose(compose(g.R, AXES));
    const [x, y] = [axes(a), axes(b)];
    const gun = { R: compose(frame(mix(x[0], y[0], u), mix(x[1], y[1], u)), transpose(AXES)), at: [0, 0, 0], scale: a.scale };
    return { ...gun, at: sub(mix(gunPoint(a, HANDLE), gunPoint(b, HANDLE), u), gunPoint(gun, HANDLE)) };
}

const VIEWS = {
    first: (() => {
        const load = gunWorld(FP_ARM, FP_ARM.item, { rotation: [174.78, -21.23, -307.81], position: [-7.06, 23, -6] });
        load.at = add(load.at, camDir([-1.2, 0.4, -1]));
        return {
            start: gunWorld(FP_ARM, FP_ARM.item, staticPose("firstpersonempty")),
            load,
            finish: gunWorld(FP_ARM, FP_ARM.item, staticPose("firstperson2")),
            shoulder: cam([-15, -17, 5]),
            back: camDir([0.2, 0.3, 1]),
            armScale: [0.38, 1.5, 0.38],
            rest: cam([-9, -17, 10]),
        };
    })(),
    third: (() => {
        const hold = gunWorld(TP_HOLD_RIGHT, [0, 0, 0], staticPose("thirdperson"));
        return {
            start: hold,
            load: aimGun(flip([1, 18.5, -10]), flip([0.4, 0.85, -0.25]), flip([0, 0.25, 1]), hold.scale),
            finish: hold,
            shoulder: flip(LEFT_ARM),
            back: flip([0, 0.5, 1]),
            armScale: [1, 1, 1],
            rest: flip([6, 12.6, 0]),
        };
    })(),
};

const raised = (t) => (t < RAISE[1] ? smooth(clamp01(t / RAISE[1])) : 1 - smooth(clamp01((t - LOWER[0]) / (LOWER[1] - LOWER[0]))));
function gunAt(view, t) {
    const gun = blendGun(t < 1 ? view.start : view.finish, view.load, raised(t));
    return { ...gun, at: add(gun.at, mul(apply(gun.R, flip([-1, 0, 0])), 0.6 * jolt(t))) };
}

/** Punto de la varilla que toca la mano. */
function rodPoint(view, t) {
    const tip = ROD_LENGTH * rodStretch(t) - rodGrip(t);
    return gunPoint(gunAt(view, t), add([PIVOT[0] + tip, ...ROD_AXIS], rodOffset(t)));
}
function handAt(view, t) {
    const enter = smooth(clamp01(t / SOUND.draw[0]));
    const leave = smooth(clamp01((t - 2.88) / (SOUND.end - 2.88)));
    return mix(rodPoint(view, t), view.rest, Math.max(1 - enter, leave));
}

/* ================= DE MUNDO A HUESOS ================= */

function rootFor(gun, arm, item, near) {
    const R = boneMatrix(arm.rotation);
    const local = apply(transpose(R), sub(gun.at, flip(add(RIGHT_ARM, arm.position))));
    return {
        rotation: sub(boneAngles(compose(transpose(R), gun.R), add(near, BONE.rotation)), BONE.rotation),
        position: sub(flip(local), add(add(sub(RIGHT_ITEM, RIGHT_ARM), item), sub(PIVOT, BIND_ORIGIN))),
    };
}

/** Brazo derecho en tercera persona: la mano se queda en la empunadura. */
const TP_LOAD_RIGHT = (() => {
    const hand = gunPoint(VIEWS.third.load, HANDLE);
    const R = compose(frame(sub(flip(RIGHT_ARM), hand), flip([0, 0.5, 1])), transpose(frame([0, 1, 0], flip([0, 0, 1]))));
    const at = sub(hand, apply(R, flip(sub([-6, 12.6, 0], RIGHT_ARM))));
    return { rotation: boneAngles(R, TP_HOLD_RIGHT.rotation), position: sub(flip(at), RIGHT_ARM) };
})();
const rightArm = (t) => ({
    rotation: mix(TP_HOLD_RIGHT.rotation, TP_LOAD_RIGHT.rotation, raised(t)),
    position: mix(TP_HOLD_RIGHT.position, TP_LOAD_RIGHT.position, raised(t)),
});

/* ================= MUESTREO Y ESCRITURA ================= */

const RATE = 120;
const TIMES = [...new Set([...Array.from({ length: SOUND.end * RATE + 1 }, (_, i) => +(i / RATE).toFixed(4)), ...Object.values(SOUND).flat()])].sort((a, b) => a - b);
function sample(fn, start) {
    let near = start;
    return TIMES.map((t) => {
        const v = fn(t, near);
        near = v.rotation;
        return { t, ...v };
    });
}
const pick = (samples, key) => samples.map((s) => ({ t: s.t, v: s[key] }));
const channel = (samples, key, tolerance) => thin(pick(samples, key), tolerance);

function gunAnimation(view, armAt, item, start) {
    const root = sample((t, near) => rootFor(gunAt(view, t), armAt(t), item, near), start.rotation);
    const rod = TIMES.map((t) => ({ t, position: rodOffset(t), scale: [rodStretch(t), 1, 1] }));
    const bones = {
        [GUN]: { rotation: channel(root, "rotation", 0.25), position: channel(root, "position", 0.03) },
        [ROD]: { position: channel(rod, "position", 0.03), scale: channel(rod, "scale", 0.01) },
    };
    if (start.scale) bones[GUN].scale = [{ t: 0, v: start.scale }];
    return bones;
}

const { first, third } = VIEWS;
const fpLeft = sample((t, near) => leftArm(handAt(first, t), first.shoulder, first.back, first.armScale, near), [0, 0, 0]);
const tpLeft = sample((t, near) => {
    const arm = leftArm(handAt(third, t), third.shoulder, third.back, third.armScale, near);
    const u = Math.min(smooth(clamp01(t / 0.1)), 1 - smooth(clamp01((t - 2.86) / (SOUND.end - 2.86))));
    return { rotation: mix(TP_REST_LEFT.rotation, arm.rotation, u), position: mix(TP_REST_LEFT.position, arm.position, u) };
}, [0, 0, 0]);
const tpRight = TIMES.map((t) => ({ t, ...rightArm(t) }));
const fpRight = TIMES.map((t) => ({ t, ...FP_ARM }));

const arms = {
    rightArm: { rotation: dual(pick(fpRight, "rotation"), pick(tpRight, "rotation"), 0.5), position: dual(pick(fpRight, "position"), pick(tpRight, "position"), 0.06) },
    leftArm: {
        rotation: dual(pick(fpLeft, "rotation"), pick(tpLeft, "rotation"), 1.2),
        position: dual(pick(fpLeft, "position"), pick(tpLeft, "position"), 0.12),
        scale: `[${first.armScale.map((x) => `"${FP} ? ${x} : 1"`).join(", ")}]`,
    },
    ...HIDE_OFFHAND,
};

let text = readFileSync(join(RP, FILE), "utf8");
function write(name, body) {
    const id = `"${NAME}${name}"`;
    const at = text.indexOf(id);
    if (at >= 0) {
        const start = text.indexOf("{", at);
        text = text.slice(0, start) + body + text.slice(objectEnd(text, start));
        return;
    }
    const after = objectEnd(text, text.indexOf("{", text.indexOf(`"${NAME}reload"`)));
    text = `${text.slice(0, after)},\n\t\t${id}: ${body}${text.slice(after)}`;
}
write("reload", animation(gunAnimation(first, () => FP_ARM, FP_ARM.item, staticPose("firstpersonempty")), SOUND.end));
write("thirdpersonreload", animation(gunAnimation(third, rightArm, [0, 0, 0], staticPose("thirdperson")), SOUND.end));
write("arm_reload", animation(arms, SOUND.end, '\n\t\t\t"override_previous_animation": true,'));
JSON.parse(text.replace(/^\uFEFF/, ""));
writeFileSync(join(RP, FILE), text);

const reach = Math.max(...tpLeft.map((s) => length(s.position)));
console.log(`Recarga de la flintlock generada (${SOUND.end} s). Estiron maximo del brazo izquierdo en tercera persona: ${reach.toFixed(1)} px.`);
