'use strict';
// ---------------------------------------------------------------------------
// Rechtsdrall – Grafik: alles wird im Code gezeichnet (keine Bilddateien). Spielfeld von oben, Kugel, Effekte.
// ---------------------------------------------------------------------------
// Das ruhende Spielfeld (Boden, Wände, Löcher) wird einmal je Level und Größe auf eine eigene Leinwand gezeichnet (buildBoard),
// je Bild kommen nur die bewegten Dinge dazu (Glut, Drallfelder, Ziel, Kugel, Effekte).

// Aussehen je Welt. ball = Farbe der Kugel, mark = Muster bei Rechts-/Linksdrall/ohne Drall
const THEMES = {
  holz: { bg: ['#4a3426', '#241812'], floor: '#e7cb9c', floor2: '#dfc08d', line: 'rgba(110,70,30,.16)', wall: '#8a5632', wallHi: '#b07a4c', wallLo: '#5a351d',
    wallTop: '#9c6539', shadow: 'rgba(40,20,5,.35)', hole: '#1b100a', holeRim: '#c9a873', text: '#fff6e6', grain: true },
  schiefer: { bg: ['#2b3038', '#14171c'], floor: '#6b7480', floor2: '#626b77', line: 'rgba(20,24,30,.35)', wall: '#c98a4e', wallHi: '#f0b676', wallLo: '#7d4f25',
    wallTop: '#d99a5c', shadow: 'rgba(5,8,12,.45)', hole: '#07090c', holeRim: '#8d97a3', text: '#eef2f6', stone: true },
  neon: { bg: ['#161a35', '#080a16'], floor: '#141a33', floor2: '#171e3a', line: 'rgba(80,120,255,.22)', wall: '#1d2850', wallHi: '#48e6da', wallLo: '#1a8f9c',
    wallTop: '#243262', shadow: 'rgba(0,0,0,.5)', hole: '#000000', holeRim: '#5a6bd8', text: '#e8f0ff', glow: true },
};
const COL = { right: '#e2452f', left: '#2f76e6', none: '#8a8f98', plus: '#d8402f', plusHi: '#ff9c8a', minus: '#2a6ce0', minusHi: '#9cc4ff',
  goal: '#3ddc84', goalHi: '#c9ffe0', glut: '#ff7a1a', glutHi: '#ffe08a', glutBase: '#2a1410' };

const G = { cv: null, ctx: null, W: 0, H: 0, dpr: 1, ts: 32, ox: 0, oy: 0, board: null, boardKey: '', top: 56, theme: THEMES.holz,
  parts: [], fx: [], trail: [], shake: 0, calm: false };
// Von der Wand rings um das Feld ist nur die innere Hälfte zu sehen – so bleibt mehr Platz für das Feld (auf dem Handy 18 % größere Felder)
const EDGE_CUT = 0.5;
let ctx = null;   // aktuelle Zeichenfläche (let: tileIcon leitet sie kurz auf eine kleine Leinwand um)

function gfxInit(canvas) { G.cv = canvas; G.ctx = ctx = canvas.getContext('2d'); gfxResize(); }
function gfxResize() {
  const cv = G.cv; if (!cv) return;
  G.dpr = Math.min(2.5, window.devicePixelRatio || 1);
  const w = cv.clientWidth, h = cv.clientHeight;
  G.W = Math.max(1, Math.round(w * G.dpr)); G.H = Math.max(1, Math.round(h * G.dpr));
  if (cv.width !== G.W || cv.height !== G.H) { cv.width = G.W; cv.height = G.H; }
  G.boardKey = '';
}
// Größe und Lage des Spielfelds: so groß wie möglich unter der Kopfzeile. Im Hochformat (Handy) rückt es nach oben –
// darunter bleibt Platz für den Daumen.
function layoutFor(L) {
  const pad = 10 * G.dpr, top = G.top * G.dpr, cut = EDGE_CUT;
  const aw = G.W - 2 * pad, ah = G.H - top - 2 * pad;
  G.ts = Math.max(8, Math.floor(Math.min(aw / (L.w - 2 * cut), ah / (L.h - 2 * cut))));
  const fw = G.ts * (L.w - 2 * cut), fh = G.ts * (L.h - 2 * cut);
  G.ox = Math.round((G.W - fw) / 2 - cut * G.ts);
  const spare = ah - fh;
  G.oy = Math.round(top + pad + spare * (G.H > G.W * 1.15 ? 0.18 : 0.5) - cut * G.ts);
}
const themeOf = def => THEMES[(WORLDS[def.world] || WORLDS[0]).key] || THEMES.holz;

