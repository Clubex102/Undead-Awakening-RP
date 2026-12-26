/**
 * Animaciones y controlador del marshal (udaw:marshal), a partir de marshal-poses.json.
 *
 *   node tools/generate-marshal.mjs
 *
 * Cada movimiento es una lista de posturas: angulos por hueso, `lift` (bloques que sube el
 * cuerpo), `turn` (giro completo, en grados) y como se llega (`ease`). Lo que no se nombra
 * toma la postura de `rest`. El orden de MOVES es el de la propiedad udaw:move, y tiene que
 * ser el mismo que en scripts/entities/marshal.js.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { thin } from "./bone-math.mjs";

const ROOT = new URL("..", import.meta.url);
const { rest, moves } = JSON.parse(readFileSync(new URL("tools/marshal-poses.json", ROOT), "utf8"));
const MOVES = ["tajo", "uno", "estocada", "siega", "rompe", "empujon", "guardia", "carga",
  "remate", "compas", "disparo", "descarga", "reguero", "falsa", "granada", "humo",
  "lanzada", "molinete", "barrido", "vuelo", "bandera", "peloton", "marcha", "orden",
  "orden_lanza", "orden_barre", "orden_maza", "de_rodillas", "levantarse", "sin_guardia", "espera", "saludo"];
const EASE = { smooth: (u) => u * u * (3 - 2 * u), in: (u) => u ** 3, out: (u) => 1 - (1 - u) ** 3, line: (u) => u };
const round = (v) => Math.round(v * 100) / 100;

function sample(keys, t) {
  let i = keys.findIndex((k) => k.t > t);
  if (i < 0) i = keys.length;
  const a = keys[Math.max(0, i - 1)], b = keys[Math.min(i, keys.length - 1)];
  const u = a === b ? 0 : EASE[b.ease ?? "smooth"]((t - a.t) / (b.t - a.t));
  const mix = (x, y) => x + (y - x) * u;
  const out = {};
  for (const bone in rest) out[bone] = rest[bone].map((v, k) => mix(a.pose[bone]?.[k] ?? v, b.pose[bone]?.[k] ?? v));
  // Las piernas cuelgan del cuerpo: al inclinarse, siguen plantadas
  for (const leg of ["rightLeg", "leftLeg"]) out[leg][0] -= out.body[0];
  // El escudo y la pistola siguen derechos aunque el brazo suba o baje
  for (const held of ["shield", "gun"]) out[held][0] -= out.leftArm[0] + out.body[0] * 0.6;
  return { bones: out, root: { turn: mix(a.turn ?? 0, b.turn ?? 0), lift: mix(a.lift ?? 0, b.lift ?? 0) * 16 } };
}

function track(fine) {
  const keys = thin(fine, 0.6);
  if (keys.length === 1 || keys.every((k) => k.v.every((x, i) => Math.abs(x - keys[0].v[i]) < 0.05))) return keys[0].v.map(round);
  return Object.fromEntries(keys.map((k) => [k.t.toFixed(4).replace(/0+$/, "").replace(/\.$/, ".0"), k.v.map(round)]));
}

const animations = {};
for (const [name, { keys, loop }] of Object.entries(moves)) {
  const end = keys.at(-1).t, count = Math.round(end * 40);
  const times = Array.from({ length: count + 1 }, (_, i) => Math.min(end, i / 40));
  const poses = times.map((t) => sample(keys, t));
  const bones = {};
  for (const bone in rest) bones[bone] = { rotation: track(poses.map((p, i) => ({ t: times[i], v: p.bones[bone] }))) };
  const root = {};
  if (poses.some((p) => p.root.turn)) root.rotation = track(poses.map((p, i) => ({ t: times[i], v: [0, p.root.turn, 0] })));
  if (poses.some((p) => p.root.lift)) root.position = track(poses.map((p, i) => ({ t: times[i], v: [0, p.root.lift, 0] })));
  if (Object.keys(root).length) bones.root = root;
  animations[`animation.udaw_marshal.${name}`] = { loop: loop ? true : "hold_on_last_frame", animation_length: end, bones };
}
const swing = (s) => [`${s}math.cos(query.modified_distance_moved * 40) * 34 * math.min(1, query.modified_move_speed * 1.6)`, 0, 0];
animations["animation.udaw_marshal.walk"] = {
  loop: true,
  bones: {
    rightLeg: { rotation: swing("") }, leftLeg: { rotation: swing("-") },
    body: { rotation: ["4 * math.min(1, query.modified_move_speed * 1.6)", 0, 0] },
    root: { position: [0, "-math.abs(math.sin(query.modified_distance_moved * 40)) * 0.8 * math.min(1, query.modified_move_speed * 1.6)", 0] }
  }
};
const lines = Object.entries(animations).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
writeFileSync(new URL("animations/marshal.animation.json", ROOT), `{\n  "format_version": "1.8.0",\n  "animations": {\n${lines.join(",\n")}\n  }\n}\n`);

const move = "query.property('udaw:move')";
const states = {
  ready: {
    animations: [1, 2, 3].map((p) => ({ [`guardia${p}`]: `query.property('udaw:phase') == ${p}` })).concat("walk"),
    transitions: MOVES.map((name, i) => ({ [name]: `${move} == ${i + 1}` })),
    blend_transition: 0.12
  }
};
MOVES.forEach((name, i) => { states[name] = { animations: [name], transitions: [{ ready: `${move} != ${i + 1}` }], blend_transition: 0.12 }; });
// Sin magia: la mecha de la pistola humea en la fase 2 y el estandarte suelta pavesas en la 3
const phase = (p) => `query.property('udaw:phase') == ${p}`;
const auras = { one: [phase(1), []], two: [phase(2), [["fuse", "muzzle"]]], three: [phase(3), [["embers", "banner"]]] };
const trail = {};
for (const [name, [, effects]] of Object.entries(auras)) {
  trail[name] = {
    ...(effects.length ? { particle_effects: effects.map(([effect, locator]) => ({ effect, locator })) } : {}),
    transitions: Object.entries(auras).filter(([other]) => other !== name).map(([other, [when]]) => ({ [other]: when }))
  };
}
writeFileSync(new URL("animation_controllers/marshal.controller.json", ROOT), JSON.stringify({
  format_version: "1.10.0", animation_controllers: {
    "controller.animation.udaw_marshal": { initial_state: "ready", states },
    "controller.animation.udaw_marshal.trail": { initial_state: "one", states: trail }
  }
}, null, 2) + "\n");

const names = [...MOVES, "guardia1", "guardia2", "guardia3", "walk"];
writeFileSync(new URL("entity/marshal.entity.json", ROOT), JSON.stringify({
  format_version: "1.10.0",
  "minecraft:client_entity": {
    description: {
      identifier: "udaw:marshal",
      materials: { default: "entity_alphatest" },
      textures: { default: "textures/entity/marshal" },
      geometry: { default: "geometry.udaw_marshal" },
      animations: { moves: "controller.animation.udaw_marshal", trail: "controller.animation.udaw_marshal.trail", ...Object.fromEntries(names.map((n) => [n, `animation.udaw_marshal.${n}`])) },
      particle_effects: Object.fromEntries(["fuse", "embers"].map((n) => [n, `udaw:marshal_${n}`])),
      scripts: { animate: ["moves", "trail"] },
      render_controllers: ["controller.render.udaw_marshal"]
    }
  }
}, null, 2) + "\n");
console.log(`${names.length} animaciones, ${MOVES.length} movimientos`);
