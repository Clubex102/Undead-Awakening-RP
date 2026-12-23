#!/usr/bin/env node
/**
 * Generador de la recarga del ARCABUZ: primera y tercera persona.
 *
 * Todo cuelga de una sola linea de tiempo, SOUND, medida sobre
 * sounds/items/reload3.ogg. El frasco de polvora, la bala, la baqueta, la
 * mano y el arma se mueven con esos tiempos, asi que cada gesto cae sobre su
 * ruido. Si cambias el audio, corrige SOUND y vuelve a ejecutarlo.
 *
 * Son tres animaciones de animations/arquebus.animation.json:
 *   - firstpersonreload: arma y piezas vistas por la camara (attachable).
 *   - thirdpersonreload: arma y piezas en el mundo (attachable).
 *   - arm_reload: los brazos del jugador en las dos vistas. La lanza
 *     scripts/arm_pose.js a la vez que el sonido.
 *
 * No las edites a mano: se sobrescriben.
 * Uso: node tools/generate-arquebus-reload.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { add, apply, boneAngles, boneMatrix, compose, flip, frame, length, mix, mul, sub, thin, transpose, unit } from "./bone-math.mjs";

const RP = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (path) => JSON.parse(readFileSync(join(RP, path), "utf8").replace(/^\uFEFF/, ""));

/* ================= TIEMPOS DEL SONIDO (segundos) ================= */

const SOUND = {
    uncork: 0.1,            // destapa el frasco
    pour: [0.9, 1.62],      // cae la polvora
    cork: 2.33,             // lo tapa
    ball: [3.57, 3.69],     // apoya la bala y la mete
    pull: [4.3, 4.86, 4.9, 5.42], // saca la baqueta en dos tirones
    push: [6.14, 6.65],     // la empuja por el canon
    thump: [6.83, 7.12],    // dos golpes
    // Igual que "use_duration" en items/arcabuzdefault.json (BP).
    end: 7.4,
};

/* ================= MODELO ================= */

const MODEL = Object.fromEntries(readJson("models/entity/arcabuz.geo.json")["minecraft:geometry"][0].bones.map((b) => [b.name, b]));
const GUN = "root_item";
const ROD = "root_item1";
const FLASK = "root_item2";
const BALL = "root_item3";
const POWDER = "root_item4";

const MUZZLE = [1.195, 6.96, -13.3];     // boca del canon
const ROD_DROP = 1.91;                   // de la funda de la baqueta al canon
const ROD_OUT = 11.6;                    // recorrido para sacarla entera
const ROD_TIP = [1.195, 5.05, -13.9];    // punta de la baqueta guardada
const FLASK_SPOUT = [0, 0.766, 0.643];   // hacia donde apunta el pitorro

/* ================= JUGADOR ================= */

const RIGHT_ARM = [-5, 22, 0];
const LEFT_ARM = [5, 22, 0];
const RIGHT_ITEM = [-6, 15, 1];
const BIND_ORIGIN = [0, 24, 0];
const LEFT_HAND = [6, 12.6, 0];
const CAMERA_Y = 27.41;
// Pose vanilla de rightArm en primera persona.
const FP_ARM = { rotation: [95, -45, 115], position: [13.5, -10, 12], item: [0, 0, -1] };
// Poses de sujetar el arma en tercera persona (animation.udaw.arquebus.arm_hold).
const TP_HOLD_RIGHT = { rotation: [-75, 0, 0], position: [0, 0, -1] };
const TP_HOLD_LEFT = { rotation: [-90, 45, 0], position: [-1, 0, -1.5] };

const ANIMS = readJson("animations/arquebus.animation.json").animations;
const NAME = "animation.udaw.arquebus.";
const staticPose = (name) => ANIMS[NAME + name].bones[GUN];

/* ================= CURVAS ================= */

const smooth = (u) => u * u * (3 - 2 * u);
const clamp01 = (u) => Math.max(0, Math.min(1, u));