// kleiner fester Zufall je Feld (für Maserung und Sprenkel – immer gleich)
function hash2(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

// ---------------------------------------------------------------- ruhendes Spielfeld
function buildBoard(L, th) {
  const ts = G.ts, key = L.def.id + ':' + ts + ':' + L.w + 'x' + L.h;
  if (G.boardKey === key && G.board) return;
  G.boardKey = key;
  const bc = G.board || (G.board = document.createElement('canvas'));
  bc.width = ts * L.w; bc.height = ts * L.h;
  const c = bc.getContext('2d');
  drawBoard(c, L, th, ts);
}
function drawBoard(c, L, th, ts) {
  const w = L.w, h = L.h, wall = (x, y) => tileAt(L, x, y) === T.WALL;
  // Boden
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const r = hash2(x, y);
    c.fillStyle = th.grain ? (r < 0.5 ? th.floor : th.floor2) : ((x + y) & 1 ? th.floor : th.floor2);
    c.fillRect(x * ts, y * ts, ts, ts);
    if (th.grain) {           // Maserung: feine Striche längs
      c.strokeStyle = th.line; c.lineWidth = Math.max(1, ts * 0.02);
      for (let k = 0; k < 3; k++) { const yy = y * ts + ts * (0.2 + 0.3 * k + 0.12 * hash2(x * 7 + k, y * 13)); c.beginPath(); c.moveTo(x * ts, yy); c.bezierCurveTo(x * ts + ts * 0.3, yy + ts * 0.05 * (r - 0.5), x * ts + ts * 0.7, yy - ts * 0.05 * (r - 0.5), x * ts + ts, yy); c.stroke(); }
    }
    if (th.stone) {           // Sprenkel im Stein
      for (let k = 0; k < 4; k++) { c.fillStyle = k & 1 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.09)'; c.fillRect(x * ts + ts * hash2(x + k * 31, y), y * ts + ts * hash2(x, y + k * 17), ts * 0.08, ts * 0.06); }
    }
  }
  // Fugen
  c.strokeStyle = th.line; c.lineWidth = Math.max(1, ts * 0.03);
  c.beginPath();
  for (let y = 1; y < h; y++) { c.moveTo(0, y * ts); c.lineTo(w * ts, y * ts); }
  if (!th.grain) for (let x = 1; x < w; x++) { c.moveTo(x * ts, 0); c.lineTo(x * ts, h * ts); }
  else for (let y = 0; y < h; y++) for (let x = 1; x < w; x++) if (hash2(x * 3, y * 5) < 0.4) { c.moveTo(x * ts, y * ts); c.lineTo(x * ts, y * ts + ts); }
  c.stroke();
  // Start: ein blasser Ring
  c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = ts * 0.06; c.setLineDash([ts * 0.14, ts * 0.1]);
  c.beginPath(); c.arc((L.start.x + 0.5) * ts, (L.start.y + 0.5) * ts, ts * 0.38, 0, 7); c.stroke(); c.setLineDash([]);
  // Löcher
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (tileAt(L, x, y) === T.HOLE) drawHole(c, (x + 0.5) * ts, (y + 0.5) * ts, ts, th);
  // Glut: dunkler, rissiger Grund (das Glühen kommt je Bild dazu)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (tileAt(L, x, y) === T.GLUT) {
    c.fillStyle = COL.glutBase; c.fillRect(x * ts, y * ts, ts, ts);
    c.strokeStyle = 'rgba(255,120,30,.55)'; c.lineWidth = Math.max(1, ts * 0.035); c.beginPath();
    for (let k = 0; k < 4; k++) { const a = hash2(x * 5 + k, y * 3) * 6.28, r1 = ts * 0.1, r2 = ts * (0.3 + 0.2 * hash2(x + k, y * 9)); const mx = (x + 0.5) * ts, my = (y + 0.5) * ts;
      c.moveTo(mx + Math.cos(a) * r1, my + Math.sin(a) * r1); c.lineTo(mx + Math.cos(a + 0.4) * r2 * 0.6, my + Math.sin(a + 0.4) * r2 * 0.6); c.lineTo(mx + Math.cos(a) * r2, my + Math.sin(a) * r2); }
    c.stroke();
  }
  // Schatten der Wände auf dem Boden
  c.fillStyle = th.shadow;
  const sx = ts * 0.1, sy = ts * 0.14;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (wall(x, y)) c.fillRect(x * ts + sx, y * ts + sy, ts, ts);
  // Wände: Körper, dann helle Kanten oben/links und dunkle unten/rechts, wo kein Nachbar anschließt
  const e = Math.max(2, Math.round(ts * 0.09));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (wall(x, y)) {
    const px = x * ts, py = y * ts;
    c.fillStyle = th.wall; c.fillRect(px, py, ts, ts);
    c.fillStyle = th.wallTop; c.fillRect(px + e, py + e, ts - 2 * e, ts - 2 * e);
    if (th.grain) { c.strokeStyle = 'rgba(40,20,5,.18)'; c.lineWidth = 1; c.beginPath(); for (let k = 0; k < 2; k++) { const yy = py + ts * (0.3 + 0.35 * k + 0.1 * hash2(x + k, y)); c.moveTo(px, yy); c.lineTo(px + ts, yy); } c.stroke(); }
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (wall(x, y)) {
    const px = x * ts, py = y * ts;
    // angrenzende Wände verschmelzen: Füllung der Deckfläche bis an den Nachbarn
    c.fillStyle = th.wallTop;
    if (wall(x + 1, y)) c.fillRect(px + ts - e, py + e, 2 * e, ts - 2 * e);
    if (wall(x, y + 1)) c.fillRect(px + e, py + ts - e, ts - 2 * e, 2 * e);
    if (wall(x + 1, y) && wall(x, y + 1) && wall(x + 1, y + 1)) c.fillRect(px + ts - e, py + ts - e, 2 * e, 2 * e);
    c.fillStyle = th.wallHi;
    if (!wall(x, y - 1)) c.fillRect(px, py, ts, e);
    if (!wall(x - 1, y)) c.fillRect(px, py, e, ts);
    c.fillStyle = th.wallLo;
    if (!wall(x, y + 1)) c.fillRect(px, py + ts - e, ts, e);
    if (!wall(x + 1, y)) c.fillRect(px + ts - e, py, e, ts);
  }
}
function drawHole(c, mx, my, ts, th) {
  const r = ts * 0.4;
  const g = c.createRadialGradient(mx - r * 0.25, my - r * 0.3, r * 0.1, mx, my, r);
  g.addColorStop(0, '#000'); g.addColorStop(0.75, th.hole); g.addColorStop(1, th.hole);
  c.fillStyle = g; c.beginPath(); c.arc(mx, my, r, 0, 7); c.fill();
  c.strokeStyle = 'rgba(0,0,0,.55)'; c.lineWidth = ts * 0.07; c.beginPath(); c.arc(mx, my, r, Math.PI * 0.9, Math.PI * 1.85); c.stroke();     // Schattenkante oben links
  c.strokeStyle = th.holeRim; c.globalAlpha = 0.8; c.lineWidth = ts * 0.045; c.beginPath(); c.arc(mx, my, r + ts * 0.01, -0.1, Math.PI * 0.75); c.stroke(); c.globalAlpha = 1;   // Lichtkante unten rechts
}

