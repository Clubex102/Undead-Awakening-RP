/**
 * El ravager zombi: modelo, animaciones, controlador y entidades de cliente.
 *
 *   node tools/generate-zombie-ravager.mjs
 *
 * Los bloques y la textura salen de tools/zombie_ravager.bbmodel. Aqui solo se le cambia el
 * esqueleto: el lomo se dobla por el medio (hips y chest) y cada pata tiene rodilla (shin).
 *
 * En las posturas no se dan los angulos de las patas, sino donde pisa cada pezuna: las patas
 * se doblan solas para llegar. Asi, por mucho que se mueva el cuerpo, no patina.
 *
 *   b                 cuanto se mueve el cuerpo [x, y, z], en pixeles (z negativa: hacia delante)
 *   hips chest neck head   giros en grados (x positiva: baja la parte de delante)
 *   mouth             cuanto abre la boca
 *   FR FL HR HL       donde pisa cada pata, respecto a su sitio (Front/Hind, Right/Left)
 *   root              giro y posicion de todo, patas incluidas
 *
 * El orden de MOVES es el de udaw:move y el mismo que en scripts/entities/zombie_ravager.js.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { add, apply, boneAngles, boneMatrix, compose, cross, dot, flip, length, mul, sub, thin, transpose, unit } from "./bone-math.mjs";

const ROOT = new URL("..", import.meta.url);
const write = (path, data) => writeFileSync(new URL(path, ROOT), (path.startsWith("animations/") ? `{"format_version": "1.8.0", "animations": {\n${Object.entries(data.animations).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n")}\n}}` : JSON.stringify(data, null, 1)) + "\n");
const round = (v) => Math.round(v * 100) / 100 + 0;

// ───────── Modelo ─────────
const source = JSON.parse(readFileSync(new URL("tools/zombie_ravager.bbmodel", ROOT), "utf8"));
writeFileSync(new URL("textures/entity/zombie_ravager.png", ROOT), Buffer.from(source.textures[0].source.split(",")[1], "base64"));
const elements = new Map(source.elements.map((e) => [e.uuid, e]));
const groups = new Map(source.groups.map((g) => [g.uuid, g]));
const part = {};
const collect = (nodes, name) => nodes.forEach((n) => {
  if (n.children) collect(n.children, groups.get(n.uuid).name);
  else if (name && elements.get(n)?.type === "cube") (part[name] ??= []).push(elements.get(n));
});
collect(source.outliner);
/** De Blockbench a Bedrock: el eje x va al reves. */
const cube = ({ from: a, to: b, uv_offset: uv = [0, 0] }) => ({ origin: [-b[0], a[1], a[2]], size: sub(b, a), uv });

/** El trozo de una pata entre dos alturas, con su parte de la textura y tapado por los cortes. */
function slice(leg, y0, y1, inflate) {
  const { origin: [x, y, z], size: [w, h, d], uv: [u, v] } = leg, top = v + d + (y + h - y1), tall = y1 - y0;
  const side = (at, wide) => ({ uv: [at, top], uv_size: [wide, tall] });
  return {
    origin: [x, y0, z], size: [w, tall, d], ...(inflate ? { inflate } : {}),
    uv: {
      east: side(u, d), north: side(u + d, w), west: side(u + d + w, d), south: side(u + 2 * d + w, w),
      up: { uv: [u + d, v], uv_size: [w, d] }, down: { uv: [u + d + w, v + d], uv_size: [w, -d] }
    }
  };
}
// hip: donde nace la pata; knee: a que altura se dobla; bend: hacia donde va la rodilla (1, delante)
const LEGS = {
  HR: { bone: "leg0", parent: "hips", hip: [-8, 30, 21], knee: 15, bend: -1 },
  HL: { bone: "leg1", parent: "hips", hip: [8, 30, 21], knee: 15, bend: -1 },
  FR: { bone: "leg2", parent: "chest", hip: [-8, 27, -4], knee: 14, bend: 1 },
  FL: { bone: "leg3", parent: "chest", hip: [8, 27, -4], knee: 14, bend: 1 }
};
const [barrel, rump] = part.body.map(cube).map((c) => ({ ...c, pivot: [0, 19, 2], rotation: [90, 0, 0] }));
const horns = part.horns.map(cube).map((c) => ({ ...c, pivot: [0, 27, -19], rotation: [60, 0, 0] }));
const bones = [
  { name: "root", pivot: [0, 0, 0] },
  { name: "hips", parent: "root", pivot: [0, 26, 20], cubes: [rump] },
  { name: "chest", parent: "hips", pivot: [0, 25, 11], cubes: [barrel] },
  { name: "neck", parent: "chest", pivot: [0, 26, 2], cubes: part.neck.map(cube) },
  { name: "head", parent: "neck", pivot: [0, 26, -9], cubes: [...part.head.map(cube), ...horns], locators: { stun: [0, 38, -15] } },
  { name: "mouth", parent: "head", pivot: [0, 15, -10], cubes: part.mouth.map(cube) },
  ...Object.values(LEGS).flatMap(({ bone, parent, hip, knee }) => {
    const leg = cube(part[bone][0]);
    return [
      { name: bone, parent, pivot: hip, cubes: [slice(leg, knee, leg.size[1])] },
      { name: bone.replace("leg", "shin"), parent: bone, pivot: [hip[0], knee, hip[2]], cubes: [slice(leg, 0, knee), slice(leg, knee - 4, knee + 4, -0.4)] }
    ];
  })
];
write("models/entity/zombie_ravager.geo.json", {
  format_version: "1.12.0", "minecraft:geometry": [{
    description: { identifier: "geometry.zombie_ravager", texture_width: 128, texture_height: 128, visible_bounds_width: 7, visible_bounds_height: 5, visible_bounds_offset: [0, 1.5, 0] }, bones
  }]
});

