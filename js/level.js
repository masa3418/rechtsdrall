'use strict';
// ---------------------------------------------------------------------------
// Rechtsdrall – Spielfeld: Levelplan einlesen und prüfen, Wegsuche für den Testspieler
// ---------------------------------------------------------------------------

// Aus dem Plan (LEVELS[i].map) wird das Spielfeld: w × h Felder, tiles[y * w + x] = Feldtyp.
function parseLevel(def) {
  const h = def.map.length, w = def.map[0].length;
  const L = { def, w, h, tiles: new Uint8Array(w * h), start: null, goal: null, spin: def.spin | 0, problems: [] };
  for (let y = 0; y < h; y++) {
    const row = def.map[y];
    if (row.length !== w) L.problems.push(`Reihe ${y} ist ${row.length} statt ${w} Zeichen lang`);
    for (let x = 0; x < w; x++) {
      const ch = row[x] === undefined ? '#' : row[x];
      let t = TILE_CHARS[ch];
      if (t === undefined) { L.problems.push(`unbekanntes Zeichen „${ch}“ in Reihe ${y}, Spalte ${x}`); t = T.WALL; }
      L.tiles[y * w + x] = t;
      if (t === T.START) { if (L.start) L.problems.push('mehr als ein Start'); L.start = { x, y }; }
      if (t === T.GOAL) { if (L.goal) L.problems.push('mehr als ein Ziel'); L.goal = { x, y }; }
      if ((x === 0 || y === 0 || x === w - 1 || y === h - 1) && t !== T.WALL) L.problems.push(`Rand offen in Reihe ${y}, Spalte ${x}`);
    }
  }
  if (!L.start) { L.problems.push('kein Start'); L.start = { x: 1, y: 1 }; }
  if (!L.goal) { L.problems.push('kein Ziel'); L.goal = { x: 1, y: 1 }; }
  return L;
}
// Feldtyp an einer Stelle; außerhalb des Feldes ist Wand
function tileAt(L, x, y) { return x < 0 || y < 0 || x >= L.w || y >= L.h ? T.WALL : L.tiles[y * L.w + x]; }
const isSolid = t => !!TILE[t].solid;
const isDeadly = t => !!TILE[t].deadly;

// Wegsuche (A*) über die Felder, in acht Richtungen, nie über Ecken von Wänden oder tödlichen Feldern. Felder neben Löchern, Glut und
// Wänden kosten mehr – der Weg hält Abstand, wo Platz ist. Drallfelder sind begehbar, aber teuer (der Testspieler meidet sie, wenn es geht).
// from: Startfeld (sonst der Start des Levels). Ergebnis: Liste von Feldmitten [x, y] oder null.
function findPath(L, from) {
  const w = L.w, h = L.h, n = w * h;
  const ok = (x, y) => { const t = tileAt(L, x, y); return !isSolid(t) && !isDeadly(t); };
  const sx = from ? from.x : L.start.x, sy = from ? from.y : L.start.y;
  if (!ok(sx, sy)) return null;
  const cost = new Float32Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!ok(x, y)) continue;
    let c = 1;
    const t = tileAt(L, x, y);
    if (TILE[t].spin) c += 5;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nt = tileAt(L, x + dx, y + dy), diag = dx && dy;
      if (isDeadly(nt)) c += diag ? 1.2 : 2.5;
      else if (isSolid(nt)) c += diag ? 0.15 : 0.4;
    }
    cost[y * w + x] = c;
  }
  const g = new Float32Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), closed = new Uint8Array(n);
  const gi = L.goal.y * w + L.goal.x, si = sy * w + sx;
  const hfun = i => Math.hypot((i % w) - L.goal.x, Math.floor(i / w) - L.goal.y);
  const open = [si]; g[si] = 0;
  while (open.length) {
    let bi = 0;
    for (let k = 1; k < open.length; k++) if (g[open[k]] + hfun(open[k]) < g[open[bi]] + hfun(open[bi])) bi = k;
    const cur = open.splice(bi, 1)[0];
    if (cur === gi) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cx = cur % w, cy = Math.floor(cur / w);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const x = cx + dx, y = cy + dy;
      if (!ok(x, y)) continue;
      if (dx && dy && (!ok(cx + dx, cy) || !ok(cx, cy + dy))) continue;
      const i = y * w + x, ng = g[cur] + cost[i] * (dx && dy ? 1.414 : 1);
      if (ng < g[i]) { g[i] = ng; prev[i] = cur; open.push(i); }
    }
  }
  if (g[gi] === Infinity) return null;
  const path = [];
  for (let i = gi; i >= 0; i = prev[i]) path.push([(i % w) + 0.5, Math.floor(i / w) + 0.5]);
  return path.reverse();
}
