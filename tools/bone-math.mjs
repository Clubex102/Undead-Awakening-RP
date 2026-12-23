/**
 * Matematicas de huesos de Bedrock para los generadores de animaciones.
 *
 * Los calculos van en un espacio de mano derecha: el del modelo con la x
 * cambiada de signo (`flip`). Las matrices se guardan por filas.
 */
const D = Math.PI / 180;

export const add = (a, b) => a.map((x, i) => x + b[i]);
export const sub = (a, b) => a.map((x, i) => x - b[i]);
export const mul = (a, k) => a.map((x) => x * k);
export const mix = (a, b, u) => a.map((x, i) => x + (b[i] - x) * u);
export const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = (a) => Math.hypot(...a);
export const unit = (a) => mul(a, 1 / length(a));
export const flip = ([x, y, z]) => [-x, y, z];

export const apply = (m, v) => m.map((row) => dot(row, v));
export const transpose = (m) => m[0].map((_, i) => m.map((row) => row[i]));
export const compose = (a, b) => { const c = transpose(b); return a.map((row) => c.map((col) => dot(row, col))); };

/** Marco ortonormal: primera columna `a`, segunda la parte de `b` perpendicular. */
export function frame(a, b) {
    const x = unit(a);
    const y = unit(sub(b, mul(x, dot(b, x))));
    return transpose([x, y, cross(x, y)]);
}

/** Rotacion de hueso de Bedrock (grados) -> matriz. */
export function boneMatrix([rx, ry, rz]) {
    const [x, y, z] = [-rx * D, -ry * D, rz * D];
    const X = [[1, 0, 0], [0, Math.cos(x), -Math.sin(x)], [0, Math.sin(x), Math.cos(x)]];
    const Y = [[Math.cos(y), 0, Math.sin(y)], [0, 1, 0], [-Math.sin(y), 0, Math.cos(y)]];
    const Z = [[Math.cos(z), -Math.sin(z), 0], [Math.sin(z), Math.cos(z), 0], [0, 0, 1]];
    return compose(Z, compose(Y, X));
}

/** Inversa de boneMatrix: el giro equivalente mas cercano a `near`. */
export function boneAngles(m, near) {
    const y = Math.asin(Math.max(-1, Math.min(1, -m[2][0])));
    const raw = [-Math.atan2(m[2][1], m[2][2]) / D, -y / D, Math.atan2(m[1][0], m[0][0]) / D];
    const turn = (a, b) => a + 360 * Math.round((b - a) / 360);
    const options = [raw, [raw[0] + 180, 180 - raw[1], raw[2] + 180]].map((o) => o.map((a, i) => turn(a, near[i])));
    return length(sub(options[0], near)) <= length(sub(options[1], near)) ? options[0] : options[1];
}

/**
 * Quita los fotogramas que se pueden interpolar sin que se note.
 * fine: [{ t, v: numeros[] }]; tolerance: error maximo por componente.
 */
export function thin(fine, tolerance, forced = new Set()) {
    const keep = [fine[0]];
    let from = 0;
    while (from < fine.length - 1) {
        let to = from + 1;
        while (to < fine.length - 1 && !forced.has(fine[to].t)) {
            const [a, b] = [fine[from], fine[to + 1]];
            const ok = fine.slice(from + 1, to + 1).every((k) => (
                sub(mix(a.v, b.v, (k.t - a.t) / (b.t - a.t)), k.v).every((e) => Math.abs(e) <= tolerance)
            ));
            if (!ok) break;
            to++;
        }
        keep.push(fine[to]);
        from = to;
    }
    return keep;
}