/** Interpola fotogramas { t, v } con arranque y frenada suaves (o `ease`). */
function track(keys, t) {
    if (t <= keys[0].t) return keys[0].v;
    const i = keys.findIndex((k) => k.t >= t);
    if (i < 0) return keys.at(-1).v;
    const [a, b] = [keys[i - 1], keys[i]];
    const u = clamp01((t - a.t) / (b.t - a.t));
    return mix(a.v, b.v, (b.ease ?? smooth)(u));
}
const hit = (u) => u * u;        // acelera hasta el golpe
const kick = (u) => 1 - (1 - u) ** 2;

/** Sacudida del arma: 1 en el instante del golpe y se apaga. */
const pulse = (t, at, width) => (t < at ? 0 : Math.exp(-(t - at) / width) * (1 - smooth(clamp01((t - at - width * 3) / width))));
const jolt = (t) => pulse(t, SOUND.thump[0], 0.06) + pulse(t, SOUND.thump[1], 0.06) + 0.45 * pulse(t, SOUND.ball[1], 0.05) + 0.3 * pulse(t, SOUND.ball[0], 0.05);

/* ================= BAQUETA (en el espacio del arma) ================= */

function rodOffset(t) {
    const { pull, push, thump, end } = SOUND;
    const [inside, back] = [-1.6, -5];
    const y = ROD_DROP;
    return track([
        { t: pull[0], v: [0, 0, 0] },
        { t: pull[1], v: [0, 0, -ROD_OUT * 0.5] },
        { t: pull[2], v: [0, 0, -ROD_OUT * 0.5] },
        { t: pull[3], v: [0, 0, -ROD_OUT] },
        { t: 5.62, v: [0, 0.2, -ROD_OUT - 1.2] },
        { t: 5.95, v: [0, y, -ROD_OUT - 1.2] },
        { t: push[0], v: [0, y, -ROD_OUT] },
        { t: push[1], v: [0, y, inside - 0.8] },
        { t: push[1] + 0.09, v: [0, y, back] },
        { t: thump[0], v: [0, y, inside], ease: hit },
        { t: thump[0] + 0.15, v: [0, y, back] },
        { t: thump[1], v: [0, y, inside], ease: hit },
        { t: thump[1] + 0.07, v: [0, y, inside] },
        { t: end, v: [0, 0, 0] },
    ], t);
}

/** Donde agarra la mano la baqueta, a lo largo de ella (0 = punta). */
const rodGrip = (t) => track([
    { t: SOUND.pull[0], v: [1] },
    { t: SOUND.pull[1], v: [1] },
    { t: SOUND.pull[2], v: [6.4] },
    { t: SOUND.push[0], v: [6.4] },
    { t: SOUND.push[0] + 0.25, v: [3.6] },
    { t: SOUND.push[1], v: [1] },
    { t: SOUND.end, v: [1] },
], t)[0];

/* ================= VISTAS ================= */
// Todo en espacio de calculo (x cambiada de signo).

/** Pose del arma en el mundo a partir de su animacion y del brazo derecho. */
function gunWorld(arm, item, pose) {
    const R = boneMatrix(arm.rotation);
    const at = add(flip(add(RIGHT_ARM, arm.position)), apply(R, flip(add(add(sub(RIGHT_ITEM, RIGHT_ARM), item), add(sub(MODEL[GUN].pivot, BIND_ORIGIN), pose.position)))));
    return { R: compose(R, boneMatrix(pose.rotation)), at };
}

/** Marco del arma: hacia la boca (-z del modelo) y hacia arriba (+y). */
const GUN_AXES = frame(flip([0, 0, -1]), [0, 1, 0]);
function aimGun(muzzle, out, top) {
    const R = compose(frame(out, top), transpose(GUN_AXES));
    return { R, at: sub(muzzle, apply(R, flip(sub(MUZZLE, MODEL[GUN].pivot)))) };
}
const gunPoint = (gun, p) => add(gun.at, apply(gun.R, flip(sub(p, MODEL[GUN].pivot))));

