#!/usr/bin/env node
/**
 * Generador de los 4 tajos del sable: tercera Y primera persona.
 *
 * El juego usa la MISMA animacion del jugador para las dos vistas. En tercera
 * persona `rightArm` es el brazo del cuerpo; en primera, ese mismo hueso es el
 * que sujeta el sable delante de la camara. Un giro pensado para el brazo del
 * cuerpo saca el sable de la pantalla, asi que cada fotograma lleva dos
 * valores y Molang elige:
 *
 *     "variable.is_first_person ... ? <primera persona> : <tercera persona>"
 *
 *   - THIRD: los fotogramas de tercera persona, tal cual se animaron.
 *   - FIRST: el recorrido del sable visto por la camara. Se escribe como
 *     "donde esta la empunadura y hacia donde apunta la hoja" y este script
 *     calcula el giro y la posicion de `rightArm` que lo consiguen.
 *
 * Los dos recorridos duran lo mismo y la hoja cruza la mira en el tick de
 * impacto de scripts/sable_combat.js (up 0,50 s, down 0,30 s, left 0,50 s y
 * right 0,60 s). Si cambias `impact` alli, mueve aqui los tiempos.
 *
 * Reescribe SOLO los 4 tajos de animations/humanoid.custom.animation.json.
 * No los edites a mano: se sobrescriben.
 *
 * Uso: node tools/generate-sable-fpp.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const RP = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (path) => JSON.parse(readFileSync(join(RP, path), "utf8").replace(/^\uFEFF/, ""));

/* ================= AJUSTES (lo que se puede tocar) ================= */

const LENGTH = 1.1667;

// Tercera persona: rotacion de rightArm.
const THIRD = {
    up: { 0: [0, 0, 0], 0.25: [0, 0, 140], 0.375: [37.5, 0, 157.5], 0.4583: [-44.1066, 7.9936, 152.7342], 0.8333: [0, 0, 140], 1.1667: [0, 0, 0] },
    down: { 0: [0, 0, 0], 0.25: [35, 0, 0], 0.3333: [-46.59, 0, 0], 0.7083: [27.73, 0, 0], 1.1667: [0, 0, 0] },
    left: { 0: [0, 0, 0], 0.4167: [-121.0136, -20.2043, 54.7135], 0.5: [-13.9943, -9.1672, 75.4834], 0.625: [-10.1961, 1.9226, 107.1408], 0.875: [9.7134, 1.3279, 4.6467], 1.1667: [0, 0, 0] },
    right: { 0: [0, 0, 0], 0.3333: [0, 57.5, 130], 0.5: [-72.9508, 75.7101, 71.701], 0.5833: [-94.366, -55.198, 23.4707], 0.75: [-109.9043, -39.4271, 16.7648], 1.1667: [0, 0, 0] },
};

