'use strict';
// ---------------------------------------------------------------------------
// Rechtsdrall – Regeln: Lauf (ein Level, viele Versuche), Bewegung der Kugel, Drall, Wände, Felder, Wertung, Fortschritt, Testspieler
// ---------------------------------------------------------------------------

// Der ganze Lauf liegt in S: Spielfeld S.L, Kugel S.ball, Zeit S.t des laufenden Versuchs, Zahl der Versuche S.tries.
let S = null;

// Die Regeln melden Ereignisse über hooks – die Oberfläche hängt Klang und Effekte daran (ui.js). In Tests bleiben sie leer.
const hooks = {
  start() {},            // erster Lenkausschlag eines Versuchs: die Zeit läuft
  kick(x, y, nx, ny, dir, speed) {},   // Stoß an einer Wand: Stelle, Richtung der Wand (Normale), dir = +1 rechts / −1 links / 0 Abprall
  spin(x, y, delta, now) {},           // Drallfeld überrollt
  die(kind, x, y) {},    // Kugel verloren: 'hole' | 'glut'
  retry() {},            // neuer Versuch beginnt
  finish(result) {},     // Ziel erreicht
};

function newBall(L) {
  return { x: L.start.x + 0.5, y: L.start.y + 0.5, px: L.start.x + 0.5, py: L.start.y + 0.5, vx: 0, vy: 0, spin: L.spin,
    eff: 0, dead: null, deadT: 0, tile: L.start.y * L.w + L.start.x, kickT: 0, rot: 0 };
}
// Neuer Lauf in einem Level (def aus LEVELS oder ein eigener Plan)
function newRun(def) {
  const L = parseLevel(def);
  S = { def, L, ball: newBall(L), t: 0, clock: 0, started: false, done: false, tries: 1, result: null, bot: null };
  return S;
}
// Neuer Versuch im selben Level: Kugel zurück an den Start, Zeit auf null
function retry(st) {
  st.ball = newBall(st.L);
  st.t = 0; st.started = false; st.done = false; st.result = null; st.bot = null;
  st.tries++;
  hooks.retry();
}

// Sterne: einer fürs Ziel, je einer für die beiden Zeitvorgaben des Levels (par = [drei Sterne, zwei Sterne])
function starsFor(def, time) {
  const par = def.par || [0, 0];
  return 1 + (time <= par[1] ? 1 : 0) + (time <= par[0] ? 1 : 0);
}