// ───────── Cuerpo y patas ─────────
const rig = Object.fromEntries(bones.map((b) => [b.name, b]));
const REST = {
  b: [0, 0, 0], hips: [0, 0, 0], chest: [0, 0, 0], neck: [6, 0, 0], head: [2, 0, 0], mouth: 4,
  FR: [0, 0, 0], FL: [0, 0, 0], HR: [0, 0, 0], HL: [0, 0, 0], turn: [0, 0, 0], move: [0, 0, 0]
};
const NUMBERS = Object.keys(REST);
const I = boneMatrix([0, 0, 0]);

/** Angulos de todos los huesos para una postura. `near`: los del fotograma anterior. */
function solve(pose, near = {}) {
  const out = { hips: pose.hips, chest: pose.chest, neck: pose.neck, head: pose.head, mouth: [pose.mouth, 0, 0] };
  // Donde quedan la cadera y el pecho (sin contar root, que mueve tambien el suelo)
  const at = { hips: { m: boneMatrix(pose.hips), p: flip(add(rig.hips.pivot, pose.b)) } };
  at.chest = { m: compose(at.hips.m, boneMatrix(pose.chest)), p: add(at.hips.p, apply(at.hips.m, flip(sub(rig.chest.pivot, rig.hips.pivot)))) };
  for (const [foot, { bone, parent, hip, knee, bend }] of Object.entries(LEGS)) {
    const { m, p } = at[parent], joint = add(p, apply(m, flip(sub(hip, rig[parent].pivot))));
    const goal = flip(add([hip[0], 0, hip[2]], pose[foot])), reach = sub(goal, joint);
    const a = hip[1] - knee, c = knee, far = Math.max(Math.abs(a - c) + 0.6, Math.min(a + c - 0.001, length(reach)));
    const y = mul(unit(reach), -1), x = unit(sub([1, 0, 0], mul(y, y[0]))), z = cross(x, y);
    const angle = (k) => Math.acos(Math.max(-1, Math.min(1, k))) * 180 / Math.PI;
    const thigh = angle((a * a + far * far - c * c) / (2 * a * far)), fold = 180 - angle((a * a + c * c - far * far) / (2 * a * c));
    const world = compose(transpose([x, y, z]), boneMatrix([-bend * thigh, 0, 0]));
    out[bone] = boneAngles(compose(transpose(m), world), near[bone] ?? [0, 0, 0]);
    out[bone.replace("leg", "shin")] = [bend * fold, 0, 0];
  }
  return out;
}