function blendGun(a, b, u) {
    const axes = (g) => transpose(compose(g.R, GUN_AXES));
    const [x, y] = [axes(a), axes(b)];
    const at = mix(gunPoint(a, [1.2, 5, 2]), gunPoint(b, [1.2, 5, 2]), u);
    const R = compose(frame(mix(x[0], y[0], u), mix(x[1], y[1], u)), transpose(GUN_AXES));
    return { R, at: sub(at, apply(R, flip(sub([1.2, 5, 2], MODEL[GUN].pivot)))) };
}

const cam = ([right, up, ahead]) => [-right, up + CAMERA_Y, ahead];
const camDir = ([right, up, ahead]) => [-right, up, ahead];

const VIEWS = {
    // Coordenadas de camara: [derecha, arriba, delante].
    first: (() => {
        // La pose de carga de siempre, un poco mas lejos para ver la mano.
        const load = gunWorld(FP_ARM, FP_ARM.item, { rotation: [-10.7753, -5.8897, -125.8146], position: [-8, 25, -4] });
        load.at = add(load.at, camDir([3.2, -3, 4]));
        const mouth = gunPoint(load, MUZZLE);
        const near = (v) => add(mouth, camDir(v));
        return {
            start: gunWorld(FP_ARM, FP_ARM.item, staticPose("firstpersonempty")),
            load,
            finish: gunWorld(FP_ARM, FP_ARM.item, staticPose("firstperson")),
            down: camDir([0, -1, 0]),
            side: camDir([0, 0, -1]),
            shoulder: cam([-17, -19, 5]),
            armScale: [0.55, 1.5, 0.55],
            flaskScale: 1.25,
            flask: { away: cam([-14, -20, 15]), show: near([-5, -2.5, -1]), over: near([-1.9, 3.4, -0.3]) },
            ball: { away: cam([-10, -20, 15]) },
            rest: cam([-16, -26, 12]),
            upright: camDir([0.35, 0.9, 0.2]),
            pouring: camDir([0.62, -0.78, 0]),
        };
    })(),
    // Coordenadas del modelo del jugador: [izquierda, arriba, atras].
    third: (() => {
        const load = aimGun(flip([2, 25.4, -7.6]), flip([6.6, 26.5, -0.6]), flip([-0.15, 0, 1]));
        const mouth = gunPoint(load, MUZZLE);
        const near = (v) => add(mouth, flip(v));
        const hold = gunWorld(TP_HOLD_RIGHT, [0, 0, 0], staticPose("thirdperson"));
        const belt = flip([5.6, 11, -3.6]);
        return {
            start: hold,
            load,
            finish: hold,
            down: flip([0, -1, 0]),
            side: flip([0, 0, 1]),
            shoulder: flip(LEFT_ARM),
            armScale: [1, 1, 1],
            flaskScale: 1.4,
            flask: { away: belt, show: flip([6, 17, -8]), over: near([2.3, 3.3, -0.3]) },
            ball: { away: belt },
            rest: belt,
            upright: flip([-0.3, 0.95, -0.1]),
            pouring: flip([-0.65, -0.76, 0]),
        };
    })(),
};

/** Tiempos en los que el arma va a la posicion de carga y vuelve. */
const RAISE = [0, 0.42];
const LOWER = [SOUND.thump[1] + 0.07, SOUND.end];

function gunAt(view, t) {
    let gun = view.load;
    if (t < RAISE[1]) gun = blendGun(view.start, view.load, smooth(clamp01(t / RAISE[1])));
    if (t > LOWER[0]) gun = blendGun(view.load, view.finish, smooth(clamp01((t - LOWER[0]) / (LOWER[1] - LOWER[0]))));
    // Los golpes empujan el arma hacia la culata.
    const push = apply(gun.R, flip([0, 0, 1]));
    return { R: gun.R, at: add(gun.at, mul(push, 0.75 * jolt(t))) };
}