// Primera persona, en coordenadas de la CAMARA: [derecha, arriba, delante].
//   grip  : posicion de la empunadura, en pixeles de modelo (el centro de la
//           pantalla es 0,0 y el sable mide unos 45 de largo).
//   blade : hacia donde apunta la hoja.
//   edge  : hacia donde mira el filo (la direccion del corte).
// El primer y el ultimo fotograma son siempre la pose de reposo.
const FIRST = {
    // De arriba abajo: levanta el sable y lo deja caer sobre la mira.
    up: [
        { t: 0.22, grip: [17, -4, 26], blade: [-0.1, 1, 0.1], edge: [-0.3, -0.1, 0.95] },
        { t: 0.38, grip: [13, 5, 22], blade: [0.05, 0.95, -0.35], edge: [0, 0.35, 0.95] },
        { t: 0.45, grip: [10, -2, 20], blade: [-0.1, 0.9, 0.5], edge: [0, -0.5, 0.9] },
        { t: 0.5, grip: [8, -11, 18], blade: [-0.22, 0.42, 0.9], edge: [0, -0.9, 0.42] },
        { t: 0.56, grip: [6, -15, 17], blade: [-0.28, 0.05, 0.95], edge: [0, -1, 0.05] },
        { t: 0.72, grip: [5, -16, 17], blade: [-0.34, 0, 0.92], edge: [0, -1, 0] },
    ],
    // De abajo arriba: baja la punta y corta hacia el cielo.
    down: [
        { t: 0.17, grip: [15, -16, 18], blade: [-0.2, 0.05, 1], edge: [-0.7, 0.7, 0] },
        { t: 0.25, grip: [12, -17, 17], blade: [-0.3, -0.02, 0.95], edge: [0, 1, 0] },
        { t: 0.3, grip: [9, -12, 18], blade: [-0.25, 0.42, 0.9], edge: [0, 0.9, -0.42] },
        { t: 0.36, grip: [9, -5, 20], blade: [-0.12, 0.9, 0.45], edge: [0, 0.45, -0.9] },
        { t: 0.5, grip: [12, -2, 24], blade: [0.05, 1, 0], edge: [-0.2, 0, -1] },
        { t: 0.75, grip: [20, -5, 34], blade: [0, 1, 0], edge: [-0.95, 0, -0.3] },
    ],
    // De izquierda a derecha: cruza el sable y barre hacia fuera (reves).
    left: [
        { t: 0.25, grip: [3, -12, 22], blade: [-0.5, 0.7, 0.5], edge: [0.1, 0.7, -0.6] },
        { t: 0.4, grip: [-9, -13, 19], blade: [-0.85, 0.42, 0.4], edge: [0.4, 0.1, 0.9] },
        { t: 0.45, grip: [-4, -13, 19], blade: [-0.52, 0.4, 0.78], edge: [0.8, 0, 0.55] },
        { t: 0.5, grip: [4, -13, 19], blade: [-0.12, 0.38, 0.92], edge: [1, 0, 0.12] },
        { t: 0.57, grip: [13, -12, 19], blade: [0.5, 0.42, 0.75], edge: [0.8, 0, -0.55] },
        { t: 0.7, grip: [18, -11, 20], blade: [0.72, 0.55, 0.4], edge: [0.5, 0, -0.85] },
    ],
    // De derecha a izquierda: abre el brazo y barre hacia dentro.
    right: [
        { t: 0.3, grip: [21, -9, 25], blade: [0.35, 0.9, 0.15], edge: [-0.5, 0.1, 0.85] },
        { t: 0.48, grip: [19, -11, 20], blade: [0.72, 0.55, 0.38], edge: [-0.4, 0, 0.9] },
        { t: 0.54, grip: [13, -12, 19], blade: [0.45, 0.42, 0.78], edge: [-0.8, 0, 0.5] },
        { t: 0.6, grip: [5, -13, 19], blade: [-0.14, 0.38, 0.92], edge: [-1, 0, -0.12] },
        { t: 0.67, grip: [-3, -13, 19], blade: [-0.65, 0.38, 0.66], edge: [-0.7, 0, -0.7] },
        { t: 0.8, grip: [-7, -14, 19], blade: [-0.86, 0.36, 0.36], edge: [-0.35, -0.1, -0.9] },
    ],
};

// Error maximo al quitar fotogramas que sobran (grados y pixeles).
const TOLERANCE = 0.6;

/* ================= MATEMATICAS ================= */
// Espacio de calculo: x izquierda, y arriba, z delante (mano derecha), que es
// el del modelo con la x cambiada de signo.

const D = Math.PI / 180;
const add = (a, b) => a.map((x, i) => x + b[i]);
const sub = (a, b) => a.map((x, i) => x - b[i]);
const mul = (a, k) => a.map((x) => x * k);
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => mul(a, 1 / Math.hypot(...a));
const flip = ([x, y, z]) => [-x, y, z];
// Matrices por filas.
const apply = (m, v) => m.map((row) => dot(row, v));
const transpose = (m) => m[0].map((_, i) => m.map((row) => row[i]));
const compose = (a, b) => { const c = transpose(b); return a.map((row) => c.map((col) => dot(row, col))); };

/** Rotacion de hueso de Bedrock (grados) -> matriz Rz·Ry·Rx. */
function boneMatrix([rx, ry, rz]) {
    const [x, y, z] = [-rx * D, -ry * D, rz * D];
    const X = [[1, 0, 0], [0, Math.cos(x), -Math.sin(x)], [0, Math.sin(x), Math.cos(x)]];
    const Y = [[Math.cos(y), 0, Math.sin(y)], [0, 1, 0], [-Math.sin(y), 0, Math.cos(y)]];
    const Z = [[Math.cos(z), -Math.sin(z), 0], [Math.sin(z), Math.cos(z), 0], [0, 0, 1]];
    return compose(Z, compose(Y, X));
}

/** Inversa de boneMatrix, eligiendo el giro equivalente mas cercano a `near`. */
function boneAngles(m, near) {
    const y = Math.asin(Math.max(-1, Math.min(1, -m[2][0])));
    const x = Math.atan2(m[2][1], m[2][2]);
    const z = Math.atan2(m[1][0], m[0][0]);
    const raw = [-x / D, -y / D, z / D];
    const turn = (a, b) => a + 360 * Math.round((b - a) / 360);
    const options = [raw, [raw[0] + 180, 180 - raw[1], raw[2] + 180]].map((o) => o.map((a, i) => turn(a, near[i])));
    const cost = (o) => Math.hypot(...sub(o, near));
    return cost(options[0]) <= cost(options[1]) ? options[0] : options[1];
}

/* ================= POSE DE REPOSO ================= */

