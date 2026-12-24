#!/usr/bin/env node
/**
 * Generador de los 4 tajos de la ALABARDA, a dos manos, en primera y tercera
 * persona.
 *
 * Se escribe el recorrido del ARMA (donde se agarra y hacia donde apunta) y el
 * script calcula los brazos: la mano derecha manda y la izquierda va siempre
 * sobre el asta. El agarre se desliza: corto para cargar, largo para golpear.
 *
 * Cada tajo son dos animaciones que scripts/sable_combat.js lanza a la vez:
 *   - halberd_X      : brazos y arma. Pisa las animaciones vanilla.
 *   - halberd_X_body : giro de cintura y paso adelante. Se SUMA a las vanilla,
 *                      asi que las piernas siguen andando y la cabeza mirando.
 *
 * El filo cruza el centro en el tick `impact` de scripts/sable_combat.js. Si
 * cambias uno, mueve el otro.
 *
 * Escribe animations/halberd_combat.animation.json. No lo edites a mano.
 * Uso: node tools/generate-halberd.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { add, apply, boneAngles, boneMatrix, compose, flip, frame, length, mul, sub, transpose, unit } from "./bone-math.mjs";
import { BIND_ORIGIN, FP, FP_ARM, LEFT_ARM, RIGHT_ARM, RIGHT_ITEM, cam, camDir, dual, leftArm, num, time } from "./reload-kit.mjs";

const RP = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (path) => JSON.parse(readFileSync(join(RP, path), "utf8").replace(/^\uFEFF/, ""));

/* ================= AJUSTES (lo que se puede tocar) ================= */

const LENGTH = 1.5;
const TP_SCALE = 1.25;      // el arma crece un poco al golpear en tercera persona

