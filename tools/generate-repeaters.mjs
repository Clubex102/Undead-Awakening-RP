#!/usr/bin/env node
/**
 * Animaciones de la KALTHOFF y la LORENZONI, en primera y tercera persona.
 *
 * Cada arma tiene cuatro gestos con su linea de tiempo:
 *   - RELOAD: frasco de polvora, balas una a una y palanca. El frasco y las
 *     balas suenan con los trozos de reload3.ogg que monta
 *     tools/generate-repeater-sounds.py; si cambias un tiempo, cambialo alli.
 *   - CYCLE: tras cada disparo, la palanca carga el siguiente.
 *   - UNJAM: desatasco. La palanca se queda a medias (JAMMED); la Kalthoff se
 *     libera a palmadas en el cajon y la Lorenzoni sacudiendola boca abajo.
 *   - REFILL: la recarga con solo N balas (animaciones fpp_refillN...).
 * La duracion de todos y los ruidos de la palanca se repiten en el BP:
 * items/*_empty.json ("use_duration") y scripts/repeaters.js.
 *
 * Escribe entero animations/repeaters.animation.json. No lo edites a mano.
 * Uso: node tools/generate-repeaters.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { add, apply, boneAngles, boneMatrix, compose, flip, frame, length, mix, mul, sub, thin, transpose, unit } from "./bone-math.mjs";
import { BIND_ORIGIN, FP, FP_ARM, HIDE_OFFHAND, LEFT_ARM, RIGHT_ARM, RIGHT_ITEM, animation, boneBlock, cam, camDir, clamp01, dual, hit, kick, leftArm, pulse, smooth, track, visible } from "./reload-kit.mjs";

const RP = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (path) => JSON.parse(readFileSync(join(RP, path), "utf8").replace(/^\uFEFF/, ""));
const GUN = "root_item";
const PROPS = ["flask", "ball", "powder"];
const FLASK = { uncork: 0.1, pour: [0.9, 1.62], cork: 2.33, away: 2.75 };
const FLASK_SPOUT = [0, 0.766, 0.643];
// Hasta donde llega la palanca cuando el arma se atasca (1 = abierta).
const JAMMED = 0.3;
const model = ([left, up, back]) => flip([left, up, back]);

/* ================= ARMAS ================= */

