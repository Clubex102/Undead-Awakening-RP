#!/usr/bin/env node
/**
 * Generador de los dos tajos de la bayoneta: hacia abajo (down) y hacia arriba
 * (up), que scripts/sable_combat.js va turnando.
 *
 * En tercera persona se escriben los brazos: el arma cuelga del derecho y se
 * queda en su pose de siempre. En primera se escribe el recorrido del ARMA en
 * coordenadas de camara y el script calcula los brazos. Como el arma se sujeta
 * distinto cargada y descargada, hay una animacion para cada caso (_loaded).
 *
 * El golpe cruza el centro en el tick `impact` de sable_combat.js (0,35 s).
 * Escribe animations/bayonet_combat.animation.json. No lo edites a mano.
 * Uso: node tools/generate-bayonet-combat.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { add, apply, boneAngles, boneMatrix, compose, flip, frame, mix, mul, sub, transpose, unit } from "./bone-math.mjs";
import { BIND_ORIGIN, FP, FP_ARM, RIGHT_ARM, RIGHT_ITEM, cam, camDir, dual, leftArm, num, time } from "./reload-kit.mjs";

const RP = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (path) => JSON.parse(readFileSync(join(RP, path), "utf8").replace(/^\uFEFF/, ""));

const LENGTH = 1;

/* ================= TERCERA PERSONA ================= */
// Brazos y cuerpo [inclinacion, giro, paso]. La primera y la ultima son la
// pose de sujetar el arma (animation.udaw.arquebus.arm_hold).
const HOLD = { right: [-75, 0, 0], left: [-90, 45, 0], body: [0, 0, 0] };
const THIRD = {
    down: [
        { t: 0.16, right: [-138, -6, 0], left: [-146, 38, 0], body: [-9, 9, 0.2] },
        { t: 0.24, right: [-142, -6, 0], left: [-150, 38, 0], body: [-10, 10, 0.4] },
        { t: 0.38, right: [-58, 6, 0], left: [-74, 46, 0], body: [9, -10, 1] },
        { t: 0.54, right: [-55, 6, 0], left: [-71, 46, 0], body: [9, -10, 1] },
    ],
    up: [
        { t: 0.16, right: [-54, 8, 0], left: [-70, 48, 0], body: [8, -8, 0.2] },
        { t: 0.24, right: [-52, 8, 0], left: [-68, 48, 0], body: [9, -8, 0.4] },
        { t: 0.4, right: [-128, -6, 0], left: [-138, 38, 0], body: [-9, 8, 1] },
        { t: 0.54, right: [-136, -6, 0], left: [-145, 38, 0], body: [-11, 8, 1] },
    ],
};

/* ================= PRIMERA PERSONA ================= */
// [derecha, arriba, delante] de la CAMARA. `hand` es el punto del arma junto
// al gatillo y `dir`, hacia donde apunta el canon.
const FIRST = {
    down: [
        { t: 0.16, hand: [11, -8, 20], dir: [-0.3, 0.85, 0.5] },
        { t: 0.24, hand: [11, -5, 19], dir: [-0.3, 0.97, 0.12] },
        { t: 0.31, hand: [11, -7, 19], dir: [-0.5, 0.62, 0.77] },
        { t: 0.38, hand: [12, -9.5, 21], dir: [-0.75, 0.1, 0.8] },
        { t: 0.54, hand: [12, -11, 21], dir: [-0.8, -0.04, 0.8] },
    ],
    up: [
        { t: 0.16, hand: [12, -11, 20], dir: [-0.75, -0.08, 0.8] },
        { t: 0.24, hand: [12, -11.5, 19.5], dir: [-0.78, -0.12, 0.8] },
        { t: 0.32, hand: [11.5, -10, 21], dir: [-0.65, 0.2, 0.85] },
        { t: 0.4, hand: [11, -8, 21], dir: [-0.45, 0.65, 0.75] },
        { t: 0.54, hand: [11, -6, 22], dir: [-0.25, 0.92, 0.38] },
    ],
};

/* ================= ARMA ================= */

const GUN = readJson("models/entity/arcabuz.geo.json")["minecraft:geometry"][0].bones[0];
const POSES = readJson("animations/arquebus.animation.json").animations;
const TRIGGER = [1.195, 5, 2];
const FORE = [1.195, 4.4, -5.5];         // donde apoya la mano izquierda
const ITEM_AT = sub(RIGHT_ITEM, RIGHT_ARM);
const MODEL_AXES = frame(flip([0, 0, -1]), [0, 1, 0]);

/** Arma en primera persona, quieta en la mano. */
function resting(poseName) {
    const pose = POSES[`animation.udaw.arquebus.${poseName}`].bones.root_item;
    const armR = boneMatrix(FP_ARM.rotation);
    const armAt = flip(add(RIGHT_ARM, FP_ARM.position));
    const local = flip(add(add(ITEM_AT, FP_ARM.item), add(sub(GUN.pivot, BIND_ORIGIN), pose.position)));
    const R = compose(armR, boneMatrix(pose.rotation));
    const at = add(armAt, apply(armR, local));
    return { armR, armAt, R, axes: compose(R, MODEL_AXES), point: (p) => add(at, apply(R, flip(sub(p, GUN.pivot)))) };
}

/* ================= CURVAS ================= */