// Tercera persona. Todo en [derecha, arriba, delante] respecto al TORSO.
//   hand : mano derecha.   dir  : hacia donde apunta la cabeza del arma.
//   edge : hacia donde mira el filo.
//   grip : [derecha, izquierda], agarre medido desde el pomo (el asta mide 40).
//   body : [inclinacion, giro (+ = a la derecha), paso].
const THIRD = {
    up: [
        { t: 0.2, hand: [6, 22, 6], dir: [0.15, 0.95, 0.2], edge: [0, -0.2, 1], grip: [20, 11], body: [-4, 14, 0] },
        { t: 0.45, hand: [4, 30, 1], dir: [0.1, 0.7, -0.7], edge: [0, 0.7, 0.7], grip: [21, 12], body: [-12, 16, 0.2] },
        { t: 0.56, hand: [3.6, 29, 5], dir: [0.05, 0.95, 0.1], edge: [0, -0.1, 1], grip: [19, 10], body: [0, 4, 0.7] },
        { t: 0.65, hand: [2.6, 19, 10.5], dir: [0, 0.5, 0.87], edge: [0, -0.87, 0.5], grip: [15, 6], body: [18, -8, 1] },
        { t: 0.74, hand: [2.2, 13.5, 9.5], dir: [0, 0.02, 1], edge: [0, -1, 0.02], grip: [14, 5], body: [25, -10, 1] },
        { t: 0.98, hand: [2.4, 14, 9.3], dir: [0, 0.06, 1], edge: [0, -1, 0.06], grip: [14, 5], body: [23, -8, 0.9] },
    ],
    down: [
        { t: 0.2, hand: [6, 15, 7], dir: [0.35, -0.1, 0.9], edge: [0.6, 0.6, 0], grip: [19, 10], body: [12, 14, 0] },
        { t: 0.36, hand: [5.5, 12.5, 7.5], dir: [0.3, -0.25, 0.92], edge: [0, 0.95, 0.25], grip: [17, 8], body: [20, 20, 0.3] },
        { t: 0.5, hand: [3.6, 15.5, 11], dir: [0.05, 0.25, 0.97], edge: [0, 0.97, -0.25], grip: [14, 5], body: [6, 2, 1] },
        { t: 0.6, hand: [2.8, 23, 9.5], dir: [-0.05, 0.85, 0.52], edge: [0, 0.52, -0.85], grip: [14, 5], body: [-8, -10, 1] },
        { t: 0.72, hand: [2.8, 27.5, 6.5], dir: [-0.05, 0.98, -0.18], edge: [0, -0.18, -0.98], grip: [16, 7], body: [-13, -14, 0.8] },
        { t: 0.95, hand: [3.5, 26, 6.5], dir: [0, 1, 0], edge: [0.3, 0, -0.95], grip: [17, 8], body: [-8, -10, 0.5] },
    ],
    // De izquierda a derecha.
    left: [
        { t: 0.22, hand: [2, 18, 9], dir: [-0.6, 0.35, 0.7], edge: [-0.4, -0.6, 0], grip: [19, 10], body: [2, -26, 0] },
        { t: 0.42, hand: [-1.5, 17, 9.5], dir: [-0.8, 0.12, 0.55], edge: [0.6, 0, 0.8], grip: [19, 10], body: [4, -52, 0.2] },
        { t: 0.6, hand: [3, 16.5, 11], dir: [0, 0.2, 1], edge: [1, 0, 0], grip: [14, 5], body: [9, 0, 1] },
        { t: 0.7, hand: [6.5, 16.5, 9], dir: [0.6, 0.18, 0.8], edge: [0.8, 0, -0.6], grip: [14, 5], body: [8, 38, 1] },
        { t: 0.8, hand: [8, 17, 7], dir: [0.82, 0.16, 0.55], edge: [0.55, 0, -0.82], grip: [15, 6], body: [6, 54, 0.9] },
        { t: 1.02, hand: [8, 17, 6.6], dir: [0.85, 0.12, 0.5], edge: [0.5, 0, -0.85], grip: [16, 7], body: [4, 48, 0.6] },
    ],
    // De derecha a izquierda.
    right: [
        { t: 0.22, hand: [7.5, 18, 6.5], dir: [0.7, 0.35, 0.6], edge: [0.4, -0.6, 0], grip: [19, 10], body: [2, 28, 0] },
        { t: 0.46, hand: [8, 17.5, 5], dir: [0.88, 0.14, 0.42], edge: [-0.42, 0, 0.88], grip: [20, 11], body: [4, 56, 0.2] },
        { t: 0.65, hand: [3.4, 16.5, 11], dir: [0, 0.2, 1], edge: [-1, 0, 0], grip: [14, 5], body: [9, 0, 1] },
        { t: 0.75, hand: [0.4, 16, 10.5], dir: [-0.55, 0.18, 0.83], edge: [-0.83, 0, -0.55], grip: [14, 5], body: [8, -36, 1] },
        { t: 0.85, hand: [-1.4, 16, 9.5], dir: [-0.75, 0.16, 0.66], edge: [-0.66, 0, -0.75], grip: [15, 6], body: [6, -52, 0.9] },
        { t: 1.06, hand: [-1.2, 16, 9.3], dir: [-0.77, 0.08, 0.63], edge: [-0.63, 0, -0.77], grip: [16, 7], body: [4, -46, 0.6] },
    ],
};