const GUNS = {
    kalthoff: {
        poses: ["animations/arquebus.animation.json", "animation.udaw.arquebus.", { hold: "firstperson", empty: "firstpersonempty", aim: "fpp_aim", tpp: "thirdperson" }],
        out: [0, 0, -1],                        // hacia donde apunta el canon
        grip: [1.2, 5, 8],                      // donde agarra la derecha
        breech: [1.2, 6.6, 2.5],
        port: { powder: [1.2, 7.4, 2.6], ball: [1.2, 4.43, -12.8] },
        lever: { tip: [1.2, 2.95, 8.4], open: [0, 80, 0] },
        holdRight: { rotation: [-75, 0, 0], position: [0, 0, -1] },
        holdLeft: { rotation: [-90, 45, 0], position: [-1, 0, -1.5] },
        reload: { balls: { first: 3.2, every: 0.5, count: 8 }, lever: { grab: 7.25, open: [7.35, 7.65], close: [7.85, 8.15], drop: 8.25 }, raise: 0.4, lower: 8.5, end: 9 },
        cycle: { lever: { grab: 0.36, open: [0.4, 0.62], close: [0.74, 0.96], drop: 1 }, raise: [0.12, 0.36], lower: 1, end: 1.3 },
        unjam: {
            raise: 0.4, lower: 4.5, end: 5,
            // Dos tirones que no pueden, tres palmadas, sale el hollin y cede.
            lever: { grab: 0.5, drop: 1.55, keys: [[0.6, JAMMED], [0.75, 0.48], [0.92, JAMMED], [1.12, 0.48], [1.3, JAMMED], [3.4, JAMMED], [3.62, 1], [3.9, 1], [4.15, 0]] },
            again: { grab: 3.3, drop: 4.25 },
            work: [[0, 1], [1.5, 1], [1.8, 0.45], [2.95, 0.45], [3.25, 1]],
            slaps: [1.95, 2.3, 2.65], slapAt: [1.9, 6.4, 2.5], soot: [2.68, 3.2], sootFrom: [1.2, 4, 3], shake: [],
        },
        kick: 2.6,
        first: {
            load: { at: cam([2.5, -4, 16.5]), out: camDir([-0.9, 0.3, 0.3]), top: camDir([0.1, 0.8, -0.6]) },
            work: { at: cam([3.5, -2.6, 15]), out: camDir([-0.5, 0.36, 0.8]), top: camDir([0.4, 0.8, 0]) },
        },
        third: {
            load: { at: model([-0.5, 17.5, -9.5]), out: model([0.9, 0.32, -0.3]), top: model([0.1, 0.9, 0.4]) },
            work: { at: model([-3.5, 19.5, -9]), out: model([0.35, 0.3, -0.9]), top: model([-0.2, 0.9, 0.2]) },
        },
    },
    lorenzoni: {
        poses: ["animations/flint_gun.animation.json", "animation.gun.", { hold: "firstperson2", empty: "firstpersonempty", aim: "fpp_aim", tpp: "thirdperson" }],
        out: [1, 0, 0],
        grip: [-6.2, 5.6, -0.036],
        breech: [-3.45, 7.1, 0],
        port: { powder: [-3.5, 8.6, 0], ball: [-3.5, 8.6, 0] },
        lever: { tip: [-6.2, 7.1, 1.8], open: [0, 0, 150] },
        holdRight: { rotation: [-60, 0, -5], position: [0, 0, -1] },
        holdLeft: { rotation: [0, 0, 0], position: [0, 0, 0] },
        reload: { balls: { first: 3.1, every: 0.28, count: 6 }, lever: { grab: 4.75, open: [4.8, 5.05], close: [5.2, 5.45], drop: 5.5 }, raise: 0.4, lower: 5.6, end: 6 },
        cycle: { lever: { grab: 0.28, open: [0.3, 0.46], close: [0.56, 0.72], drop: 0.76 }, raise: [0.08, 0.28], lower: 0.76, end: 1 },
        unjam: {
            raise: 0.4, lower: 4.5, end: 5,
            // Tres tirones cortos, la sacude boca abajo, sale el hollin y cede.
            lever: { grab: 0.5, drop: 1.6, keys: [[0.6, JAMMED], [0.72, 0.45], [0.84, 0.2], [0.98, 0.45], [1.1, 0.2], [1.24, 0.45], [1.4, JAMMED], [3.4, JAMMED], [3.6, 1], [3.85, 1], [4.1, 0]] },
            again: { grab: 3.3, drop: 4.2 },
            work: [[0, 1]],
            slaps: [], shake: [1.75, 2.95], soot: [2.05, 2.9], sootFrom: [2.6, 7.4, 0],
        },
        kick: 2,
        first: {
            load: { at: cam([1.5, -3, 11.5]), out: camDir([-0.8, 0.35, 0.5]), top: camDir([0, 0.85, -0.5]) },
            work: { at: cam([2.6, -0.6, 11.5]), out: camDir([0.3, -0.85, 0.3]), top: camDir([-0.9, 0, 0.45]) },
        },
        third: {
            load: { at: model([-0.5, 18.5, -9]), out: model([0.7, 0.4, -0.6]), top: model([0.1, 0.9, 0.5]) },
            work: { at: model([-2.5, 19.5, -10]), out: model([0.35, -0.75, -0.55]), top: model([0.2, 0.6, -0.75]) },
        },
    },
};

/* ================= GENERADOR ================= */