/** Hermite cubica, sin pasarse de los valores escritos. */
function curve(points) {
    const slopes = points.map((p, i) => p.v.map((_, k) => {
        if (i === 0 || i === points.length - 1) return 0;
        const [a, c] = [points[i - 1], points[i + 1]];
        const [d1, d2] = [(p.v[k] - a.v[k]) / (p.t - a.t), (c.v[k] - p.v[k]) / (c.t - p.t)];
        return d1 * d2 <= 0 ? 0 : (2 * d1 * d2) / (d1 + d2);
    }));
    return (t) => {
        const i = Math.max(0, Math.min(points.length - 2, points.findIndex((p) => p.t >= t - 1e-9) - 1));
        const [a, b] = [points[i], points[i + 1]];
        const h = b.t - a.t;
        const u = Math.max(0, Math.min(1, (t - a.t) / h));
        const [u2, u3] = [u * u, u * u * u];
        return a.v.map((x, k) => x * (2 * u3 - 3 * u2 + 1) + slopes[i][k] * (u3 - 2 * u2 + u) * h + b.v[k] * (3 * u2 - 2 * u3) + slopes[i + 1][k] * (u3 - u2) * h);
    };
}

const FRAMES = [...Array(LENGTH * 120 + 1).keys()].map((i) => +(i / 120).toFixed(4));
const around = (rest, keys) => curve([{ t: 0, v: rest }, ...keys, { t: LENGTH, v: rest }]);

const third = (mode, side) => {
    const at = around(HOLD[side], THIRD[mode].map((k) => ({ t: k.t, v: k[side] })));
    return FRAMES.map((t) => ({ t, v: at(t) }));
};

function first(mode, poseName) {
    const G = resting(poseName);
    const [d0, u0] = transpose(G.axes);
    const at = around([...G.point(TRIGGER), ...d0, ...u0, 0], FIRST[mode].map((k) => {
        const d = unit(camDir(k.dir));
        // Lo de arriba del arma, siempre en el plano vertical del tajo.
        return { t: k.t, v: [...cam(k.hand), ...d, ...unit([0, Math.hypot(d[0], d[2]), -d[1]]), 1] };
    }));
    let near = FP_ARM.rotation;
    let nearLeft = [-90, 0, 0];
    const away = cam([-18, -30, 12]);
    return FRAMES.map((t) => {
        const v = at(t);
        const axes = frame(v.slice(3, 6), v.slice(6, 9));
        const turn = compose(axes, transpose(G.axes));
        const move = (p) => add(v.slice(0, 3), apply(turn, sub(p, G.point(TRIGGER))));
        const rotation = boneAngles(compose(turn, G.armR), near);
        near = rotation;
        const hand = mix(away, move(G.point(FORE)), v[9]);
        const left = leftArm(hand, cam([-15, -22, 3]), camDir([0, 1, 0]), [0.55, 1.5, 0.55], nearLeft);
        nearLeft = left.rotation;
        return { t, right: { rotation, position: sub(flip(move(G.armAt)), RIGHT_ARM) }, left };
    });
}

/* ================= ESCRITURA ================= */

const steady = (v) => FRAMES.map((t) => ({ t, v }));
const channel = (name, fp, tp) => `\t\t\t\t\t"${name}": ${dual(fp, tp, 0.6)}`;
const bone = (name, channels) => `\t\t\t\t"${name}": {\n${channels.join(",\n")}\n\t\t\t\t}`;

function body(mode) {
    const at = around(HOLD.body, THIRD[mode].map((k) => ({ t: k.t, v: k.body })));
    const keys = FRAMES.filter((_, i) => i % 5 === 0).map((t) => ({ t, v: at(t) }));
    const rotation = (f) => `\t\t\t\t\t"rotation": {\n${keys.map((k) => `\t\t\t\t\t\t"${time(k.t)}": [${f(...k.v).map((x) => (num(x, 1) === "0" ? "0" : `"${FP} ? 0 : ${num(x, 1)}"`)).join(", ")}]`).join(",\n")}\n\t\t\t\t\t}`;
    return [
        bone("waist", [rotation((lean, twist) => [lean, twist, 0])]),
        bone("head", [rotation((lean, twist) => [-lean * 0.8, -twist * 0.85, 0])]),
        bone("leftLeg", [rotation((_, __, step) => [-20 * step, 0, -2 * step])]),
        bone("rightLeg", [rotation((_, __, step) => [16 * step, 0, 3 * step])]),
    ].join(",\n");
}

const out = [];
const animation = (name, extra, bones) => out.push(`\t\t"animation.humanoid.bayonet_${name}": {\n\t\t\t"animation_length": ${LENGTH.toFixed(1)},${extra}\n\t\t\t"bones": {\n${bones}\n\t\t\t}\n\t\t}`);
for (const mode of Object.keys(THIRD)) {
    for (const [suffix, pose] of [["", "firstpersonempty"], ["_loaded", "firstperson"]]) {
        const fp = first(mode, pose);
        const pick = (side, c) => fp.map((f) => ({ t: f.t, v: f[side][c] }));
        animation(mode + suffix, '\n\t\t\t"override_previous_animation": true,', [
            bone("rightArm", [
                channel("rotation", pick("right", "rotation"), third(mode, "right")),
                channel("position", pick("right", "position"), steady([0, 0, -1])),
            ]),
            bone("leftArm", [
                channel("rotation", pick("left", "rotation"), third(mode, "left")),
                channel("position", pick("left", "position"), steady([-1, 0, -1.5])),
                channel("scale", steady([0.55, 1.5, 0.55]), steady([1, 1, 1])),
            ]),
            '\t\t\t\t"leftItem": {\n\t\t\t\t\t"scale": [0, 0, 0]\n\t\t\t\t}',
        ].join(",\n"));
    }
    animation(`${mode}_body`, "", body(mode));
}
const text = `{\n\t"format_version": "1.8.0",\n\t"animations": {\n${out.join(",\n")}\n\t}\n}\n`;
JSON.parse(text);
writeFileSync(join(RP, "animations/bayonet_combat.animation.json"), text);