const EASE = { smooth: (u) => u * u * (3 - 2 * u), in: (u) => u ** 3, out: (u) => 1 - (1 - u) ** 3, line: (u) => u, back: (u) => 1 + 2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2 };
const blend = (a, b, u) => Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * u) : a + (b - a) * u;
const full = (pose) => ({ ...REST, ...pose });
function between(keys, t) {
  let i = keys.findIndex((k) => k[0] > t);
  if (i < 0) i = keys.length;
  const a = keys[Math.max(0, i - 1)], b = keys[Math.min(i, keys.length - 1)];
  const u = a === b ? 0 : EASE[b[2] ?? "smooth"]((t - a[0]) / (b[0] - a[0])), p = full(a[1]), q = full(b[1]);
  return Object.fromEntries(NUMBERS.map((n) => [n, blend(p[n], q[n], u)]));
}
const track = (fine, tolerance) => {
  const keys = thin(fine, tolerance);
  if (keys.every((k) => k.v.every((x, i) => Math.abs(x - keys[0].v[i]) < 0.05))) return keys[0].v.map(round);
  return Object.fromEntries(keys.map((k) => [k.t.toFixed(4).replace(/0+$/, "").replace(/\.$/, ".0"), k.v.map(round)]));
};
/** Una animacion a partir de una funcion que da la postura en cada momento. */
function bake(length, pose, { loop = "hold_on_last_frame", steps = Math.round(length * 40), ...more } = {}) {
  const frames = []; let near;
  for (let i = 0; i <= steps; i++) { const t = length * i / steps, p = pose(t); near = solve(p, near); frames.push({ t, p, r: near }); }
  const out = {};
  for (const bone of Object.keys(frames[0].r)) out[bone] = { rotation: track(frames.map((f) => ({ t: f.t, v: f.r[bone] })), 0.5) };
  if (frames.some((f) => f.p.b.some(Math.abs))) out.hips.position = track(frames.map((f) => ({ t: f.t, v: f.p.b })), 0.12);
  if (frames.some((f) => f.p.turn.some(Math.abs))) out.root = { rotation: track(frames.map((f) => ({ t: f.t, v: f.p.turn })), 0.4) };
  if (frames.some((f) => f.p.move.some(Math.abs))) (out.root ??= {}).position = track(frames.map((f) => ({ t: f.t, v: f.p.move })), 0.12);
  return { loop, animation_length: length, ...more, bones: out };
}
const keyed = (keys, more) => bake(keys.at(-1)[0], (t) => between(keys, t), more);
const TAU = Math.PI * 2, wave = (u, shift = 0) => Math.sin((u + shift) * TAU);

/** Una pezuna en la marcha: apoyada va hacia atras; en el aire vuelve hacia delante. */
function step(u, duty, stride, lift) {
  const p = ((u % 1) + 1) % 1;
  if (p < duty) return [0, 0, stride * (2 * p / duty - 1)];
  const q = (p - duty) / (1 - duty), s = EASE.smooth(q);
  return [0, lift * Math.sin(q * Math.PI) ** 0.8, stride * (1 - 2 * s)];
}

// ───────── Movimientos ─────────
// Tirado de lado, sobre el costado derecho o el izquierdo segun el signo de `turn`
const DOWN = { turn: [0, 0, 88], move: [-22, 11, 0], b: [0, -1, 0], hips: [2, 0, 0], chest: [4, 0, 0], neck: [14, 0, 10], head: [8, 0, 6], mouth: 14, FR: [0, 5, -7], FL: [0, 2, 4], HR: [0, 4, 6], HL: [0, 1, -5] };
const LYING = { b: [0, -13, 2], hips: [-3, 0, 4], chest: [6, 0, 3], neck: [20, 0, 0], head: [10, 0, 8], mouth: 14, FR: [0, 0, 7], FL: [0, 0, 5], HR: [0, 0, -9], HL: [0, 0, -7] };