/** Frasco: posicion (pivote del hueso) y marco (pitorro, lateral). */
function flaskAt(view, t) {
    const { uncork, pour, cork } = SOUND;
    const { away, show, over } = view.flask;
    const at = track([
        { t: 0, v: mix(away, show, 0.55) },
        { t: uncork, v: show, ease: kick },
        { t: uncork + 0.06, v: add(show, mul(view.down, 0.9)), ease: kick },
        { t: uncork + 0.2, v: show },
        { t: 0.45, v: show },
        { t: pour[0] - 0.06, v: over },
        { t: pour[1], v: over },
        { t: 2.1, v: show },
        { t: cork - 0.06, v: show },
        { t: cork, v: add(show, mul(view.down, 0.9)), ease: hit },
        { t: cork + 0.14, v: show },
        { t: 2.75, v: away },
    ], t);
    const tilt = track([{ t: 0.4, v: [0] }, { t: pour[0], v: [1] }, { t: pour[1], v: [1] }, { t: 2, v: [0] }], t)[0];
    // Al verter, el frasco tiembla para que caiga la polvora.
    const shaking = clamp01((t - pour[0]) / 0.1) * clamp01((pour[1] - t) / 0.1);
    const shake = shaking * 0.32 * Math.sin((t - pour[0]) * 2 * Math.PI * 7);
    // El giro pasa por el lado de la boca para no dar la vuelta por dentro.
    const mid = unit(add(add(view.upright, view.pouring), mul(sub(view.pouring, mul(view.down, 0.7)), 1.2)));
    const spout = tilt < 0.5 ? mix(view.upright, mid, tilt * 2) : mix(mid, view.pouring, tilt * 2 - 1);
    return { at: add(at, mul(view.down, shake)), axes: frame(spout, view.side) };
}
const flaskSpout = (view, t) => { const f = flaskAt(view, t); return add(f.at, mul(transpose(f.axes)[0], 2.4 * view.flaskScale)); };

/** Bala: sigue a la mano hasta la boca y luego baja por el canon. */
function ballAt(view, t) {
    const [touch, drop] = SOUND.ball;
    const mouth = (z) => gunPoint(gunAt(view, t), add(MUZZLE, [0, 0, z]));
    if (t >= drop) return mouth(5);
    return track([
        { t: 2.85, v: view.ball.away },
        { t: touch - 0.2, v: mouth(-2.6) },
        { t: touch, v: mouth(-0.3), ease: hit },
        { t: touch + 0.05, v: mouth(-0.3) },
        { t: drop, v: mouth(1.2), ease: hit },
    ], t);
}

const rodPoint = (view, t) => gunPoint(gunAt(view, t), add(add(ROD_TIP, rodOffset(t)), [0, 0, rodGrip(t)]));

/** Punto que toca la palma de la mano izquierda. */
function handAt(view, t) {
    // La mano coge las piezas por el lado del hombro, para no taparlas.
    const hold = (p, gap) => add(p, mul(unit(sub(view.shoulder, p)), gap));
    const flask = (time) => hold(flaskAt(view, time).at, 1.1 * view.flaskScale);
    const ball = (time) => hold(ballAt(view, Math.min(time, SOUND.ball[0])), 0.4);
    const parts = [
        { until: 2.75, at: flask },
        { until: 2.85, at: () => view.ball.away },
        { until: SOUND.ball[1], at: ball },
        { until: SOUND.pull[0], from: SOUND.ball[1], at: () => rodPoint(view, t) },
        { until: SOUND.thump[1] + 0.05, at: () => rodPoint(view, t) },
        { until: SOUND.end, from: SOUND.thump[1] + 0.05, at: () => view.rest },
    ];
    const i = Math.max(0, parts.findIndex((p) => t <= p.until));
    const part = parts[i];
    if (part.from === undefined) return part.at(t);
    return mix(parts[i - 1].at(part.from), part.at(t), smooth(clamp01((t - part.from) / (part.until - part.from))));
}