// Ein Rechenschritt (PHYS.dt). inp = { ux, uy }: Lenkausschlag, Länge höchstens 1.
function step(st, inp) {
  const b = st.ball, L = st.L, P = PHYS, dt = P.dt;
  b.px = b.x; b.py = b.y;
  st.clock += dt;
  if (st.done) {            // im Ziel: die Kugel läuft in der Feldmitte aus
    const gx = L.goal.x + 0.5, gy = L.goal.y + 0.5;
    b.vx = (gx - b.x) * 8; b.vy = (gy - b.y) * 8;
    b.x += b.vx * dt; b.y += b.vy * dt; b.eff *= 0.95;
    return;
  }
  if (b.dead) {             // verloren: kurz zusehen, dann neuer Versuch
    b.deadT += dt;
    if (b.dead === 'hole') { const tx = Math.floor(b.x) + 0.5, ty = Math.floor(b.y) + 0.5; b.x += (tx - b.x) * 6 * dt; b.y += (ty - b.y) * 6 * dt; }
    if (b.deadT >= P.deadTime) retry(st);
    return;
  }
  let ux = inp.ux || 0, uy = inp.uy || 0;
  const ul = Math.hypot(ux, uy);
  if (ul > 1) { ux /= ul; uy /= ul; }
  if (!st.started) {
    if (ul < 0.05) return;
    st.started = true; hooks.start();
  }
  st.t += dt;
  if (b.kickT > 0) b.kickT -= dt;

  // Lenken
  b.vx += P.accel * ux * dt; b.vy += P.accel * uy * dt;
  // Drall dreht die Fahrtrichtung – umso schneller, je höher das Tempo
  const v = Math.hypot(b.vx, b.vy);
  b.eff = b.spin * v / P.vRef;
  const w = P.turn * b.eff;
  if (w) {
    const c = Math.cos(w * dt), s = Math.sin(w * dt), vx = b.vx;
    b.vx = vx * c - b.vy * s; b.vy = vx * s + b.vy * c;
  }
  b.rot += (w * 2.5 + (b.spin ? Math.sign(b.spin) * 0.6 : 0)) * dt;    // nur fürs Bild: so schnell dreht sich das Muster der Kugel
  // Rollwiderstand
  const f = Math.exp(-P.friction * dt);
  b.vx *= f; b.vy *= f;
  // Bewegen
  b.x += b.vx * dt; b.y += b.vy * dt;
  collideWalls(st, b);

  // Felder
  const R = P.radius, x0 = Math.floor(b.x - R), x1 = Math.floor(b.x + R), y0 = Math.floor(b.y - R), y1 = Math.floor(b.y + R);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (tileAt(L, x, y) !== T.GLUT) continue;
    const cx = clamp(b.x, x, x + 1), cy = clamp(b.y, y, y + 1);
    if (Math.hypot(b.x - cx, b.y - cy) < R - P.glutTol) return die(st, 'glut');
  }
  const tx = Math.floor(b.x), ty = Math.floor(b.y), ti = ty * L.w + tx, t = tileAt(L, tx, ty);
  if (t === T.HOLE && Math.hypot(b.x - tx - 0.5, b.y - ty - 0.5) < P.holeR) return die(st, 'hole');
  if (ti !== b.tile) {      // neues Feld betreten
    b.tile = ti;
    const d = TILE[t].spin;
    if (d) {
      const now = clamp(b.spin + d, -P.spinMax, P.spinMax);
      if (now !== b.spin) { b.spin = now; hooks.spin(tx + 0.5, ty + 0.5, d, now); }
    }
  }
  if (t === T.GOAL) {
    st.done = true;
    st.result = { time: st.t, tries: st.tries, stars: starsFor(st.def, st.t) };
    hooks.finish(st.result);
  }
}
function die(st, kind) {
  const b = st.ball;
  b.dead = kind; b.deadT = 0; b.vx = 0; b.vy = 0; b.eff = 0;
  hooks.die(kind, b.x, b.y);
}

// Wände: Die Kugel wird aus der Wand geschoben. Trifft sie mit Schwung auf, stößt die Wand sie zur Seite – bei Rechtsdrall aus Sicht
// der Kugel nach rechts (entlang der Wand), bei Linksdrall nach links; ohne Drall prallt sie ab. Wer nur sachte anliegt, gleitet.
function collideWalls(st, b) {
  const L = st.L, P = PHYS, R = P.radius;
  const x0 = Math.floor(b.x - R), x1 = Math.floor(b.x + R), y0 = Math.floor(b.y - R), y1 = Math.floor(b.y + R);
  // die nächste Wand zuerst (sonst bliebe die Kugel beim Gleiten an der Ecke des Nachbarfelds hängen)
  const hits = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!isSolid(tileAt(L, x, y))) continue;
    const cx = clamp(b.x, x, x + 1), cy = clamp(b.y, y, y + 1);
    const d = Math.hypot(b.x - cx, b.y - cy);
    if (d < R) hits.push([d, x, y]);
  }
  if (!hits.length) return;
  hits.sort((a, c) => a[0] - c[0]);
  for (const [, x, y] of hits) {
    const cx = clamp(b.x, x, x + 1), cy = clamp(b.y, y, y + 1);
    let dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy), nx, ny;
    if (d >= R) continue;
    if (d < 1e-6) {         // Mitte in der Wand (kommt praktisch nicht vor): zur nächsten Kante hinaus
      const l = b.x - x, r = x + 1 - b.x, u = b.y - y, o = y + 1 - b.y, m = Math.min(l, r, u, o);
      nx = m === l ? -1 : m === r ? 1 : 0; ny = nx ? 0 : m === u ? -1 : 1;
      b.x = nx < 0 ? x - R : nx > 0 ? x + 1 + R : b.x; b.y = ny < 0 ? y - R : ny > 0 ? y + 1 + R : b.y;
    } else {
      nx = dx / d; ny = dy / d;
      b.x = cx + nx * R; b.y = cy + ny * R;
    }
    const vn = b.vx * nx + b.vy * ny;
    if (vn >= 0) continue;
    if (-vn < P.kickMin || b.kickT > 0) { b.vx -= vn * nx; b.vy -= vn * ny; continue; }   // gleiten
    const sp = Math.hypot(b.vx, b.vy);
    if (b.spin) {
      const sg = b.spin > 0 ? 1 : -1, s = Math.max(sp * P.kickKeep, P.kickSpeed);
      // rechts aus Sicht der Kugel, die auf die Wand blickt (Blick = −n): (n.y, −n.x)
      b.vx = sg * ny * s + nx * P.kickOff; b.vy = -sg * nx * s + ny * P.kickOff;
      hooks.kick(cx, cy, nx, ny, sg, s);
    } else {
      b.vx -= (1 + P.bounce) * vn * nx; b.vy -= (1 + P.bounce) * vn * ny;
      hooks.kick(cx, cy, nx, ny, 0, sp);
    }
    b.kickT = 0.04;
  }
}