// Primera persona. [derecha, arriba, delante] de la CAMARA; `hand` es el punto
// del asta a 14 del pomo y `left` donde va la mano izquierda, que es la que se ve.
const FIRST_GRIP = 14;
const FIRST = {
    up: [
        { t: 0.24, hand: [11, -12, 24], dir: [-0.12, 1, 0.05], edge: [-0.15, 0, 1], left: 21 },
        { t: 0.46, hand: [7, 1, 23], dir: [-0.05, 0.9, -0.42], edge: [0, 0.42, 0.9], left: 20 },
        { t: 0.57, hand: [6, -3, 22], dir: [-0.08, 0.95, 0.3], edge: [0, -0.3, 0.95], left: 20 },
        { t: 0.65, hand: [5, -12, 21], dir: [-0.15, 0.5, 0.87], edge: [0, -0.87, 0.5], left: 21 },
        { t: 0.74, hand: [5, -15, 21], dir: [-0.17, 0.12, 0.98], edge: [0, -1, 0.12], left: 21 },
        { t: 0.98, hand: [5, -14.5, 21], dir: [-0.17, 0.15, 0.98], edge: [0, -1, 0], left: 21 },
    ],
    down: [
        { t: 0.2, hand: [11, -16, 22], dir: [-0.1, 0.15, 0.98], edge: [-0.7, 0.6, 0], left: 21 },
        { t: 0.36, hand: [9, -17, 21], dir: [-0.15, 0, 1], edge: [0, 1, 0], left: 21 },
        { t: 0.5, hand: [6, -14, 21], dir: [-0.14, 0.34, 0.93], edge: [0, 0.93, -0.34], left: 21 },
        { t: 0.6, hand: [6, -6, 24], dir: [-0.08, 0.93, 0.36], edge: [0, 0.36, -0.93], left: 20 },
        { t: 0.72, hand: [8, -3, 26], dir: [0, 1, -0.1], edge: [0, -0.1, -1], left: 20 },
        { t: 0.95, hand: [11, -6, 27], dir: [0.05, 1, 0], edge: [-0.4, 0, -0.9], left: 20 },
    ],
    left: [
        { t: 0.24, hand: [2, -9.5, 23], dir: [-0.55, 0.65, 0.5], edge: [-0.3, 0.3, -0.8], left: 20 },
        { t: 0.44, hand: [-7, -9.5, 21], dir: [-0.86, 0.32, 0.42], edge: [0.42, 0, 0.9], left: 19 },
        { t: 0.53, hand: [-2, -9.5, 21], dir: [-0.55, 0.3, 0.78], edge: [0.8, 0, 0.55], left: 20 },
        { t: 0.6, hand: [5, -9.5, 21], dir: [-0.08, 0.28, 0.95], edge: [1, 0, 0.08], left: 21 },
        { t: 0.68, hand: [12, -9.5, 21], dir: [0.5, 0.32, 0.8], edge: [0.8, 0, -0.5], left: 20 },
        { t: 0.82, hand: [17, -9.5, 22], dir: [0.76, 0.45, 0.46], edge: [0.5, 0, -0.86], left: 19 },
        { t: 1.02, hand: [17, -9.5, 23], dir: [0.72, 0.55, 0.42], edge: [0.5, 0, -0.86], left: 19 },
    ],
    right: [
        { t: 0.24, hand: [15, -9.5, 25], dir: [0.3, 0.9, 0.3], edge: [-0.5, 0, 0.8], left: 20 },
        { t: 0.48, hand: [17, -9.5, 22], dir: [0.78, 0.42, 0.46], edge: [-0.46, 0, 0.88], left: 19 },
        { t: 0.58, hand: [12, -9.5, 21], dir: [0.45, 0.32, 0.83], edge: [-0.85, 0, 0.45], left: 20 },
        { t: 0.65, hand: [5, -9.5, 21], dir: [-0.1, 0.28, 0.95], edge: [-1, 0, -0.1], left: 21 },
        { t: 0.73, hand: [-3, -9.5, 21], dir: [-0.62, 0.3, 0.72], edge: [-0.76, 0, -0.62], left: 20 },
        { t: 0.86, hand: [-8, -9.5, 22], dir: [-0.84, 0.34, 0.42], edge: [-0.44, 0, -0.88], left: 19 },
        { t: 1.06, hand: [-7, -9.5, 22], dir: [-0.82, 0.38, 0.42], edge: [-0.44, 0, -0.88], left: 19 },
    ],
};

const TOLERANCE = 0.7;      // error maximo al quitar fotogramas (grados y pixeles)

/* ================= ARMA ================= */
// Espacio de calculo de bone-math: el modelo con la x cambiada de signo.

const MESH_BONE = readJson("models/entity/texturemesh.geo.json")["minecraft:geometry"][0].bones[0];
const POSES = readJson("animations/halberd.animation.json").animations;