const ANIMS = {
  idle: bake(4.8, (t) => {
    const u = t / 4.8, breath = wave(u * 2), droop = wave(u, 0.1);
    const twitch = Math.max(0, 1 - Math.abs(t - 3.35) / 0.14) - 0.6 * Math.max(0, 1 - Math.abs(t - 3.6) / 0.14);      // un tiron del cuello
    return full({ b: [0.5 * wave(u), -0.35 + 0.2 * breath, 0], hips: [0.4 * breath, 0, 0.8 * wave(u)], chest: [-0.9 * breath, 0, -0.6 * wave(u)],
      neck: [8 + 1.6 * droop - 7 * twitch, 2 * wave(u, 0.3), 2], head: [4 + 2 * wave(u, 0.35), 0, 5 + 1.5 * droop + 12 * twitch], mouth: 9 + 4 * breath + 8 * Math.abs(twitch) });
  }, { loop: true, steps: 96 }),

  // Va por la distancia recorrida, no por el tiempo: una vuelta son 7 unidades. Cojea de la pata delantera izquierda
  walk: bake(7, (t) => {
    const u = t / 7, foot = (shift, lift = 6, stride = 9) => step(u + shift, 0.64, stride, lift);
    const limp = Math.max(0, wave(u, 0.98));
    return full({ b: [1.3 * wave(u, 0.1), -1.5 + 0.4 * wave(u * 2, 0.1) - 1.4 * limp, 0], hips: [0.8 * wave(u * 2), 2.5 * wave(u), 3 * wave(u, 0.1)], chest: [1.4 * wave(u * 2, 0.4) + 2.4 * limp, -4 * wave(u), -4 * wave(u, 0.15)],
      neck: [9 + 3 * wave(u * 2, 0.25) + 5 * limp, 3 * wave(u), 2 * wave(u)], head: [4 - 3 * wave(u * 2, 0.1), 0, 5 + 3 * wave(u, 0.3)], mouth: 9 + 5 * limp,
      HR: foot(0), FR: foot(0.75, 7), HL: foot(0.5), FL: foot(0.25, 2.5, 7) });
  }, { loop: true, steps: 64, anim_time_update: "query.modified_distance_moved" }),

  // El mordisco del motor: 0.75 s, y hace dano a la mitad
  bite: keyed([
    [0, {}],
    [0.18, { b: [0, -2, 3], chest: [-4, 0, 0], neck: [-12, 0, 0], head: [-10, 0, -6], mouth: 12 }],
    [0.32, { b: [0, -2, -5], chest: [3, 0, 0], neck: [6, 0, 0], head: [-16, 0, 6], mouth: 46, FR: [0, 0, -5] }, "out"],
    [0.4, { b: [0, -2.5, -7], chest: [5, 0, 0], neck: [12, 0, 0], head: [6, 0, 8], mouth: 0, FR: [0, 0, -5] }, "in"],
    [0.5, { b: [0, -2, -5], chest: [3, 4, 0], neck: [10, 14, 0], head: [4, 0, 16], mouth: 2, FR: [0, 0, -5] }],
    [0.6, { b: [0, -1, -3], chest: [2, -4, 0], neck: [8, -12, 0], head: [3, 0, -12], mouth: 3, FR: [0, 0, -3] }],
    [0.75, {}]
  ]),

  // Cornada: mete la cabeza por debajo y la levanta de golpe
  gore: keyed([
    [0, {}],
    [0.42, { b: [0, -6, 5], hips: [4, 0, 0], chest: [9, 0, -4], neck: [26, 8, 0], head: [14, 0, -14], mouth: 6, FR: [0, 0, -3], FL: [0, 0, -3] }],
    [0.52, { b: [0, -6.5, 6], hips: [4, 0, 0], chest: [10, 0, -5], neck: [28, 9, 0], head: [16, 0, -16], mouth: 4, FR: [0, 0, -3], FL: [0, 0, -3] }],
    [0.66, { b: [0, 1, -8], hips: [-7, 0, 0], chest: [-12, 0, 6], neck: [-24, -10, 0], head: [-30, 0, 18], mouth: 30, FR: [0, 5, -9], FL: [0, 1, -4] }, "out"],
    [0.85, { b: [0, 0.5, -7], hips: [-6, 0, 0], chest: [-10, 0, 5], neck: [-20, -8, 0], head: [-26, 0, 14], mouth: 24, FR: [0, 4, -9], FL: [0, 1, -4] }],
    [1.02, { b: [0, -4, -4], hips: [2, 0, 0], chest: [6, 0, 0], neck: [12, 0, 0], head: [6, 0, 4], mouth: 10, FR: [0, 0, -6] }, "in"],
    [1.4, {}]
  ]),

  // Escarba el suelo dos veces antes de embestir
  windup: keyed([
    [0, {}],
    [0.24, { b: [2, -2, 4], hips: [2, 0, 2], chest: [5, 0, 2], neck: [18, 0, 0], head: [12, 0, 4], mouth: 8, FR: [0, 9, -10] }],
    [0.42, { b: [2, -3, 4], hips: [2, 0, 2], chest: [7, 0, 2], neck: [22, 0, 0], head: [16, 0, 4], mouth: 5, FR: [0, 0, 10] }, "in"],
    [0.62, { b: [2, -2, 4], hips: [2, 0, 2], chest: [5, 0, 2], neck: [18, 0, 0], head: [10, 0, -6], mouth: 14, FR: [0, 10, -11] }],
    [0.8, { b: [2, -3.5, 5], hips: [3, 0, 2], chest: [8, 0, 2], neck: [23, 0, 0], head: [18, 0, -4], mouth: 5, FR: [0, 0, 11] }, "in"],
    [1.12, { b: [0, -7, 9], hips: [-3, 0, 0], chest: [8, 0, 0], neck: [24, 0, 0], head: [18, 0, 0], mouth: 4, FR: [0, 0, -2], FL: [0, 0, -4] }],
    [1.3, { b: [0, -8, 10], hips: [-4, 0, 0], chest: [8, 0, 0], neck: [26, 0, 0], head: [20, 0, 0], mouth: 2, FR: [0, 0, -2], FL: [0, 0, -4] }]
  ]),

  // Galope: el lomo se encoge y se estira en cada zancada
  charge: bake(0.55, (t) => {
    const u = t / 0.55, foot = (shift, stride, lift) => step(u + shift, 0.34, stride, lift), flex = wave(u, 0.02);
    return full({ b: [0, -2.5 + 2.6 * wave(u, 0.22), 0], hips: [6 * flex, 0, 1.5 * wave(u)], chest: [-9 * wave(u, 0.08), 0, -1.5 * wave(u)],
      neck: [24 + 5 * wave(u, 0.3), 0, 0], head: [17 + 4 * wave(u, 0.42), 0, 3 * wave(u)], mouth: 12 + 7 * wave(u, 0.2),
      HR: foot(0, 17, 9), HL: foot(0.9, 17, 9), FR: foot(0.52, 18, 11), FL: foot(0.4, 16, 10) });
  }, { loop: true, steps: 22 }),

  // Frena clavando las patas de delante
  skid: keyed([
    [0, { b: [0, -3, 0], neck: [22, 0, 0], head: [14, 0, 0], mouth: 14, FR: [0, 4, -12], FL: [0, 0, -6], HR: [0, 0, -4], HL: [0, 0, -8] }],
    [0.16, { b: [0, -7, 6], hips: [-6, 0, 0], chest: [-3, 6, 4], neck: [-8, -8, 0], head: [-6, 0, 8], mouth: 26, FR: [0, 0, -13], FL: [0, 0, -11], HR: [0, 0, -11], HL: [0, 0, -9] }, "out"],
    [0.45, { b: [0, -6, 4], hips: [-5, 0, 0], chest: [-1, 4, 3], neck: [2, -4, 0], head: [0, 0, 6], mouth: 18, FR: [0, 0, -10], FL: [0, 0, -9], HR: [0, 0, -8], HL: [0, 0, -7] }],
    [0.7, {}]
  ]),

  // Se estampa: rebota, dobla las rodillas y se queda viendo estrellas
  stun: keyed([
    [0, { b: [0, -2, -8], chest: [4, 0, 0], neck: [20, 0, 0], head: [16, 0, 0], mouth: 6, FR: [0, 0, -6], FL: [0, 0, -9] }],
    [0.12, { b: [0, 2, 9], hips: [5, 0, 0], chest: [-9, 0, 5], neck: [-34, 0, 0], head: [-22, 0, 14], mouth: 40, FR: [0, 6, -3], FL: [0, 3, -5], HR: [0, 0, 3] }, "out"],
    [0.5, { b: [1, -8, 3], hips: [5, 0, 2], chest: [12, 0, 6], neck: [16, 0, 0], head: [8, 0, 16], mouth: 22, FR: [2, 0, 6], FL: [-2, 0, 1] }, "in"],
    [0.62, { b: [1, -6.5, 3], hips: [4, 0, 2], chest: [10, 0, 5], neck: [12, 0, 0], head: [4, 0, 14], mouth: 26, FR: [2, 0, 6], FL: [-2, 0, 1] }],
    ...[0, 1, 2, 3, 4].map((i) => {
      const s = i % 2 ? -1 : 1, k = 1 - i * 0.12;
      return [1 + i * 0.5, { b: [1 - 3 * s * k, -8, 3], hips: [4, 0, -3 * s * k], chest: [11, 5 * s * k, -5 * s * k], neck: [20 - 4 * s, 13 * s * k, 0], head: [12, 0, 16 * s * k], mouth: 18 + 5 * s, FR: [2, 0, 6], FL: [-2, 0, 1] }];
    }),
    [3.3, { b: [0, -4, 2], chest: [3, 0, 0], neck: [18, 0, 0], head: [12, 0, 0], mouth: 6, FR: [0, 5, 2] }],
    ...[-1, 1, -1].map((s, i) => [3.48 + i * 0.11, { b: [0, -2, 1], neck: [10, 14 * s, 0], head: [4, 0, 24 * s], mouth: 12 }]),
    [4, {}]
  ]),

  // Pisoton: se pone de manos y se deja caer
  stomp: keyed([
    [0, {}],
    [0.3, { b: [0, -7, 5], hips: [3, 0, 0], chest: [8, 0, 0], neck: [18, 0, 0], head: [12, 0, 0], mouth: 5 }],
    [0.68, { b: [0, -2, 6], hips: [-27, 0, 0], chest: [-19, 0, 0], neck: [-8, 0, 0], head: [10, 0, 0], mouth: 34, FR: [0, 34, -4], FL: [0, 29, 0], HR: [0, 0, -3], HL: [0, 0, 1] }, "out"],
    [0.86, { b: [0, -1, 5], hips: [-29, 0, 0], chest: [-20, 0, 0], neck: [-12, 0, 0], head: [6, 0, 4], mouth: 40, FR: [0, 30, 2], FL: [0, 36, -5], HR: [0, 0, -3], HL: [0, 0, 1] }],
    [1.02, { b: [0, -10, -3], hips: [5, 0, 0], chest: [12, 0, 0], neck: [20, 0, 0], head: [14, 0, 0], mouth: 8, FR: [-1, 0, -7], FL: [1, 0, -8] }, "in"],
    [1.12, { b: [0, -6, -3], hips: [2, 0, 0], chest: [6, 0, 0], neck: [10, 0, 0], head: [6, 0, 0], mouth: 16, FR: [-1, 0, -7], FL: [1, 0, -8] }],
    [1.4, { b: [0, -6, -2], hips: [2, 0, 0], chest: [6, 0, 0], neck: [14, 0, 0], head: [8, 0, 0], mouth: 10, FR: [-1, 0, -6], FL: [1, 0, -6] }],
    [1.9, {}]
  ]),

  // Coz: apoya el peso delante y suelta las dos patas de atras
  kick: keyed([
    [0, {}],
    [0.26, { b: [0, -5, -2], hips: [2, 0, 0], chest: [5, 0, 0], neck: [10, 22, 0], head: [0, 10, 6], mouth: 10, HR: [0, 0, -5], HL: [0, 0, -4] }],
    [0.42, { b: [0, 6, -5], hips: [17, 0, 0], chest: [3, 0, 0], neck: [18, 0, 0], head: [12, 0, 0], mouth: 6, HR: [0, 20, -2], HL: [0, 18, 0], FR: [0, 0, -4], FL: [0, 0, -4] }, "in"],
    [0.52, { b: [0, 8, -7], hips: [21, 0, 0], chest: [2, 0, 0], neck: [22, 0, 0], head: [14, 0, 0], mouth: 26, HR: [0, 27, 26], HL: [0, 23, 27], FR: [0, 0, -5], FL: [0, 0, -5] }, "out"],
    [0.62, { b: [0, 7, -6], hips: [19, 0, 0], chest: [2, 0, 0], neck: [18, 0, 0], head: [12, 0, 0], mouth: 22, HR: [0, 24, 22], HL: [0, 21, 23], FR: [0, 0, -5], FL: [0, 0, -5] }],
    [0.84, { b: [0, -6, -1], hips: [-3, 0, 0], chest: [3, 0, 0], neck: [6, 0, 0], head: [4, 0, 0], mouth: 10, HR: [0, 0, 3], HL: [0, 0, 1] }, "in"],
    [1.15, {}]
  ]),

  // Rugido: coge aire y lo suelta temblando
  roar: keyed([
    [0, {}],
    [0.5, { b: [0, -4, 5], hips: [-2, 0, 0], chest: [-6, 0, 0], neck: [-14, 0, 0], head: [18, 0, 0], mouth: 2, FR: [-1, 0, -2], FL: [1, 0, -2] }],
    [0.64, { b: [0, -5, -5], hips: [2, 0, 0], chest: [4, 0, 0], neck: [6, 0, 0], head: [-20, 0, 0], mouth: 48, FR: [-1, 0, -5], FL: [1, 0, -5] }, "out"],
    ...Array.from({ length: 12 }, (_, i) => {
      const s = i % 2 ? -1 : 1;
      return [0.72 + i * 0.085, { b: [0.4 * s, -5, -5], hips: [2, 0, 0], chest: [4, 0, 1.4 * s], neck: [6 - i * 0.4, 3 * s + 9 * Math.sin(i / 12 * TAU), 0], head: [-20 + i * 0.6, 0, 4 * s], mouth: 48 - (i % 3) * 5, FR: [-1, 0, -5], FL: [1, 0, -5] }];
    }),
    [1.95, { b: [0, -3, -1], neck: [14, 0, 0], head: [8, 0, 4], mouth: 16, FR: [-1, 0, -3] }],
    [2.3, {}]
  ]),

  // Se levanta donde cayo el ravager: patalea, rueda, primero las manos y luego el resto
  awaken: keyed([
    [0, DOWN],
    [0.45, DOWN],
    [0.53, { ...DOWN, neck: [2, 0, 4], head: [-10, 0, 0], mouth: 34, FR: [0, 9, -13] }],
    [0.68, { ...DOWN, neck: [16, 0, 10], mouth: 10 }],
    [0.9, { ...DOWN, neck: [-4, 0, 0], head: [-8, 0, 0], mouth: 28, FR: [0, 14, 4], FL: [0, 8, -10], HR: [0, 12, -8], HL: [0, 7, 9] }],
    [1.05, { ...DOWN, neck: [-10, 0, -6], mouth: 30, FR: [0, 9, -12], FL: [0, 6, 6], HR: [0, 8, 9], HL: [0, 10, -8] }],
    [1.45, { ...LYING, turn: [0, 0, 14], move: [-4, 2, 0] }, "in"],
    [1.6, { ...LYING, turn: [0, 0, -4], neck: [26, 0, 0] }],
    [1.75, LYING],
    [2.1, { b: [0, -10, 3], hips: [-9, 0, 2], chest: [-9, 0, -3], neck: [4, 0, 0], head: [6, 0, -6], mouth: 16, FR: [0, 0, -5], FL: [0, 0, 3], HR: [0, 0, -9], HL: [0, 0, -7] }],
    [2.3, { b: [1, -10, 3], hips: [-7, 0, 3], chest: [-4, 0, -4], neck: [16, 0, 0], head: [12, 0, 6], mouth: 10, FR: [0, 0, -5], FL: [0, 0, 1], HR: [0, 0, -9], HL: [0, 0, -7] }],
    [2.65, { b: [0, -3, -1], hips: [5, 0, 0], chest: [2, 0, 0], neck: [16, 0, 0], head: [10, 0, 0], mouth: 8, FR: [0, 0, -3], HR: [0, 0, -3], HL: [0, 0, -2] }],
    ...[-1, 1, -1, 1].map((s, i) => [2.84 + i * 0.11, { b: [0.6 * s, -1.5, 0], chest: [0, 0, 3 * s], neck: [8, 15 * s, 0], head: [2, 0, 26 * s], mouth: 14 }]),
    [3.5, {}]
  ]),

  // El cadaver: fallan las manos, luego las patas, y cae de lado
  collapse: keyed([
    [0, {}],
    [0.2, { b: [0, 0, 3], chest: [-5, 0, 0], neck: [-24, 0, 0], head: [-16, 0, 8], mouth: 36 }, "out"],
    [0.55, { b: [0, -9, -1], hips: [7, 0, 0], chest: [13, 0, 0], neck: [18, 0, 0], head: [6, 0, 8], mouth: 26, FR: [0, 0, 9], FL: [0, 0, 6] }, "in"],
    [0.85, { ...LYING, turn: [0, 0, 6], move: [-1, 1, 0] }],
    [1.3, { ...DOWN, turn: [0, 0, 91], neck: [4, 0, -6], mouth: 28, FR: [0, 11, -4], FL: [0, 7, 0], HR: [0, 9, 3], HL: [0, 6, -2] }, "in"],
    [1.4, { ...DOWN, turn: [0, 0, 84], neck: [10, 0, 4], mouth: 22, FR: [0, 7, -7] }],
    [1.52, DOWN],
    [2.1, DOWN],
    [2.2, { ...DOWN, HR: [0, 7, 1], mouth: 20 }],
    [2.45, { ...DOWN, mouth: 18 }]
  ])
};