/* ================= DE MUNDO A HUESOS ================= */

const rootFor = (gun, arm, item, near) => {
    const R = boneMatrix(arm.rotation);
    const local = apply(transpose(R), sub(gun.at, flip(add(RIGHT_ARM, arm.position))));
    return {
        rotation: boneAngles(compose(transpose(R), gun.R), near),
        position: sub(flip(local), add(add(sub(RIGHT_ITEM, RIGHT_ARM), item), sub(MODEL[GUN].pivot, BIND_ORIGIN))),
    };
};
const childFor = (gun, bone, at, R, near) => ({
    rotation: R ? boneAngles(compose(transpose(gun.R), R), near) : [0, 0, 0],
    position: sub(flip(apply(transpose(gun.R), sub(at, gun.at))), sub(MODEL[bone].pivot, MODEL[GUN].pivot)),
});

/** Brazo izquierdo con la palma en `hand` y el hombro hacia `shoulder`. */
const ARM_AXES = frame([0, 1, 0], flip([0, 0, 1]));
function leftArm(hand, shoulder, back, scale, near) {
    const R = compose(frame(sub(shoulder, hand), back), transpose(ARM_AXES));
    const at = sub(hand, apply(R, flip(sub(LEFT_HAND, LEFT_ARM)).map((x, i) => x * scale[i])));
    return { rotation: boneAngles(R, near), position: sub(flip(at), LEFT_ARM) };
}

/** Brazo derecho en tercera persona: sujeta el arma por la madera. */
const TP_GRIP = [1.2, 4.6, 0.5];
const RIGHT_AXES = frame([0, 1, 0], flip([0, 0, 1]));
const TP_LOAD_RIGHT = (() => {
    const hand = gunPoint(VIEWS.third.load, TP_GRIP);
    const R = compose(frame(sub(flip(RIGHT_ARM), hand), flip([0, 0.5, 1])), transpose(RIGHT_AXES));
    const at = sub(hand, apply(R, flip(sub([-6, 12.6, 0], RIGHT_ARM))));
    return { rotation: boneAngles(R, TP_HOLD_RIGHT.rotation), position: sub(flip(at), RIGHT_ARM) };
})();
function rightArm(t) {
    const u = t < RAISE[1] ? smooth(clamp01(t / RAISE[1])) : t > LOWER[0] ? 1 - smooth(clamp01((t - LOWER[0]) / (LOWER[1] - LOWER[0]))) : 1;
    return { rotation: mix(TP_HOLD_RIGHT.rotation, TP_LOAD_RIGHT.rotation, u), position: mix(TP_HOLD_RIGHT.position, TP_LOAD_RIGHT.position, u) };
}

/* ================= MUESTREO ================= */

const RATE = 120;
const TIMES = [...new Set([
    ...Array.from({ length: Math.floor(SOUND.end * RATE) + 1 }, (_, i) => +(i / RATE).toFixed(4)),
    ...Object.values(SOUND).flat(), 2.75, 2.85,
])].sort((a, b) => a - b);

function sample(fn, start) {
    let near = start;
    return TIMES.map((t) => {
        const v = fn(t, near);
        near = v.rotation;
        return { t, ...v };
    });
}

/** Canal { tiempo: valor } ya simplificado. */
function channel(samples, key, tolerance) {
    return thin(samples.map((s) => ({ t: s.t, v: s[key] })), tolerance);
}

/** Aparece o desaparece de golpe (la escala no se interpola). */
const visible = (from, to) => [
    ...(from > 0 ? [{ t: 0, v: [0, 0, 0] }, { t: from, pre: [0, 0, 0], v: [1, 1, 1] }] : [{ t: 0, v: [1, 1, 1] }]),
    { t: to, pre: [1, 1, 1], v: [0, 0, 0] },
];