/** Puntos del arma en el espacio del hueso rightItem, segun su pose fija. */
function weapon(poseName) {
    const pose = POSES[poseName].bones[MESH_BONE.name];
    const mesh = MESH_BONE.texture_meshes[0];
    const meshM = boneMatrix(mesh.rotation);
    const boneM = boneMatrix(add(MESH_BONE.rotation, pose.rotation));
    const meshAt = add([-mesh.position[0], -mesh.position[1], mesh.position[2]], [MESH_BONE.pivot[0], 0, -MESH_BONE.pivot[2]]);
    const boneAt = flip(add(sub(MESH_BONE.pivot, BIND_ORIGIN), pose.position));
    // El icono es de 32 px y ocupa las 32 unidades del modelo.
    const pixel = (x, y) => {
        const local = add([-x, 0, y], [mesh.local_pivot[0], mesh.local_pivot[1] - 0.5, -mesh.local_pivot[2]]);
        return add(apply(boneM, add(apply(meshM, local), meshAt)), boneAt);
    };
    // Pomo abajo a la derecha, punta arriba a la izquierda, hacha abajo a la izquierda.
    const shaft = (s) => pixel(31 - s / Math.SQRT2, 31 - s / Math.SQRT2);
    return { shaft, axes: frame(sub(shaft(40), shaft(0)), sub(pixel(4, 16), pixel(10, 10))) };
}

const ITEM_AT = sub(RIGHT_ITEM, RIGHT_ARM);

/* ================= CURVAS ================= */

/** Hermite cubica por todos los numeros de cada fotograma. */
function curve(points) {
    const slope = (i) => (i === 0 || i === points.length - 1
        ? points[0].v.map(() => 0)
        : points[0].v.map((_, k) => {
            const [a, b, c] = [points[i - 1], points[i], points[i + 1]];
            const [d1, d2] = [(b.v[k] - a.v[k]) / (b.t - a.t), (c.v[k] - b.v[k]) / (c.t - b.t)];
            return d1 * d2 <= 0 ? 0 : (2 * d1 * d2) / (d1 + d2);      // sin pasarse de largo
        }));
    const slopes = points.map((_, i) => slope(i));
    return (t) => {
        const i = Math.max(0, Math.min(points.length - 2, points.findIndex((p) => p.t >= t - 1e-9) - 1));
        const [a, b] = [points[i], points[i + 1]];
        const h = b.t - a.t;
        const u = Math.max(0, Math.min(1, (t - a.t) / h));
        const [u2, u3] = [u * u, u * u * u];
        return a.v.map((x, k) => x * (2 * u3 - 3 * u2 + 1) + slopes[i][k] * (u3 - 2 * u2 + u) * h + b.v[k] * (3 * u2 - 2 * u3) + slopes[i + 1][k] * (u3 - u2) * h);
    };
}

const FRAMES = [...Array(Math.round(LENGTH * 120) + 1).keys()].map((i) => +(i / 120).toFixed(4));
const body3 = ([r, u, f]) => [r, u, -f];
const rows = (m) => transpose(m);

/* ================= TERCERA PERSONA ================= */