// ---------------------------------------------------------------- Fortschritt
// PROG.levels[id] = { best: Bestzeit in s, stars: 1 … 3 }. Ein Level ist frei, wenn das davor geschafft ist.
let PROG = { levels: {} };
// Nur bekannte Level und plausible Zahlen übernehmen (der Browserspeicher ist von außen änderbar)
function sanitizeProgress(o) {
  const out = { levels: {} };
  if (!o || typeof o !== 'object' || !o.levels || typeof o.levels !== 'object') return out;
  for (const l of LEVELS) {
    const e = Object.prototype.hasOwnProperty.call(o.levels, l.id) ? o.levels[l.id] : null;
    if (!e || typeof e !== 'object') continue;
    const best = +e.best, stars = e.stars | 0;
    if (!isFinite(best) || best <= 0 || best > 36000) continue;
    out.levels[l.id] = { best, stars: clamp(stars, 1, 3) };
  }
  return out;
}
function loadProgress() { PROG = sanitizeProgress(store.json('progress')); }
function saveProgress() { store.set('progress', JSON.stringify(PROG)); }
// Ergebnis eintragen; liefert, was neu ist: { record: neue Bestzeit, first: zum ersten Mal geschafft, stars: mehr Sterne als bisher }
function recordResult(def, res) {
  const old = PROG.levels[def.id];
  const out = { record: !old || res.time < old.best - 1e-9, first: !old, stars: !old || res.stars > old.stars };
  PROG.levels[def.id] = { best: old ? Math.min(old.best, res.time) : res.time, stars: old ? Math.max(old.stars, res.stars) : res.stars };
  saveProgress();
  return out;
}
let UNLOCK_ALL = false;   // Einstellung „Alle Level freischalten“ (ui.js)
const levelOpen = i => UNLOCK_ALL || i === 0 || !!PROG.levels[LEVELS[i - 1].id];
const totalStars = () => LEVELS.reduce((n, l) => n + (PROG.levels[l.id] ? PROG.levels[l.id].stars : 0), 0);
// das Level, mit dem „Spielen“ weitermacht: das erste noch nicht geschaffte
const nextOpenLevel = () => LEVELS.find(l => !PROG.levels[l.id]) || LEVELS[LEVELS.length - 1];

const fmtTime = t => {
  const m = Math.floor(t / 60), s = t - m * 60;
  return (m ? m + ':' + (s < 10 ? '0' : '') : '') + s.toFixed(2).replace('.', tt(',', '.'));
};