function gunAnimation(view, armAt, item, startPose) {
    const root = sample((t, near) => rootFor(gunAt(view, t), armAt(t), item, near), startPose.rotation);
    const rod = TIMES.map((t) => ({ t, position: rodOffset(t) }));
    const flaskAxes = frame(flip(FLASK_SPOUT), flip([1, 0, 0]));
    const flask = sample((t, near) => {
        const f = flaskAt(view, t);
        return childFor(gunAt(view, t), FLASK, f.at, compose(f.axes, transpose(flaskAxes)), near);
    }, [0, 0, 0]).filter((s) => s.t <= 2.75);
    const ball = TIMES.map((t) => ({ t, ...childFor(gunAt(view, t), BALL, ballAt(view, t)) })).filter((s) => s.t >= 2.85 && s.t <= SOUND.ball[1] + 0.02);
    // Chorro de polvora: del pitorro a la boca del canon.
    const powder = sample((t, near) => {
        const from = flaskSpout(view, t);
        const to = gunPoint(gunAt(view, t), add(MUZZLE, [0, 0, 0.4]));
        const R = compose(frame(sub(from, to), view.side), transpose(frame([0, 1, 0], flip([0, 0, -1]))));
        return { ...childFor(gunAt(view, t), POWDER, mix(from, to, 0.5), R, near), scale: [1, length(sub(from, to)) / 2, 1] };
    }, [0, 0, 0]).filter((s) => s.t >= SOUND.pour[0] - 0.01 && s.t <= SOUND.pour[1] + 0.01);
    const stretch = powder[Math.floor(powder.length / 2)].scale;

    return {
        [GUN]: { rotation: channel(root, "rotation", 0.25), position: channel(root, "position", 0.04) },
        [ROD]: { position: channel(rod, "position", 0.04) },
        [FLASK]: { rotation: channel(flask, "rotation", 0.8), position: channel(flask, "position", 0.05), scale: visible(0, 2.74).map((k) => ({ ...k, v: mul(k.v, view.flaskScale), pre: k.pre && mul(k.pre, view.flaskScale) })) },
        [BALL]: { position: channel(ball, "position", 0.04), scale: visible(2.86, SOUND.ball[1]) },
        [POWDER]: {
            rotation: channel(powder, "rotation", 1), position: channel(powder, "position", 0.05),
            scale: visible(SOUND.pour[0], SOUND.pour[1]).map((k) => ({ ...k, v: k.v.map((x, i) => x * stretch[i]), pre: k.pre?.map((x, i) => x * stretch[i]) })),
        },
    };
}

/* ================= ESCRITURA ================= */

const FP = "variable.is_first_person && !variable.is_paperdoll";
const num = (x, d = 3) => String(+x.toFixed(d) + 0);
const time = (t) => (Number.isInteger(t) ? t.toFixed(1) : String(t));
const vec = (v) => `[${v.map((x) => num(x)).join(", ")}]`;
const keyframes = (keys, tabs) => keys.length === 1 ? vec(keys[0].v)
    : `{\n${keys.map((k) => `${tabs}\t"${time(k.t)}": ${k.pre ? `{ "pre": ${vec(k.pre)}, "post": ${vec(k.v)} }` : vec(k.v)}`).join(",\n")}\n${tabs}}`;

function boneBlock(bones) {
    return Object.entries(bones).map(([name, channels]) => `\t\t\t\t"${name}": {\n${
        Object.entries(channels).map(([c, v]) => `\t\t\t\t\t"${c}": ${typeof v === "string" ? v : keyframes(v, "\t\t\t\t\t")}`).join(",\n")
    }\n\t\t\t\t}`).join(",\n");
}
const animation = (bones, extra = "") => `{
\t\t\t"loop": "hold_on_last_frame",
\t\t\t"animation_length": ${SOUND.end},${extra}
\t\t\t"bones": {
${boneBlock(bones)}
\t\t\t}
\t\t}`;