// Pose de primera persona vanilla (animation.player.first_person.empty_hand),
// pivotes del jugador y camara.
const ARM_PIVOT = [-5, 22, 0];
const ITEM_PIVOT = [-6, 15, 1];
const REST_ARM = { rotation: [95, -45, 115], position: [13.5, -10, 12] };
const REST_ITEM_POSITION = [0, 0, -1];
const CAMERA = [0, 27.41, 0];
// Un attachable enlazado al hueso de la mano tiene su origen 24 px mas arriba.
const BIND_ORIGIN = [0, 24, 0];

const restArm = boneMatrix(REST_ARM.rotation);
const restPivot = flip(add(ARM_PIVOT, REST_ARM.position));

/** Marco (hoja, filo, plano) del sable, por columnas. */
function frame(blade, edge) {
    const b = unit(blade);
    const e = unit(sub(edge, mul(b, dot(edge, b))));
    return transpose([b, e, cross(b, e)]);
}

/** Donde queda el sable en reposo, leido del modelo y de animation.sable.fpp. */
function restSable() {
    const bone = readJson("models/entity/texturemesh.geo.json")["minecraft:geometry"][0].bones[0];
    const pose = readJson("animations/diamond_Sable.animation.json").animations["animation.sable.fpp"].bones[bone.name];
    const mesh = bone.texture_meshes[0];
    const size = 32 / 16; // px de modelo por pixel del icono (texture_width / 16)

    const meshM = boneMatrix(mesh.rotation);
    const boneM = boneMatrix(add(bone.rotation, pose.rotation));
    const meshAt = add([-mesh.position[0], -mesh.position[1], mesh.position[2]], [bone.pivot[0], 0, -bone.pivot[2]]);
    const boneAt = flip(add(sub(bone.pivot, BIND_ORIGIN), pose.position));
    const itemAt = flip(add(sub(ITEM_PIVOT, ARM_PIVOT), REST_ITEM_POSITION));

    const toWorld = (px, py) => {
        const local = add([-px * size, 0, py * size], [mesh.local_pivot[0], mesh.local_pivot[1] - 0.5, -mesh.local_pivot[2]]);
        const inBone = add(apply(meshM, local), meshAt);
        return add(apply(restArm, add(add(apply(boneM, inBone), boneAt), itemAt)), restPivot);
    };
    // En el icono la punta esta arriba a la izquierda, la empunadura en
    // (13, 13) y el filo mira abajo a la izquierda (el lado de la guarda).
    const grip = toWorld(13, 13);
    return { grip, frame: frame(sub(toWorld(1, 1), grip), sub(toWorld(9, 13), toWorld(13, 9))) };
}

const REST = restSable();

/* ================= RECORRIDO ================= */

/** Curva suave (Hermite cubica) por los fotogramas clave de la camara. */
function path(keys) {
    const cols = transpose(REST.frame);
    const rest = [...REST.grip, ...cols[0], ...cols[1]];
    const camera = flip(CAMERA);
    const points = [
        { t: 0, v: rest },
        ...keys.map((k) => ({ t: k.t, v: [...add(flip(k.grip), camera), ...unit(flip(k.blade)), ...unit(flip(k.edge))] })),
        { t: LENGTH, v: rest },
    ];
    const slope = (i) => (i === 0 || i === points.length - 1
        ? points[0].v.map(() => 0)
        : mul(sub(points[i + 1].v, points[i - 1].v), 1 / (points[i + 1].t - points[i - 1].t)));

    return (t) => {
        const i = Math.max(0, Math.min(points.length - 2, points.findIndex((p) => p.t >= t) - 1));
        const [a, b] = [points[i], points[i + 1]];
        const h = b.t - a.t;
        const u = Math.max(0, Math.min(1, (t - a.t) / h));
        const [u2, u3] = [u * u, u * u * u];
        const v = add(
            add(mul(a.v, 2 * u3 - 3 * u2 + 1), mul(slope(i), (u3 - 2 * u2 + u) * h)),
            add(mul(b.v, 3 * u2 - 2 * u3), mul(slope(i + 1), (u3 - u2) * h)),
        );
        return { grip: v.slice(0, 3), frame: frame(v.slice(3, 6), v.slice(6, 9)) };
    };
}

/** Giro y posicion de rightArm que ponen el sable en esa pose. */
function armFor(pose, near) {
    const delta = compose(pose.frame, transpose(REST.frame));
    const pivot = add(pose.grip, apply(delta, sub(restPivot, REST.grip)));
    return [...boneAngles(compose(delta, restArm), near), ...sub(flip(pivot), ARM_PIVOT)];
}

function lerpKeys(keys, t) {
    const i = Math.max(1, keys.findIndex((k) => k.t >= t - 1e-9));
    const [a, b] = [keys[i - 1], keys[i]];
    return add(a.v, mul(sub(b.v, a.v), (t - a.t) / (b.t - a.t)));
}