function build(name, spec) {
    const MODEL = Object.fromEntries(readJson(`models/entity/${name}.geo.json`)["minecraft:geometry"][0].bones.map((b) => [b.name, b]));
    const PIVOT = MODEL[GUN].pivot;
    const BIND = MODEL[GUN].rotation ?? [0, 0, 0];
    const AXES = frame(flip(spec.out), [0, 1, 0]);
    const [file, prefix, names] = spec.poses;
    const source = readJson(file).animations;
    const pose = Object.fromEntries(Object.entries(names).map(([key, id]) => [key, source[prefix + id].bones[GUN]]));

    /* ---------- El arma en el mundo ---------- */

    const scaled = (gun, v) => v.map((x, i) => x * gun.scale[i]);
    const gunPoint = (gun, p) => add(gun.at, apply(gun.R, scaled(gun, flip(sub(p, PIVOT)))));
    const placed = (R, scale, anchor, at) => {
        const gun = { R, scale, at: [0, 0, 0] };
        return { ...gun, at: sub(at, gunPoint(gun, anchor)) };
    };
    function gunWorld(arm, item, p) {
        const R = boneMatrix(arm.rotation);
        const offset = add(add(sub(RIGHT_ITEM, RIGHT_ARM), item), add(sub(PIVOT, BIND_ORIGIN), p.position));
        return {
            R: compose(R, boneMatrix(add(BIND, p.rotation))),
            at: add(flip(add(RIGHT_ARM, arm.position)), apply(R, flip(offset))),
            scale: p.scale ?? [1, 1, 1],
        };
    }
    const aimed = ({ at, out, top }, scale) => placed(compose(frame(out, top), transpose(AXES)), scale, spec.breech, at);
    function blend(a, b, u) {
        if (u <= 0) return a;
        const [x, y] = [a, b].map((g) => transpose(compose(g.R, AXES)));
        const R = compose(frame(mix(x[0], y[0], u), mix(x[1], y[1], u)), transpose(AXES));
        return placed(R, a.scale, spec.breech, mix(gunPoint(a, spec.breech), gunPoint(b, spec.breech), u));
    }

    /* ---------- Las dos vistas ---------- */

    const views = {
        first: (() => {
            const hold = gunWorld(FP_ARM, FP_ARM.item, pose.hold);
            return {
                hold, empty: gunWorld(FP_ARM, FP_ARM.item, pose.empty),
                load: aimed(spec.first.load, hold.scale), work: aimed(spec.first.work, hold.scale),
                down: camDir([0, -1, 0]), side: camDir([0, 0, -1]), back: camDir([0.2, 0.3, 1]),
                shoulder: cam([-16, -18, 5]), armScale: [0.45, 1.5, 0.45], rest: cam([-14, -24, 11]),
                flaskScale: 1.1, flaskAway: cam([-14, -20, 15]), show: camDir([-6, -1.5, -1]), over: camDir([-1.9, 3.2, -0.3]),
                upright: camDir([0.35, 0.9, 0.2]), pouring: camDir([0.62, -0.78, 0]),
            };
        })(),
        third: (() => {
            const hold = gunWorld(spec.holdRight, [0, 0, 0], pose.tpp);
            const belt = model([5.6, 11, -3.6]);
            return {
                hold, empty: hold,
                load: aimed(spec.third.load, hold.scale), work: aimed(spec.third.work, hold.scale),
                down: model([0, -1, 0]), side: model([0, 0, 1]), back: model([0, 0.5, 1]),
                shoulder: flip(LEFT_ARM), armScale: [1, 1, 1], rest: belt,
                flaskScale: 1.3, flaskAway: belt, show: model([5, -1, -0.5]), over: model([2.3, 3.3, -0.3]),
                upright: model([-0.3, 0.95, -0.1]), pouring: model([-0.65, -0.76, 0]),
            };
        })(),
    };

    /** La recarga con `count` balas en vez de todas. */
    function refill(count) {
        const { balls, lever, raise, lower, end } = spec.reload;
        const less = (t) => +(t - (balls.count - count) * balls.every).toFixed(3);
        const { grab, open, close, drop } = lever;
        return { balls: { ...balls, count }, lever: { grab: less(grab), open: open.map(less), close: close.map(less), drop: less(drop) }, raise, lower: less(lower), end: less(end) };
    }

    /** Todos los fotogramas de un gesto: "reload", "cycle", "unjam" o "refillN". */
    function gesture(kind, T = spec[kind]) {
        const partial = kind.startsWith("refill");
        const reload = kind === "reload" || partial;
        const unjam = kind === "unjam";
        const cycle = kind === "cycle";
        const contacts = reload ? Array.from({ length: T.balls.count }, (_, i) => T.balls.first + i * T.balls.every) : [];
        const lastBall = contacts.at(-1);

        /* Palanca */
        const { grab, open, close, drop } = T.lever;
        const leverKeys = (T.lever.keys ?? [[open[0], 0], [open[1], 1], [close[0], 1], [close[1], 0]])
            .map(([t, v], i, all) => ({ t, v: [v], ...(Math.abs(v - (all[i - 1]?.[1] ?? v)) > 0.5 && { ease: hit }) }));
        const leverAngle = (t) => mul(spec.lever.open, track(leverKeys, t)[0]);
        const clacks = leverKeys.filter((k) => k.ease).map((k) => k.t);
        const jolt = (t) => 0.5 * clacks.reduce((sum, at) => sum + pulse(t, at, 0.05), 0) + contacts.reduce((sum, at) => sum + 0.25 * pulse(t, at, 0.04), 0);
        /** Palmadas (hacia abajo) y sacudidas (a lo largo del canon). */
        const slap = (t) => (T.slaps ?? []).reduce((sum, at) => sum + pulse(t, at, 0.07), 0);
        function shaking(t) {
            if (!T.shake?.length) return 0;
            const [from, to] = T.shake;
            return clamp01((t - from) / 0.15) * clamp01((to - t) / 0.15) * Math.sin((t - from) * 2 * Math.PI * 3.4);
        }

        /* Arma */
        const up = (t) => (!cycle
            ? Math.min(smooth(clamp01(t / T.raise)), 1 - smooth(clamp01((t - T.lower) / (T.end - T.lower))))
            : Math.min(smooth(clamp01((t - T.raise[0]) / (T.raise[1] - T.raise[0]))), 1 - smooth(clamp01((t - T.lower) / (T.end - T.lower)))));
        // Recargando, la palanca se maneja en la misma postura que entre disparos.
        const toWork = (t) => (reload ? smooth(clamp01((t - lastBall - 0.1) / (grab - lastBall - 0.1)))
            : unjam ? track(T.work.map(([at, v]) => ({ t: at, v: [v] })), t)[0] : 1);
        function gunAt(view, t) {
            const from = reload && !partial && t < 1 ? view.empty : view.hold;
            const gun = blend(from, blend(view.load, view.work, toWork(t)), up(t));
            const [out, top] = transpose(compose(gun.R, AXES));
            // El disparo empuja hacia atras y levanta la boca.
            const shot = !cycle ? 0 : track([{ t: 0, v: [0] }, { t: 0.04, v: [1], ease: kick }, { t: 0.26, v: [0] }], t)[0];
            const lifted = shot ? blend(gun, placed(compose(frame(add(out, mul(view.down, -0.3)), top), transpose(AXES)), gun.scale, spec.breech, gunPoint(gun, spec.breech)), shot) : gun;
            return { ...lifted, at: add(sub(lifted.at, mul(out, spec.kick * shot + 0.6 * jolt(t) - 1.7 * shaking(t))), mul(view.down, 0.8 * slap(t))) };
        }
        const portAt = (view, t, kind) => gunPoint(gunAt(view, t), spec.port[kind]);
        function leverTip(view, t) {
            const { pivot } = MODEL.lever;
            const turned = flip(apply(boneMatrix(leverAngle(t)), flip(sub(spec.lever.tip, pivot))));
            return gunPoint(gunAt(view, t), add(pivot, turned));
        }

        /* Frasco: la polvora entra por arriba del cajon */
        function flaskAt(view, t) {
            const { uncork, pour, cork, away } = FLASK;
            const port = gunPoint(view.load, spec.port.powder);
            const [show, over] = [add(port, view.show), add(port, view.over)];
            const at = track([
                { t: 0, v: mix(view.flaskAway, show, 0.5) },
                { t: uncork, v: mix(view.flaskAway, show, 0.75), ease: kick },
                { t: uncork + 0.2, v: show },
                { t: 0.45, v: show },
                { t: pour[0] - 0.06, v: over },
                { t: pour[1], v: over },
                { t: 2.1, v: show },
                { t: cork - 0.06, v: show },
                { t: cork, v: add(show, mul(view.down, 0.9)), ease: hit },
                { t: cork + 0.14, v: show },
                { t: away, v: view.flaskAway },
            ], t);
            const tilt = track([{ t: 0.4, v: [0] }, { t: pour[0], v: [1] }, { t: pour[1], v: [1] }, { t: 2, v: [0] }], t)[0];
            const shaking = clamp01((t - pour[0]) / 0.1) * clamp01((pour[1] - t) / 0.1);
            const shake = shaking * 0.32 * Math.sin((t - pour[0]) * 2 * Math.PI * 7);
            const mid = unit(add(add(view.upright, view.pouring), mul(sub(view.pouring, mul(view.down, 0.7)), 1.2)));
            const spout = tilt < 0.5 ? mix(view.upright, mid, tilt * 2) : mix(mid, view.pouring, tilt * 2 - 1);
            return { at: add(at, mul(view.down, shake)), axes: frame(spout, view.side) };
        }

        /* Balas: la mano va y viene con ellas */
        const toShoulder = (view, p) => unit(sub(view.shoulder, p));
        function ballAt(view, t) {
            const port = portAt(view, t, "ball");
            const pocket = add(port, mul(toShoulder(view, port), 6));
            const next = contacts.findIndex((at) => t <= at + 0.05);
            const i = next < 0 ? contacts.length - 1 : next;
            const since = i === 0 ? contacts[0] - 0.35 : contacts[i - 1];
            return track([
                { t: since + 0.05, v: i === 0 ? view.flaskAway : port },
                { t: mix([since], [contacts[i]], 0.45)[0], v: pocket },
                { t: contacts[i] - 0.03, v: add(port, mul(toShoulder(view, port), 0.7)) },
                { t: contacts[i], v: port, ease: hit },
            ], t);
        }

        /* Mano izquierda: tramos fijos y paso suave entre ellos */
        const holding = (view, p, gap) => add(p, mul(toShoulder(view, p), gap));
        const onLever = (view, t) => holding(view, leverTip(view, t), 0.3);
        /** La palma se aparta y cae sobre el cajon en cada golpe. */
        const slapHand = (view, t) => {
            const away = track([
                { t: T.slaps[0] - 0.2, v: [5] },
                ...T.slaps.flatMap((at) => [{ t: at - 0.12, v: [5] }, { t: at, v: [0.3], ease: hit }, { t: at + 0.05, v: [0.3] }]),
            ], t)[0];
            return holding(view, gunPoint(gunAt(view, t), T.slapAt), away);
        };
        const parts = [
            ...(reload ? [
                { from: 0, to: FLASK.away, at: (view, t) => holding(view, flaskAt(view, t).at, 1.1 * view.flaskScale) },
                { from: contacts[0] - 0.3, to: lastBall + 0.05, at: (view, t) => holding(view, ballAt(view, t), 0.4) },
            ] : [{ from: 0, to: 0.05, at: (view) => view.rest }]),
            { from: grab, to: drop, at: onLever },
            ...(T.slaps?.length ? [{ from: T.slaps[0] - 0.2, to: T.slaps.at(-1) + 0.1, at: slapHand }] : []),
            ...(T.again ? [{ from: T.again.grab, to: T.again.drop, at: onLever }] : []),
            { from: T.end, to: T.end, at: (view) => view.rest },
        ];
        function handAt(view, t) {
            const i = parts.findIndex((p) => t <= p.to);
            if (i < 0) return view.rest;
            if (t >= parts[i].from) return parts[i].at(view, t);
            const [a, b] = [parts[i - 1], parts[i]];
            return mix(a.at(view, a.to), b.at(view, b.from), smooth((t - a.to) / (b.from - a.to)));
        }

        /* ---------- De mundo a huesos ---------- */

        const TIMES = [...new Set([
            ...Array.from({ length: Math.round(T.end * 120) + 1 }, (_, i) => +(i / 120).toFixed(4)),
            ...leverKeys.map((k) => k.t), ...contacts, ...(T.slaps ?? []), ...(T.soot ?? []), ...(reload ? [...FLASK.pour, FLASK.uncork, FLASK.cork, FLASK.away] : [0.04]),
        ].map((t) => +t.toFixed(4)))].sort((a, b) => a - b);
        const sample = (fn, near, from = 0, to = T.end) => TIMES.filter((t) => t >= from && t <= to).map((t) => {
            const v = fn(t, near);
            near = v.rotation ?? near;
            return { t, ...v };
        });
        const pick = (samples, key) => samples.map((s) => ({ t: s.t, v: s[key] }));
        const channel = (samples, key, tolerance) => thin(pick(samples, key), tolerance);

        function rootFor(gun, arm, item, near) {
            const R = boneMatrix(arm.rotation);
            const local = apply(transpose(R), sub(gun.at, flip(add(RIGHT_ARM, arm.position))));
            return {
                rotation: sub(boneAngles(compose(transpose(R), gun.R), add(near, BIND)), BIND),
                position: sub(flip(local), add(add(sub(RIGHT_ITEM, RIGHT_ARM), item), sub(PIVOT, BIND_ORIGIN))),
            };
        }
        const childFor = (gun, bone, at, R, near) => ({
            rotation: R ? boneAngles(compose(transpose(gun.R), R), near) : [0, 0, 0],
            position: sub(flip(apply(transpose(gun.R), sub(at, gun.at)).map((x, i) => x / gun.scale[i])), sub(MODEL[bone].pivot, PIVOT)),
        });
        const times = (keys, by) => keys.map((k) => ({ ...k, v: k.v.map((x, i) => x * by[i]), ...(k.pre && { pre: k.pre.map((x, i) => x * by[i]) }) }));

        /** Brazo derecho en tercera persona: la mano no suelta la empunadura. */
        const RIGHT_AXES = transpose(frame([0, 1, 0], flip([0, 0, 1])));
        function rightArmFor(gun) {
            const hand = gunPoint(gun, spec.grip);
            const R = compose(frame(sub(flip(RIGHT_ARM), hand), flip([0, 0.5, 1])), RIGHT_AXES);
            const at = sub(hand, apply(R, flip(sub([-6, 12.6, 0], RIGHT_ARM))));
            return { rotation: boneAngles(R, spec.holdRight.rotation), position: sub(flip(at), RIGHT_ARM) };
        }
        const { first, third } = views;
        const [loadRight, workRight] = [rightArmFor(third.load), rightArmFor(third.work)];
        const rightArm = (t) => Object.fromEntries(["rotation", "position"].map((key) => [
            key, mix(spec.holdRight[key], mix(loadRight[key], workRight[key], toWork(t)), up(t)),
        ]));

        function gunBones(view, armAt, item, start) {
            const root = sample((t, near) => rootFor(gunAt(view, t), armAt(t), item, near), start.rotation);
            const bones = {
                [GUN]: { rotation: channel(root, "rotation", 0.25), position: channel(root, "position", 0.03), ...(start.scale && { scale: [{ t: 0, v: start.scale }] }) },
                lever: { rotation: channel(sample((t) => ({ rotation: leverAngle(t) }), [0, 0, 0]), "rotation", 0.5) },
            };
            if (cycle) return { ...bones, ...hidden() };
            if (unjam) {
                // El hollin cae del arma y se queda atras.
                const [from, to] = T.soot;
                const start = gunPoint(gunAt(view, from), T.sootFrom);
                const upright = frame(mul(view.down, -1), view.side);
                const fall = sample((t, near) => childFor(gunAt(view, t), "powder", add(start, mul(view.down, 26 * (t - from) ** 2 + 1)), compose(upright, transpose(frame([0, 1, 0], flip([0, 0, -1])))), near), [0, 0, 0], from, to);
                return { ...bones, ...hidden(), powder: { rotation: channel(fall, "rotation", 1), position: channel(fall, "position", 0.05), scale: times(visible(from, to), [1.7, 0.6, 1.7]) } };
            }
            const flat = view.hold.scale.map((x) => 1 / x);
            const flaskAxes = transpose(frame(flip(FLASK_SPOUT), flip([1, 0, 0])));
            const flask = sample((t, near) => {
                const f = flaskAt(view, t);
                return childFor(gunAt(view, t), "flask", f.at, compose(f.axes, flaskAxes), near);
            }, [0, 0, 0], 0, FLASK.away);
            const ball = sample((t) => childFor(gunAt(view, t), "ball", ballAt(view, t)), [0, 0, 0], contacts[0] - 0.3, lastBall + 0.05);
            // Chorro de polvora: del pitorro al cajon.
            const powder = sample((t, near) => {
                const f = flaskAt(view, t);
                const [from, to] = [add(f.at, mul(transpose(f.axes)[0], 2.4 * view.flaskScale)), portAt(view, t, "powder")];
                const R = compose(frame(sub(from, to), view.side), transpose(frame([0, 1, 0], flip([0, 0, -1]))));
                return { ...childFor(gunAt(view, t), "powder", mix(from, to, 0.5), R, near), stretch: length(sub(from, to)) / 2 };
            }, [0, 0, 0], ...FLASK.pour);
            // Cada bala se ve desde la mano hasta que entra.
            const shown = contacts.flatMap((at, i) => [
                { t: i ? at - 0.55 * T.balls.every : at - 0.3, pre: [0, 0, 0], v: flat },
                { t: at + 0.04, pre: flat, v: [0, 0, 0] },
            ]);
            return {
                ...bones,
                flask: { rotation: channel(flask, "rotation", 0.8), position: channel(flask, "position", 0.05), scale: times(visible(0, FLASK.away - 0.01), flat.map((x) => x * view.flaskScale)) },
                ball: { position: channel(ball, "position", 0.04), scale: [{ t: 0, v: [0, 0, 0] }, ...shown] },
                powder: { rotation: channel(powder, "rotation", 1), position: channel(powder, "position", 0.05), scale: times(visible(...FLASK.pour), [flat[0], powder[powder.length >> 1].stretch, flat[2]]) },
            };
        }

        const fpLeft = sample((t, near) => leftArm(handAt(first, t), first.shoulder, first.back, first.armScale, near), [0, 0, 0]);
        const [enter, leave] = !cycle ? [0.12, T.lower + 0.08] : [T.raise[1], T.lower];
        const tpLeft = sample((t, near) => {
            const arm = leftArm(handAt(third, t), third.shoulder, third.back, third.armScale, near);
            const u = Math.min(smooth(clamp01(t / enter)), 1 - smooth(clamp01((t - leave) / (T.end - leave))));
            return { rotation: mix(spec.holdLeft.rotation, arm.rotation, u), position: mix(spec.holdLeft.position, arm.position, u) };
        }, spec.holdLeft.rotation);
        const tpRight = TIMES.map((t) => ({ t, ...rightArm(t) }));
        const fpRight = TIMES.map((t) => ({ t, ...FP_ARM }));
        const both = (a, b, key, tolerance) => dual(pick(a, key), pick(b, key), tolerance);
        const arms = {
            rightArm: { rotation: both(fpRight, tpRight, "rotation", 0.5), position: both(fpRight, tpRight, "position", 0.06) },
            leftArm: {
                rotation: both(fpLeft, tpLeft, "rotation", 1.2), position: both(fpLeft, tpLeft, "position", 0.12),
                scale: `[${first.armScale.map((x) => `"${FP} ? ${x} : 1"`).join(", ")}]`,
            },
            ...HIDE_OFFHAND,
        };
        const reach = Math.max(...tpLeft.map((s) => length(s.position)));
        console.log(`${name} ${kind}: ${T.end} s, estiron maximo del brazo ${reach.toFixed(1)} px`);
        return {
            [`fpp_${kind}`]: animation(gunBones(first, () => FP_ARM, FP_ARM.item, kind === "reload" ? pose.empty : pose.hold), T.end),
            [`tpp_${kind}`]: animation(gunBones(third, rightArm, [0, 0, 0], pose.tpp), T.end),
            [`arm_${kind}`]: animation(arms, T.end, '\n\t\t\t"override_previous_animation": true,'),
        };
    }

    const hidden = () => Object.fromEntries(PROPS.map((p) => [p, { scale: [{ t: 0, v: [0, 0, 0] }] }]));
    const still = ({ rotation, position, scale }, extra = {}) => `{\n\t\t\t"loop": true,\n\t\t\t"bones": {\n${boneBlock({
        [GUN]: { rotation: [{ v: rotation }], position: [{ v: position }], ...(scale && { scale: [{ v: scale }] }) }, ...hidden(), ...extra,
    })}\n\t\t\t}\n\t\t}`;
    const all = { fpp_hold: still(pose.hold), fpp_empty: still(pose.empty), fpp_aim: still(pose.aim), tpp: still(pose.tpp), ...gesture("reload"), ...gesture("cycle"), ...gesture("unjam") };
    // Atascada: las mismas poses, con la palanca a medias.
    const stuck = { lever: { rotation: [{ v: mul(spec.lever.open, JAMMED) }] } };
    Object.assign(all, { fpp_jammed: still(pose.hold, stuck), tpp_jammed: still(pose.tpp, stuck) });
    for (let n = 1; n < spec.reload.balls.count; n++) Object.assign(all, gesture(`refill${n}`, refill(n)));
    return Object.entries(all).map(([key, body]) => `\t\t"animation.udaw.${name}.${key}": ${body}`);
}

const text = `{\n\t"format_version": "1.8.0",\n\t"animations": {\n${Object.entries(GUNS).flatMap(([n, s]) => build(n, s)).join(",\n")}\n\t}\n}\n`;
// En una linea: con una recarga por cantidad de balas, sangrado ocupa el doble.
writeFileSync(join(RP, "animations/repeaters.animation.json"), `${JSON.stringify(JSON.parse(text))}\n`);