function third(mode) {
    const W = weapon("animation.udaw.halberd_tpp");
    // Reposo: brazo caido y arma como la sujeta el attachable.
    const restHand = add(flip(add(RIGHT_ARM, ITEM_AT)), W.shaft(16));
    const rest = { v: [...restHand, ...rows(W.axes)[0], ...rows(W.axes)[1], 16, 7, 1, 0] };
    const at = curve([
        { t: 0, ...rest },
        ...THIRD[mode].map((k) => ({ t: k.t, v: [...body3(k.hand), ...unit(body3(k.dir)), ...unit(body3(k.edge)), ...k.grip, TP_SCALE, 1] })),
        { t: LENGTH, ...rest },
    ]);
    const near = { arm: [0, 0, 0], item: [0, 0, 0], left: [0, 0, 0] };
    let stretch = 0;
    const out = FRAMES.map((t) => {
        const v = at(t);
        const [hand, dir, edge, gripR, gripL, k, on] = [v.slice(0, 3), v.slice(3, 6), v.slice(6, 9), v[9], v[10], v[11], v[12]];
        const axes = frame(dir, edge);
        // `on` apaga las manos al empezar y al acabar: ahi los brazos cuelgan.
        const reach = (shoulder, palm, target, id, back) => {
            const s = flip(shoulder);
            const d = length(sub(target, s));
            const y = Math.max(1, Math.min(1.12, d / 9.4));
            stretch = Math.max(stretch, on > 0.99 ? d - 9.4 * y : 0);
            // La palma de leftArm es la de la mano izquierda; la derecha, reflejada.
            const pose = leftArm(target, s, back, [1, y, 1], near[id]);
            if (id === "arm") {
                const R = boneMatrix(pose.rotation);
                pose.position = sub(flip(sub(target, apply(R, flip([-1, -9.4 * y, 0])))), RIGHT_ARM);
            }
            pose.rotation.forEach((x, i) => { near[id][i] = x; });
            return { rotation: mul(pose.rotation, on), position: mul(pose.position, on), scale: [1, 1 + (y - 1) * on, 1] };
        };
        const back = body3([0, 0.3, -1]);
        const arm = reach(RIGHT_ARM, null, hand, "arm", back);
        const armR = boneMatrix(arm.rotation);
        const armAt = flip(add(RIGHT_ARM, arm.position));
        // rightItem: lo que falta para que el arma quede donde dice el recorrido.
        const itemR = compose(transpose(armR), compose(axes, transpose(W.axes)));
        const inv = 1 / arm.scale[1];
        const local = apply(transpose(armR), sub(hand, armAt)).map((x, i) => (i === 1 ? x * inv : x));
        const itemAt = sub(local, apply(itemR, mul(W.shaft(gripR), k)));
        const item = { rotation: boneAngles(itemR, near.item), position: sub(flip(itemAt), ITEM_AT) };
        near.item = item.rotation;
        const grab = add(hand, mul(rows(axes)[0], (gripL - gripR) * k));
        const left = reach(LEFT_ARM, null, grab, "left", back);
        return { t, arm, item: { ...item, scale: [k, k, k] }, left };
    });
    return { out, stretch };
}

/* ================= PRIMERA PERSONA ================= */

function first(mode) {
    const W = weapon("animation.udaw.halberd_fpp");
    const restR = boneMatrix(FP_ARM.rotation);
    const restAt = flip(add(RIGHT_ARM, FP_ARM.position));
    const world = (p) => add(restAt, apply(restR, add(p, flip(add(ITEM_AT, FP_ARM.item)))));
    const restAxes = compose(restR, W.axes);
    const restGrip = world(W.shaft(FIRST_GRIP));
    const rest = { v: [...restGrip, ...rows(restAxes)[0], ...rows(restAxes)[1], 18, 0] };
    const at = curve([
        { t: 0, ...rest },
        ...FIRST[mode].map((k) => ({ t: k.t, v: [...cam(k.hand), ...unit(camDir(k.dir)), ...unit(camDir(k.edge)), k.left, 1] })),
        { t: LENGTH, ...rest },
    ]);
    let near = FP_ARM.rotation;
    let nearLeft = [-90, 0, 0];
    const away = cam([-18, -30, 12]);
    return FRAMES.map((t) => {
        const v = at(t);
        const axes = frame(v.slice(3, 6), v.slice(6, 9));
        const delta = compose(axes, transpose(restAxes));
        const R = compose(delta, restR);
        const pivot = add(v.slice(0, 3), apply(delta, sub(restAt, restGrip)));
        const rotation = boneAngles(R, near);
        near = rotation;
        const grab = add(v.slice(0, 3), mul(rows(axes)[0], v[9] - FIRST_GRIP));
        const hand = add(away, mul(sub(grab, away), v[10]));
        const shoulder = cam([-15, -22, 3]);
        const left = leftArm(hand, shoulder, camDir([0, 1, 0]), [0.55, 1.5, 0.55], nearLeft);
        nearLeft = left.rotation;
        return { t, arm: { rotation, position: sub(flip(pivot), RIGHT_ARM), scale: [1, 1, 1] }, item: { rotation: [0, 0, 0], position: FP_ARM.item, scale: [1, 1, 1] }, left: { ...left, scale: [0.55, 1.5, 0.55] } };
    });
}