function bake(mode) {
    const third = Object.entries(THIRD[mode]).map(([t, v]) => ({ t: +t, v })).sort((a, b) => a.t - b.t);
    const forced = new Set(third.map((k) => k.t));
    const at = path(FIRST[mode]);

    // Muestreo fino (240 por segundo) con angulos continuos.
    const times = [...new Set([...Array(Math.floor(LENGTH * 240) + 1).keys()].map((i) => +(i / 240).toFixed(4)).concat([...forced]))]
        .filter((t) => t <= LENGTH).sort((a, b) => a - b);
    let near = REST_ARM.rotation;
    const fine = times.map((t) => {
        const v = armFor(at(t), near);
        near = v.slice(0, 3);
        return { t, v };
    });

    // Se quedan solo los fotogramas necesarios. Los de tercera persona son
    // obligatorios: asi su movimiento no cambia nada.
    const keep = [fine[0]];
    let from = 0;
    while (from < fine.length - 1) {
        let to = from + 1;
        while (to < fine.length - 1 && !forced.has(fine[to].t)) {
            const [a, b] = [fine[from], fine[to + 1]];
            const ok = fine.slice(from + 1, to + 1).every((k) => {
                const guess = add(a.v, mul(sub(b.v, a.v), (k.t - a.t) / (b.t - a.t)));
                return sub(guess, k.v).every((e) => Math.abs(e) <= TOLERANCE);
            });
            if (!ok) break;
            to++;
        }
        keep.push(fine[to]);
        from = to;
    }

    // Si el brazo termina con una vuelta de mas (455 en vez de 95), se
    // descuenta de golpe en un fotograma "pre"/"post": la pose es la misma,
    // pero sin eso el sable giraria al fundirse con la animacion de reposo.
    const last = keep.at(-1).v;
    const extra = last.map((x, i) => (i < 3 ? 360 * Math.round((x - REST_ARM.rotation[i]) / 360) : 0));
    const cut = extra.some(Boolean) ? third.at(-2).t : Infinity;
    return keep.map((k) => ({
        t: k.t,
        before: k.t === cut ? k.v : null,
        first: k.t >= cut ? sub(k.v, extra) : k.v,
        third: lerpKeys(third, k.t),
    }));
}

/* ================= ESCRITURA ================= */

const FP = "variable.is_first_person && !variable.is_paperdoll";
const num = (x, d) => String(+x.toFixed(d) + 0);
const time = (t) => (Number.isInteger(t) ? t.toFixed(1) : String(t));
const molang = (first, third, d) => (num(first, d) === num(third, 4) ? num(first, d) : `"${FP} ? ${num(first, d)} : ${num(third, 4)}"`);

function animation(mode) {
    const keys = bake(mode);
    const channel = (axes, third, digits) => keys.map((k) => {
        const value = (first) => `[${axes.map((i, n) => molang(first[i], third(k)[n], digits)).join(", ")}]`;
        const split = k.before && value(k.before) !== value(k.first);
        return `\t\t\t\t\t\t"${time(k.t)}": ${split ? `{ "pre": ${value(k.before)}, "post": ${value(k.first)} }` : value(k.first)}`;
    }).join(",\n");
    return `{
\t\t\t"animation_length": ${LENGTH},
\t\t\t"override_previous_animation": true,
\t\t\t"bones": {
\t\t\t\t"rightArm": {
\t\t\t\t\t"rotation": {
${channel([0, 1, 2], (k) => k.third, 2)}
\t\t\t\t\t},
\t\t\t\t\t"position": {
${channel([3, 4, 5], () => [0, 0, 0], 3)}
\t\t\t\t\t}
\t\t\t\t}
\t\t\t}
\t\t}`;
}

/** Fin del objeto JSON que empieza en `start` (posicion de su llave). */
function objectEnd(text, start) {
    let depth = 0;
    let quoted = false;
    for (let i = start; i < text.length; i++) {
        if (text[i] === '"' && text[i - 1] !== "\\") quoted = !quoted;
        if (quoted) continue;
        if (text[i] === "{") depth++;
        if (text[i] === "}" && --depth === 0) return i + 1;
    }
    throw new Error("JSON sin cerrar");
}

const FILE = join(RP, "animations/humanoid.custom.animation.json");
let text = readFileSync(FILE, "utf8");
for (const mode of Object.keys(FIRST)) {
    const id = `"animation.humanoid.sable_tpp_${mode}"`;
    const at = text.indexOf(id);
    if (at < 0) throw new Error(`No existe ${id}`);
    const start = text.indexOf("{", at);
    text = text.slice(0, start) + animation(mode) + text.slice(objectEnd(text, start));
}
JSON.parse(text.replace(/^\uFEFF/, ""));
writeFileSync(FILE, text);
console.log("Tajos del sable generados: primera y tercera persona.");