// ---------------------------------------------------------------- bewegte Felder
// Glutfeld: pulsierendes Glühen über dem dunklen Grund
function drawGlut(mx, my, ts, t, ph) {
  const p = 0.6 + 0.4 * Math.sin(t * 3.2 + ph * 6.28);
  const g = ctx.createRadialGradient(mx, my, 0, mx, my, ts * 0.62);
  g.addColorStop(0, `rgba(255,224,138,${0.85 * p})`); g.addColorStop(0.35, `rgba(255,122,26,${0.75 * p})`); g.addColorStop(1, 'rgba(180,30,0,0)');
  ctx.fillStyle = g; ctx.fillRect(mx - ts / 2, my - ts / 2, ts, ts);
  ctx.strokeStyle = `rgba(255,90,20,${0.5 + 0.3 * p})`; ctx.lineWidth = Math.max(1, ts * 0.05); ctx.strokeRect(mx - ts / 2 + ts * 0.03, my - ts / 2 + ts * 0.03, ts * 0.94, ts * 0.94);
}
// Drallfeld (dir +1) und Gegendrallfeld (dir −1): farbige Platte, darauf ein Drehpfeil, der sich in seiner Richtung dreht
function drawSpinTile(mx, my, ts, dir, t) {
  const a = ts * 0.44;
  rr(ctx, mx - a, my - a, 2 * a, 2 * a, ts * 0.14);
  ctx.fillStyle = dir > 0 ? COL.plus : COL.minus; ctx.fill();
  ctx.strokeStyle = dir > 0 ? COL.plusHi : COL.minusHi; ctx.lineWidth = Math.max(1, ts * 0.045); ctx.stroke();
  drawTurnArrow(mx, my, ts * 0.25, dir, t * 2.2 * dir, '#fff', ts * 0.085);
}
// Drehpfeil: zwei Bögen mit Spitze; dir +1 = im Uhrzeigersinn
function drawTurnArrow(mx, my, r, dir, rot, color, lw) {
  ctx.save(); ctx.translate(mx, my); ctx.rotate(rot); ctx.scale(dir, 1);
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round';
  for (let k = 0; k < 2; k++) {
    ctx.rotate(Math.PI);
    ctx.beginPath(); ctx.arc(0, 0, r, 0.35, 2.3); ctx.stroke();
    const ex = Math.cos(2.3) * r, ey = Math.sin(2.3) * r;
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(2.3 + Math.PI / 2);
    ctx.beginPath(); ctx.moveTo(lw * 1.9, 0); ctx.lineTo(-lw * 1.2, -lw * 1.7); ctx.lineTo(-lw * 1.2, lw * 1.7); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}
function drawGoal(mx, my, ts, t) {
  const p = 0.5 + 0.5 * Math.sin(t * 3);
  const g = ctx.createRadialGradient(mx, my, 0, mx, my, ts * 0.6);
  g.addColorStop(0, `rgba(61,220,132,${0.5 + 0.2 * p})`); g.addColorStop(1, 'rgba(61,220,132,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(mx, my, ts * 0.6, 0, 7); ctx.fill();
  ctx.strokeStyle = COL.goal; ctx.lineWidth = ts * 0.07;
  ctx.beginPath(); ctx.arc(mx, my, ts * (0.36 + 0.03 * p), 0, 7); ctx.stroke();
  ctx.strokeStyle = COL.goalHi; ctx.lineWidth = ts * 0.05;
  ctx.beginPath(); ctx.arc(mx, my, ts * 0.2, 0, 7); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(mx, my, ts * 0.07, 0, 7); ctx.fill();
}

// ---------------------------------------------------------------- Kugel
// Weiße Kugel mit farbigem Wirbel: rot = Rechtsdrall, blau = Linksdrall, so viele Arme wie Drallstufen. rot = Drehwinkel des Musters.
function drawBall(mx, my, r, spin, rot, alpha = 1) {
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(0,0,0,.32)'; ctx.beginPath(); ctx.ellipse(mx + r * 0.22, my + r * 0.32, r * 1.02, r * 0.95, 0, 0, 7); ctx.fill();   // Schatten
  const g = ctx.createRadialGradient(mx - r * 0.35, my - r * 0.4, r * 0.08, mx, my, r);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#e9edf2'); g.addColorStop(1, '#9aa3ae');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(mx, my, r, 0, 7); ctx.fill();
  // Wirbel
  const n = Math.abs(spin), col = spin > 0 ? COL.right : spin < 0 ? COL.left : COL.none, dir = spin < 0 ? -1 : 1;
  ctx.save(); ctx.beginPath(); ctx.arc(mx, my, r * 0.96, 0, 7); ctx.clip();
  ctx.translate(mx, my); ctx.rotate(rot); ctx.scale(dir, 1);
  ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineWidth = r * 0.26;
  if (!n) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, r * 0.22, 0, 7); ctx.fill(); }
  for (let k = 0; k < n; k++) {
    ctx.rotate(Math.PI * 2 / n);
    ctx.beginPath();
    for (let i = 0; i <= 10; i++) { const u = i / 10, a = -u * 1.9, rad = r * (0.12 + 0.86 * u); const px = Math.cos(a) * rad, py = Math.sin(a) * rad; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
    ctx.stroke();
  }
  ctx.restore();
  // Glanz und Rand
  const s = ctx.createRadialGradient(mx - r * 0.38, my - r * 0.42, 0, mx - r * 0.38, my - r * 0.42, r * 0.7);
  s.addColorStop(0, 'rgba(255,255,255,.85)'); s.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = s; ctx.beginPath(); ctx.arc(mx, my, r, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(20,24,32,.75)'; ctx.lineWidth = Math.max(1, r * 0.1); ctx.beginPath(); ctx.arc(mx, my, r, 0, 7); ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------- Effekte
function fxClear() { G.parts.length = 0; G.fx.length = 0; G.trail.length = 0; G.shake = 0; }
// Wandstoß: die getroffene Kante leuchtet, Pfeilspitzen laufen in Stoßrichtung die Wand entlang
function fxKick(x, y, nx, ny, dir, speed) {
  G.fx.push({ k: 'kick', x, y, nx, ny, dir, t: 0, life: 0.35 });
  if (!G.calm) G.shake = Math.min(1, G.shake + speed * 0.05);
}
function fxSpin(x, y, delta, now) { G.fx.push({ k: 'text', x, y, t: 0, life: 0.9, text: (delta > 0 ? '+1' : '−1'), color: delta > 0 ? COL.plusHi : COL.minusHi }); G.fx.push({ k: 'ring', x, y, t: 0, life: 0.45, color: delta > 0 ? COL.plus : COL.minus }); }
function fxDie(kind, x, y) {
  if (kind === 'glut') {
    for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, s = 1.5 + Math.random() * 5; G.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5 + Math.random() * 0.5, t: 0, r: 0.04 + Math.random() * 0.07, c: i % 3 ? '#f1f4f8' : COL.glut }); }
    G.fx.push({ k: 'ring', x, y, t: 0, life: 0.4, color: COL.glutHi });
    if (!G.calm) G.shake = 1;
  }
}
function fxFinish(x, y) {
  const cols = [COL.goal, '#ffd166', '#ffffff', COL.minusHi, COL.plusHi];
  for (let i = 0; i < 46; i++) { const a = Math.random() * 6.28, s = 1 + Math.random() * 6; G.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.7 + Math.random() * 0.8, t: 0, r: 0.05 + Math.random() * 0.06, c: cols[i % cols.length] }); }
  G.fx.push({ k: 'ring', x, y, t: 0, life: 0.7, color: COL.goal, big: true });
}