/* ================= CINTURA Y PIERNAS ================= */

function bodyBones(mode) {
    const at = curve([{ t: 0, v: [0, 0, 0] }, ...THIRD[mode].map((k) => ({ t: k.t, v: k.body })), { t: LENGTH, v: [0, 0, 0] }]);
    const keys = FRAMES.filter((_, i) => i % 5 === 0).map((t) => ({ t, v: at(t) }));
    const channel = (f) => `{\n${keys.map((k) => `\t\t\t\t\t\t"${time(k.t)}": [${f(...k.v).map((x) => (num(x, 1) === "0" ? "0" : `"${FP} ? 0 : ${num(x, 1)}"`)).join(", ")}]`).join(",\n")}\n\t\t\t\t\t}`;
    const bone = (name, channels) => `\t\t\t\t"${name}": {\n${Object.entries(channels).map(([c, f]) => `\t\t\t\t\t"${c}": ${channel(f)}`).join(",\n")}\n\t\t\t\t}`;
    return [
        bone("waist", { rotation: (lean, twist) => [lean, twist, 0] }),
        // La cabeza deshace casi todo el giro: sigue mirando al enemigo.
        bone("head", { rotation: (lean, twist) => [-lean * 0.8, -twist * 0.85, 0] }),
        bone("leftLeg", { rotation: (_, __, step) => [-24 * step, 0, -3 * step] }),
        bone("rightLeg", { rotation: (_, __, step) => [20 * step, 0, 4 * step] }),
    ].join(",\n");
}

/* ================= ESCRITURA ================= */

const RESET = Object.fromEntries(["arm", "item", "left"].map((n) => [n, n]));
const NAMES = { arm: "rightArm", item: "rightItem", left: "leftArm" };
const block = [];
for (const mode of Object.keys(THIRD)) {
    const tp = third(mode);
    const fp = first(mode);
    const bones = Object.keys(RESET).map((id) => {
        const channels = ["rotation", "position", "scale"].map((c) => {
            const pick = (list) => list.map((f) => ({ t: f.t, v: f[id][c] }));
            return `\t\t\t\t\t"${c}": ${dual(pick(fp), pick(tp.out), c === "scale" ? 0.02 : TOLERANCE)}`;
        });
        return `\t\t\t\t"${NAMES[id]}": {\n${channels.join(",\n")}\n\t\t\t\t}`;
    });
    // Lo que lleve en la otra mano se esconde: esa mano sujeta el asta.
    bones.push('\t\t\t\t"leftItem": {\n\t\t\t\t\t"scale": [0, 0, 0]\n\t\t\t\t}');
    block.push(`\t\t"animation.humanoid.halberd_${mode}": {\n\t\t\t"animation_length": ${LENGTH.toFixed(1)},\n\t\t\t"override_previous_animation": true,\n\t\t\t"bones": {\n${bones.join(",\n")}\n\t\t\t}\n\t\t}`);
    block.push(`\t\t"animation.humanoid.halberd_${mode}_body": {\n\t\t\t"animation_length": ${LENGTH.toFixed(1)},\n\t\t\t"bones": {\n${bodyBones(mode)}\n\t\t\t}\n\t\t}`);
    console.log(`${mode}: los brazos se separan del hombro ${tp.stretch.toFixed(1)} px como mucho`);
}
const text = `{\n\t"format_version": "1.8.0",\n\t"animations": {\n${block.join(",\n")}\n\t}\n}\n`;
JSON.parse(text);
writeFileSync(join(RP, "animations/halberd_combat.animation.json"), text);
