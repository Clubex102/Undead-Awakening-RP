/**
 * Piezas comunes de los generadores de recargas: curvas, camara, brazo
 * izquierdo y escritura de animaciones en primera y tercera persona.
 */
import { add, apply, boneAngles, compose, flip, frame, mix, sub, thin, transpose } from "./bone-math.mjs";

/* ================= JUGADOR ================= */

export const RIGHT_ARM = [-5, 22, 0];
export const LEFT_ARM = [5, 22, 0];
export const RIGHT_ITEM = [-6, 15, 1];
export const BIND_ORIGIN = [0, 24, 0];
export const LEFT_HAND = [6, 12.6, 0];
export const CAMERA_Y = 27.41;
// Pose vanilla de rightArm en primera persona.
export const FP_ARM = { rotation: [95, -45, 115], position: [13.5, -10, 12], item: [0, 0, -1] };

export const cam = ([right, up, ahead]) => [-right, up + CAMERA_Y, ahead];
export const camDir = ([right, up, ahead]) => [-right, up, ahead];

/** Brazo izquierdo con la palma en `hand` y el hombro hacia `shoulder`. */
export const ARM_AXES = frame([0, 1, 0], flip([0, 0, 1]));
export function leftArm(hand, shoulder, back, scale, near) {
    const R = compose(frame(sub(shoulder, hand), back), transpose(ARM_AXES));
    const at = sub(hand, apply(R, flip(sub(LEFT_HAND, LEFT_ARM)).map((x, i) => x * scale[i])));
    return { rotation: boneAngles(R, near), position: sub(flip(at), LEFT_ARM) };
}

/* ================= CURVAS ================= */

export const smooth = (u) => u * u * (3 - 2 * u);
export const clamp01 = (u) => Math.max(0, Math.min(1, u));

/** Interpola fotogramas { t, v } con arranque y frenada suaves (o `ease`). */
export function track(keys, t) {
    if (t <= keys[0].t) return keys[0].v;
    const i = keys.findIndex((k) => k.t >= t);
    if (i < 0) return keys.at(-1).v;
    const [a, b] = [keys[i - 1], keys[i]];
    const u = clamp01((t - a.t) / (b.t - a.t));
    return mix(a.v, b.v, (b.ease ?? smooth)(u));
}
export const hit = (u) => u * u;        // acelera hasta el golpe
export const kick = (u) => 1 - (1 - u) ** 2;

/** 1 en el instante `at` y se apaga en unas `width` segundos. */
export const pulse = (t, at, width) => (t < at ? 0 : Math.exp(-(t - at) / width) * (1 - smooth(clamp01((t - at - width * 3) / width))));

/** Aparece o desaparece de golpe (la escala no se interpola). */
export const visible = (from, to) => [
    ...(from > 0 ? [{ t: 0, v: [0, 0, 0] }, { t: from, pre: [0, 0, 0], v: [1, 1, 1] }] : [{ t: 0, v: [1, 1, 1] }]),
    { t: to, pre: [1, 1, 1], v: [0, 0, 0] },
];

/**
 * Hueso que esconde el item de la mano secundaria (escudo, antorcha...). La
 * mano izquierda esta ocupada, y en primera persona el item heredaria la
 * escala del brazo y se veria estirado.
 */
export const HIDE_OFFHAND = { leftItem: { scale: [{ t: 0, v: [0, 0, 0] }] } };

/* ================= ESCRITURA ================= */

export const FP = "variable.is_first_person && !variable.is_paperdoll";
export const num = (x, d = 3) => String(+x.toFixed(d) + 0);
export const time = (t) => (Number.isInteger(t) ? t.toFixed(1) : String(t));
export const vec = (v) => `[${v.map((x) => num(x)).join(", ")}]`;
export const keyframes = (keys, tabs) => keys.length === 1 ? vec(keys[0].v)
    : `{\n${keys.map((k) => `${tabs}\t"${time(k.t)}": ${k.pre ? `{ "pre": ${vec(k.pre)}, "post": ${vec(k.v)} }` : vec(k.v)}`).join(",\n")}\n${tabs}}`;

export function boneBlock(bones) {
    return Object.entries(bones).map(([name, channels]) => `\t\t\t\t"${name}": {\n${
        Object.entries(channels).map(([c, v]) => `\t\t\t\t\t"${c}": ${typeof v === "string" ? v : keyframes(v, "\t\t\t\t\t")}`).join(",\n")
    }\n\t\t\t\t}`).join(",\n");
}
export const animation = (bones, end, extra = "") => `{
\t\t\t"loop": "hold_on_last_frame",
\t\t\t"animation_length": ${end},${extra}
\t\t\t"bones": {
${boneBlock(bones)}
\t\t\t}
\t\t}`;

/** Une primera y tercera persona en un canal de Molang. */
export function dual(first, third, tolerance) {
    const fine = first.map((s, i) => ({ t: s.t, v: [...s.v, ...third[i].v] }));
    const keys = thin(fine, tolerance);
    const n = first[0].v.length;
    const value = (v) => `[${v.slice(0, n).map((a, i) => (num(a, 2) === num(v[n + i], 2) ? num(a, 2) : `"${FP} ? ${num(a, 2)} : ${num(v[n + i], 2)}"`)).join(", ")}]`;
    const same = keys.every((k) => value(k.v) === value(keys[0].v));
    return same ? value(keys[0].v) : `{\n${keys.map((k) => `\t\t\t\t\t\t"${time(k.t)}": ${value(k.v)}`).join(",\n")}\n\t\t\t\t\t}`;
}

/** Fin del objeto JSON que empieza en `start` (posicion de su llave). */
export function objectEnd(text, start) {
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