const MOVES = ["gore", "windup", "charge", "skid", "stun", "stomp", "kick", "roar", "awaken"];

// Cada cadaver cae hacia un lado: v.side vale 1 o -1
const mirror = (values) => values.map((v, i) => i === 0 || !v ? v : `${v} * v.side`);
const lopsided = (channel) => Array.isArray(channel) ? mirror(channel) : Object.fromEntries(Object.entries(channel).map(([t, v]) => [t, mirror(v)]));
const fall = ANIMS.collapse.bones;
fall.root.rotation = lopsided(fall.root.rotation);
fall.root.position = Object.fromEntries(Object.entries(fall.root.position).map(([t, [x, y, z]]) => [t, [x ? `${x} * v.side` : 0, y, z]]));
for (const bone of ["neck", "head"]) fall[bone].rotation = lopsided(fall[bone].rotation);

write("animations/zombie_ravager.animation.json", {
  format_version: "1.8.0",
  animations: {
    ...Object.fromEntries(Object.entries(ANIMS).map(([n, a]) => [`animation.zombie_ravager.${n}`, a])),
    "animation.zombie_ravager.look": { loop: true, bones: {
      neck: { rotation: ["math.clamp(query.target_x_rotation, -30, 30) * 0.4", "math.clamp(query.target_y_rotation, -50, 50) * 0.45", 0] },
      head: { rotation: ["math.clamp(query.target_x_rotation, -30, 30) * 0.4", "math.clamp(query.target_y_rotation, -50, 50) * 0.4", 0] }
    } }
  }
});