/** Une primera y tercera persona en un canal de Molang. */
function dual(first, third, tolerance) {
    const fine = first.map((s, i) => ({ t: s.t, v: [...s.v, ...third[i].v] }));
    const keys = thin(fine, tolerance);
    const n = first[0].v.length;
    const value = (v) => `[${v.slice(0, n).map((a, i) => (num(a, 2) === num(v[n + i], 2) ? num(a, 2) : `"${FP} ? ${num(a, 2)} : ${num(v[n + i], 2)}"`)).join(", ")}]`;
    const same = keys.every((k) => value(k.v) === value(keys[0].v));
    return same ? value(keys[0].v) : `{\n${keys.map((k) => `\t\t\t\t\t\t"${time(k.t)}": ${value(k.v)}`).join(",\n")}\n\t\t\t\t\t}`;
}

const { first, third } = VIEWS;
const fpGun = gunAnimation(first, () => FP_ARM, FP_ARM.item, staticPose("firstpersonempty"));
const tpGun = gunAnimation(third, rightArm, [0, 0, 0], staticPose("thirdperson"));

const pick = (samples, key) => samples.map((s) => ({ t: s.t, v: s[key] }));
const fpLeft = sample((t, near) => leftArm(handAt(first, t), first.shoulder, camDir([0.2, 0.3, 1]), first.armScale, near), [0, 0, 0]);
const tpLeft = sample((t, near) => {
    const arm = leftArm(handAt(third, t), third.shoulder, flip([0, 0.5, 1]), third.armScale, near);
    // Sale de la pose de sujetar el arma y vuelve a ella.
    const u = Math.min(smooth(clamp01(t / 0.12)), 1 - smooth(clamp01((t - LOWER[0] - 0.08) / (SOUND.end - LOWER[0] - 0.08))));
    return { rotation: mix(TP_HOLD_LEFT.rotation, arm.rotation, u), position: mix(TP_HOLD_LEFT.position, arm.position, u) };
}, TP_HOLD_LEFT.rotation);
const tpRight = TIMES.map((t) => ({ t, ...rightArm(t) }));
const fpRight = TIMES.map((t) => ({ t, ...FP_ARM }));

const arms = {
    rightArm: { rotation: dual(pick(fpRight, "rotation"), pick(tpRight, "rotation"), 0.5), position: dual(pick(fpRight, "position"), pick(tpRight, "position"), 0.06) },
    leftArm: {
        rotation: dual(pick(fpLeft, "rotation"), pick(tpLeft, "rotation"), 1.2),
        position: dual(pick(fpLeft, "position"), pick(tpLeft, "position"), 0.12),
        scale: `[${first.armScale.map((x) => `"${FP} ? ${x} : 1"`).join(", ")}]`,
    },
};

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

const FILE = join(RP, "animations/arquebus.animation.json");
let text = readFileSync(FILE, "utf8");
function write(name, body) {
    const id = `"${NAME}${name}"`;
    const at = text.indexOf(id);
    if (at >= 0) {
        const start = text.indexOf("{", at);
        text = text.slice(0, start) + body + text.slice(objectEnd(text, start));
        return;
    }
    // Nueva: detras de firstpersonreload.
    const after = objectEnd(text, text.indexOf("{", text.indexOf(`"${NAME}firstpersonreload"`)));
    text = `${text.slice(0, after)},\n\t\t${id}: ${body}${text.slice(after)}`;
}
write("firstpersonreload", animation(fpGun));
write("thirdpersonreload", animation(tpGun));
write("arm_reload", animation(arms, '\n\t\t\t"override_previous_animation": true,'));
JSON.parse(text.replace(/^\uFEFF/, ""));
writeFileSync(FILE, text);

const reach = Math.max(...tpLeft.map((s) => length(s.position)));
console.log(`Recarga del arcabuz generada (${SOUND.end} s). Estiron maximo del brazo izquierdo en tercera persona: ${reach.toFixed(1)} px.`);