// ---------------------------------------------------------------- Testspieler
// Lenkt die Kugel wie ein vorsichtiger Mensch den gesuchten Weg (findPath) entlang: zielt auf den nächsten Wegpunkt, hält ein Tempo,
// bei dem sich der Drall noch ausgleichen lässt, und lenkt gegen den Drall vor. Er dient den Tests (jedes Level ist lösbar),
// den Zeitvorgaben (tools/par.js) und der Vorführung im Hauptmenü. o.speed = Reisetempo, o.noise/o.lag = Ungenauigkeit (Messungen).
function botInput(st, o = {}) {
  const b = st.ball, L = st.L, P = PHYS;
  if (b.dead || st.done) return { ux: 0, uy: 0 };
  if (!st.bot) st.bot = { path: findPath(L), i: 0, stuck: 0, lx: b.x, ly: b.y };
  const bot = st.bot;
  if (!bot.path) return { ux: 0, uy: 0 };
  let p = bot.path;
  while (bot.i < p.length - 1 && Math.hypot(p[bot.i][0] - b.x, p[bot.i][1] - b.y) < (o.reach || 0.55)) bot.i++;
  // abgetrieben (z. B. nach einem Wandstoß) oder festgefahren: Weg vom jetzigen Feld aus neu suchen
  const far = Math.hypot(p[bot.i][0] - b.x, p[bot.i][1] - b.y);
  bot.stuck += P.dt;
  if (bot.stuck > 1) { if (Math.hypot(b.x - bot.lx, b.y - bot.ly) < 0.3) bot.replan = true; bot.stuck = 0; bot.lx = b.x; bot.ly = b.y; }
  if ((far > 1.7 || bot.replan) && !bot.fixed) {       // fixed: vorgegebener Weg (Aufnahme fürs README), nicht neu suchen
    const np = findPath(L, { x: Math.floor(b.x), y: Math.floor(b.y) });
    if (np) { bot.path = p = np; bot.i = Math.min(1, np.length - 1); }
    bot.replan = false;
  }
  const tgt = p[bot.i], dx = tgt[0] - b.x, dy = tgt[1] - b.y, d = Math.hypot(dx, dy) || 1;
  // Tempo: bei starkem Drall langsamer, vor einer Ecke des Wegs ebenfalls
  let cap = (o.speed || 2.6) / (1 + 0.35 * Math.max(0, Math.abs(b.spin) - 1));
  if (bot.i < p.length - 1) {
    const nx = p[bot.i + 1][0] - tgt[0], ny = p[bot.i + 1][1] - tgt[1], nl = Math.hypot(nx, ny) || 1;
    const turn = 1 - (dx * nx + dy * ny) / (d * nl);    // 0 = geradeaus, 1 = rechter Winkel
    cap = Math.min(cap, (o.speed || 2.6) * (1 - 0.45 * Math.min(1, turn)) + d * 1.5);
  }
  const vdx = dx / d * cap, vdy = dy / d * cap;
  // gewünschte Beschleunigung: auf das Wunschtempo zu, Drall vorweg ausgleichen (Drall dreht v mit der Rate w)
  const w = P.turn * b.spin * Math.hypot(b.vx, b.vy) / P.vRef * (1 + (o.ffErr || 0));
  let ax = (vdx - b.vx) * 7 + P.friction * b.vx + w * b.vy, ay = (vdy - b.vy) * 7 + P.friction * b.vy - w * b.vx;
  if (o.noise) { bot.n = (bot.n || 0) * 0.97 + (o.rnd() - 0.5) * 0.3; const c = Math.cos(bot.n * o.noise * 6), s = Math.sin(bot.n * o.noise * 6), t = ax; ax = t * c - ay * s; ay = t * s + ay * c; }
  let ux = ax / P.accel, uy = ay / P.accel;
  const ul = Math.hypot(ux, uy);
  if (ul > 1) { ux /= ul; uy /= ul; }
  if (!st.started && ul < 0.06) { ux = dx / d * 0.2; uy = dy / d * 0.2; }
  return { ux, uy };
}
// Ein Level vom Testspieler durchspielen lassen (ohne Bild). Ergebnis: { ok, time, tries, kicks }
function botRun(def, o = {}, maxTime = 90) {
  const save = S, saveHooks = Object.assign({}, hooks);
  let kicks = 0;
  for (const k in hooks) hooks[k] = () => {};
  hooks.kick = () => { kicks++; };
  const st = newRun(def);
  const maxTries = o.maxTries || 1;
  let steps = 0;
  const lag = [];
  while (!st.done && st.tries <= maxTries && steps < maxTime / PHYS.dt) {
    let inp = botInput(st, o);
    if (o.lag) { lag.push(inp); inp = lag.length > o.lag / PHYS.dt ? lag.shift() : { ux: 0, uy: 0 }; }
    step(st, inp); steps++;
  }
  S = save; Object.assign(hooks, saveHooks);
  return { ok: st.done && st.tries === 1, done: st.done, time: st.result ? st.result.time : Infinity, tries: st.tries, kicks };
}