// ───────── Controlador ─────────
const move = "query.property('udaw:move')", GOING = "math.clamp(query.modified_move_speed * 2.5, 0, 1)";
const enter = MOVES.map((name, i) => ({ [name]: `${move} == ${i + 1}` }));
const states = {
  ready: { animations: [{ idle: `1 - ${GOING}` }, { walk: GOING }, "look"], transitions: [...enter, { bite: "query.is_delayed_attacking" }], blend_transition: 0.16 },
  bite: { animations: ["bite"], transitions: [...enter, { ready: "!query.is_delayed_attacking || query.all_animations_finished" }], blend_transition: 0.14 }
};
MOVES.forEach((name, i) => {
  states[name] = { animations: [name], transitions: [...enter.filter((_, k) => k !== i), { ready: `${move} == 0` }], blend_transition: name === "charge" ? 0.08 : 0.16 };
});
states.stun.particle_effects = [{ effect: "stars", locator: "stun" }];
write("animation_controllers/zombie_ravager.controller.json", {
  format_version: "1.10.0", animation_controllers: { "controller.animation.zombie_ravager": { initial_state: "ready", states } }
});

// ───────── Entidades ─────────
const client = (id, more) => ({ format_version: "1.10.0", "minecraft:client_entity": { description: {
  identifier: `udaw:${id}`, materials: { default: "entity_alphatest" }, textures: { default: "textures/entity/zombie_ravager" },
  geometry: { default: "geometry.zombie_ravager" }, render_controllers: ["controller.render.default"], ...more
} } });
write("entity/zombie_ravager.entity.json", client("zombie_ravager", {
  spawn_egg: { texture: "spawn_egg_zombie_ravager" },
  animations: { moves: "controller.animation.zombie_ravager", ...Object.fromEntries([...Object.keys(ANIMS).filter((n) => n !== "collapse"), "look"].map((n) => [n, `animation.zombie_ravager.${n}`])) },
  particle_effects: { stars: "minecraft:stunned_emitter" },
  scripts: { animate: ["moves"] }
}));
write("entity/corpse_zombie_ravager.entity.json", client("corpse_zombie_ravager", {
  animations: { collapse: "animation.zombie_ravager.collapse" },
  scripts: { initialize: ["v.side = math.random(0, 1) < 0.5 ? -1 : 1;"], animate: ["collapse"] }
}));
console.log(`${Object.keys(ANIMS).length} animaciones, ${bones.length} huesos`);