// ---------------------------------------------------------------- ein Bild
// st = Lauf, a = Anteil des angefangenen Rechenschritts (0 … 1, für ruckelfreie Bewegung), dtReal = Zeit seit dem letzten Bild
function render(st, a, dtReal, o = {}) {
  const c = ctx, th = G.theme = themeOf(st.def), L = st.L;
  layoutFor(L);
  buildBoard(L, th);
  const ts = G.ts, t = st.clock;
  // Hintergrund
  const bg = c.createLinearGradient(0, 0, 0, G.H); bg.addColorStop(0, th.bg[0]); bg.addColorStop(1, th.bg[1]);
  c.fillStyle = bg; c.fillRect(0, 0, G.W, G.H);
  c.save();
  if (G.shake > 0.01) { c.translate((Math.random() - 0.5) * G.shake * ts * 0.18, (Math.random() - 0.5) * G.shake * ts * 0.18); G.shake *= Math.exp(-dtReal * 9); } else G.shake = 0;
  c.translate(G.ox, G.oy);
  // Rahmen um das Feld
  const cut = EDGE_CUT * ts, fw = L.w * ts - 2 * cut, fh = L.h * ts - 2 * cut;
  c.fillStyle = 'rgba(0,0,0,.4)'; rr(c, cut - ts * 0.08, cut - ts * 0.02, fw + ts * 0.16, fh + ts * 0.2, ts * 0.22); c.fill();
  rr(c, cut, cut, fw, fh, ts * 0.16); c.clip();
  c.drawImage(G.board, 0, 0);
  // bewegte Felder
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
    const tl = L.tiles[y * L.w + x], mx = (x + 0.5) * ts, my = (y + 0.5) * ts;
    if (tl === T.GLUT) drawGlut(mx, my, ts, t, hash2(x, y));
    else if (tl === T.PLUS) drawSpinTile(mx, my, ts, 1, t);
    else if (tl === T.MINUS) drawSpinTile(mx, my, ts, -1, t);
    else if (tl === T.GOAL) drawGoal(mx, my, ts, t);
  }
  if (th.glow) {            // Neon: leuchtender Saum an den Wandkanten
    c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.16 + 0.05 * Math.sin(t * 2); c.drawImage(G.board, 0, 0); c.restore();
  }
  // Kugel und Spur
  const b = st.ball, bx = lerp(b.px, b.x, a), by = lerp(b.py, b.y, a);
  const tr = G.trail;
  if (!b.dead && !o.noTrail) { tr.push(bx, by); if (tr.length > 44) tr.splice(0, 2); } else if (tr.length) tr.splice(0, 2);
  if (tr.length > 4) {
    const col = b.spin > 0 ? '226,69,47' : b.spin < 0 ? '47,118,230' : '160,165,175';
    c.lineCap = 'round';
    for (let i = 2; i < tr.length; i += 2) { const u = i / tr.length; c.strokeStyle = `rgba(${col},${u * 0.42})`; c.lineWidth = ts * PHYS.radius * 1.3 * u; c.beginPath(); c.moveTo(tr[i - 2] * ts, tr[i - 1] * ts); c.lineTo(tr[i] * ts, tr[i + 1] * ts); c.stroke(); }
  }
  const R = PHYS.radius * ts;
  if (!b.dead) {
    const blink = !st.started && !st.done ? 0.85 + 0.15 * Math.sin(st.clock * 6) : 1;
    drawBall(bx * ts, by * ts, R * (st.done ? Math.max(0.55, 1 - 0.0) : 1), b.spin, b.rot, blink);
  } else if (b.dead === 'hole') {
    const u = Math.min(1, b.deadT / 0.5);
    if (u < 1) drawBall(bx * ts, by * ts, R * (1 - 0.75 * u), b.spin, b.rot + u * 5, 1 - u * 0.8);
  }
  // Effekte
  for (let i = G.fx.length - 1; i >= 0; i--) {
    const f = G.fx[i]; f.t += dtReal; const u = f.t / f.life;
    if (u >= 1) { G.fx.splice(i, 1); continue; }
    if (f.k === 'kick') drawKick(f, u, ts);
    else if (f.k === 'ring') { c.strokeStyle = f.color; c.globalAlpha = 1 - u; c.lineWidth = ts * 0.08 * (1 - u) + 1; c.beginPath(); c.arc(f.x * ts, f.y * ts, ts * (0.3 + (f.big ? 2.2 : 0.8) * u), 0, 7); c.stroke(); c.globalAlpha = 1; }
    else if (f.k === 'text') { c.globalAlpha = 1 - u * u; c.fillStyle = f.color; c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = ts * 0.08; c.font = `800 ${Math.round(ts * 0.55)}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; const yy = f.y * ts - ts * (0.3 + 0.8 * u); c.strokeText(f.text, f.x * ts, yy); c.fillText(f.text, f.x * ts, yy); c.globalAlpha = 1; }
  }
  for (let i = G.parts.length - 1; i >= 0; i--) {
    const p = G.parts[i]; p.t += dtReal;
    if (p.t >= p.life) { G.parts.splice(i, 1); continue; }
    p.x += p.vx * dtReal; p.y += p.vy * dtReal; p.vx *= Math.exp(-3 * dtReal); p.vy *= Math.exp(-3 * dtReal);
    c.globalAlpha = 1 - p.t / p.life; c.fillStyle = p.c; c.beginPath(); c.arc(p.x * ts, p.y * ts, p.r * ts, 0, 7); c.fill();
  }
  c.globalAlpha = 1;
  c.restore();
}
function drawKick(f, u, ts) {
  const c = ctx, tx = f.dir ? f.dir * f.ny : 0, ty = f.dir ? -f.dir * f.nx : 0;     // Stoßrichtung entlang der Wand
  const col = f.dir > 0 ? COL.right : f.dir < 0 ? COL.left : '#ffffff';
  c.save(); c.globalAlpha = 1 - u; c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = ts * 0.09;
  if (!f.dir) { c.beginPath(); c.arc(f.x * ts, f.y * ts, ts * (0.15 + 0.5 * u), 0, 7); c.stroke(); c.restore(); return; }
  for (let k = 0; k < 3; k++) {
    const d = (0.25 + k * 0.32 + u * 0.9) * ts, px = f.x * ts + tx * d + f.nx * ts * 0.12, py = f.y * ts + ty * d + f.ny * ts * 0.12, s = ts * 0.14;
    c.globalAlpha = (1 - u) * (1 - k * 0.25);
    c.beginPath(); c.moveTo(px - tx * s + f.nx * s, py - ty * s + f.ny * s); c.lineTo(px, py); c.lineTo(px - tx * s - f.nx * s, py - ty * s - f.ny * s); c.stroke();
  }
  c.restore();
}

// Steuerkreis unter dem Finger (Bildschirmkoordinaten in CSS-Pixeln)
function drawStick(s) {
  if (!s) return;
  const c = ctx, d = G.dpr;
  c.save(); c.lineWidth = 2 * d;
  c.strokeStyle = 'rgba(255,255,255,.35)'; c.fillStyle = 'rgba(255,255,255,.07)';
  c.beginPath(); c.arc(s.x0 * d, s.y0 * d, s.r * d, 0, 7); c.fill(); c.stroke();
  c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.arc(s.x * d, s.y * d, s.r * 0.36 * d, 0, 7); c.fill();
  c.restore();
}

// ---------------------------------------------------------------- Bilder für Anleitung und Neuheiten-Karten
// Zeichnet ein Feld (Typ aus T oder 'ball') auf eine kleine Leinwand – mit denselben Funktionen wie auf dem Spielfeld.
function tileIcon(canvas, kind, th = THEMES.holz, t = 0.6) {
  const size = canvas.width, keep = ctx;
  ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  const ts = size, m = size / 2;
  const mini = { def: { id: 'icon' }, w: 1, h: 1, tiles: new Uint8Array([kind === T.WALL ? T.WALL : T.FLOOR]), start: { x: -9, y: -9 }, goal: { x: -9, y: -9 } };
  drawBoard(ctx, mini, th, ts);
  if (kind === T.HOLE) drawHole(ctx, m, m, ts, th);
  else if (kind === T.GLUT) { ctx.fillStyle = COL.glutBase; ctx.fillRect(0, 0, ts, ts); drawGlut(m, m, ts, t, 0.2); }
  else if (kind === T.PLUS) drawSpinTile(m, m, ts, 1, t);
  else if (kind === T.MINUS) drawSpinTile(m, m, ts, -1, t);
  else if (kind === T.GOAL) drawGoal(m, m, ts, t);
  else if (kind === 'ball') drawBall(m, m, ts * 0.3, 1, t);
  else if (kind === 'ball2') drawBall(m, m, ts * 0.3, -2, t);
  ctx = keep;
}
