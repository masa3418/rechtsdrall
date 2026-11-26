// Automatische Prüfung der Spielregeln – ohne Browser, ohne Abhängigkeiten.
// Aufruf: node tools/test.js            (alle Tests; Ende mit Fehlercode, wenn etwas nicht stimmt)
//         node tools/test.js wand       (nur Tests, deren Name den Teil enthält)
// Lädt data.js, level.js, game.js. Neue Regel, neuer Feldtyp oder behobener Fehler → hier einen Test ergänzen.
// Gehört nicht zum Spiel und nicht in den Release.
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.resolve(__dirname, '..');
const mem = new Map([['rechtsdrall-lang', 'de']]);
globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => { mem.set(k, String(v)); }, removeItem: k => { mem.delete(k); } };
for (const f of ['data', 'level', 'game']) vm.runInThisContext(fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8'), { filename: f + '.js' });

const only = (process.argv[2] || '').toLowerCase();
let passed = 0, failed = 0;
const fails = [];
function ok(cond, what) { if (!cond) throw new Error(what); }
function eq(got, want, what) { const a = JSON.stringify(got), b = JSON.stringify(want); if (a !== b) throw new Error(`${what}: erwartet ${b}, bekommen ${a}`); }
function test(name, fn) {
  if (only && !name.toLowerCase().includes(only)) return;
  try { fn(); passed++; console.log('  ok   ' + name); } catch (e) { failed++; fails.push(name + ' – ' + e.message); console.log('  FEHLER ' + name + '\n         ' + e.message); }
}

// ------------------------------------------------------------------ Hilfen
// Lauf auf einem eigenen Plan; die Kugel steht auf S. roll(st, s, ux, uy) rechnet s Sekunden mit festem Lenkausschlag.
const ROOM = ['#########', '#.......#', '#.......#', '#.......#', '#...S...#', '#.......#', '#.......#', '#.......#', '#########'];
function run(map = ROOM, spin = 1, par = [5, 9]) { const st = newRun({ id: 'test', name: 'Test', world: 0, spin, par, map }); st.started = true; return st; }
function roll(st, sec, ux = 0, uy = 0) { for (let i = 0; i < Math.round(sec / PHYS.dt); i++) step(st, { ux, uy }); return st; }
const events = [];
for (const k in hooks) hooks[k] = (...a) => { events.push([k, ...a]); };
const count = k => events.filter(e => e[0] === k).length;

// ------------------------------------------------------------------ Aufbau
test('Aufbau: index.html, sw.js und der Ordner js/ nennen dieselben Skripte', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const inHtml = [...html.matchAll(/<script src="(js\/[\w.-]+)"><\/script>/g)].map(m => m[1]);
  const inSw = [...sw.match(/const CORE = \[([\s\S]*?)\];/)[1].matchAll(/'(js\/[\w.-]+)'/g)].map(m => m[1]);
  const inDir = fs.readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js')).map(f => 'js/' + f).sort();
  eq(inHtml.slice().sort(), inDir, 'Skripte in index.html');
  eq(inSw.slice().sort(), inDir, 'Skripte in sw.js');
  eq(inHtml[0], 'js/data.js', 'data.js zuerst'); eq(inHtml[inHtml.length - 1], 'js/ui.js', 'ui.js zuletzt');
});
test('Aufbau: der Klangtest nennt jeden Ton aus sfx.js', () => {
  const sfx = fs.readFileSync(path.join(root, 'js', 'sfx.js'), 'utf8'), ui = fs.readFileSync(path.join(root, 'js', 'ui.js'), 'utf8');
  const made = [...sfx.match(/const SOUNDS = \{([\s\S]*?)\n  \};/)[1].matchAll(/^\s{4}(\w+)\(/gm)].map(m => m[1]).sort();
  const shown = [...new Set([...ui.match(/const SOUND_TEST = \[([\s\S]*?)\n\];/)[1].matchAll(/^\s*\['(\w+)'/gm)].map(m => m[1]))].sort();
  ok(made.length >= 10, 'Töne in sfx.js gefunden');
  eq(shown, made, 'Töne im Klangtest');
});
test('Level: alle Pläne sind gültig (Rand zu, ein Start, ein Ziel, Weg vorhanden)', () => {
  ok(LEVELS.length >= 15, 'mindestens 15 Level');
  const ids = new Set();
  for (const l of LEVELS) {
    ok(!ids.has(l.id), 'doppelte Kennung ' + l.id); ids.add(l.id);
    const L = parseLevel(l);
    eq(L.problems, [], 'Level ' + l.id);
    ok(findPath(L), `Level ${l.id}: kein Weg vom Start zum Ziel`);
    ok(WORLDS[l.world], `Level ${l.id}: Welt fehlt`);
    ok(l.par && l.par[0] > 0 && l.par[0] < l.par[1], `Level ${l.id}: Zeitvorgaben`);
    for (const k of l.intro || []) ok(FEATURES[k], `Level ${l.id}: Neuheit ${k} unbekannt`);
  }
  for (const k of FEATURE_ORDER) ok(FEATURES[k], 'Neuheit ' + k);
});
test('Level: kaputter Plan wird gemeldet', () => {
  ok(parseLevel({ map: ['###', '#S.', '###'], spin: 1 }).problems.length >= 2, 'offener Rand und fehlendes Ziel');
  ok(parseLevel({ map: ['####', '#S?Z', '####'], spin: 1 }).problems.some(p => p.includes('unbekannt')), 'unbekanntes Zeichen');
});

// ------------------------------------------------------------------ Drall
// Kugel rollt mit Tempo v nach oben, niemand lenkt: wohin ist sie nach kurzer Zeit abgewichen?
function drift(spin, v, sec = 0.25) { const st = run(ROOM, spin); st.ball.vy = -v; roll(st, sec); return st.ball.x - 4.5; }
test('Drall: Rechtsdrall zieht nach rechts, Linksdrall nach links, ohne Drall geradeaus', () => {
  ok(drift(1, 4) > 0.05, 'Rechtsdrall: nach rechts'); ok(drift(-1, 4) < -0.05, 'Linksdrall: nach links');
  ok(Math.abs(drift(0, 4)) < 1e-9, 'ohne Drall: gerade');
  ok(Math.abs(drift(1, 4) + drift(-1, 4)) < 1e-9, 'links und rechts spiegelbildlich');
  ok(drift(2, 4) > drift(1, 4) * 1.6, 'Drall 2 zieht deutlich stärker als Drall 1');
});
test('Drall: je schneller, desto stärker – aus Sicht der Kugel immer nach rechts', () => {
  // Abweichung je gerollter Strecke: bei doppeltem Tempo in der halben Zeit (gleiche Strecke) mehr als bei einfachem
  const slow = drift(1, 2, 0.3), fast = drift(1, 4, 0.15);
  ok(fast > slow * 1.3, `schnell ${fast.toFixed(3)} gegen langsam ${slow.toFixed(3)}`);
  // nach rechts rollend biegt sie nach unten ab, nach unten rollend nach links
  let st = run(); st.ball.vx = 4; roll(st, 0.2); ok(st.ball.y > 4.55, 'rechts → unten');
  st = run(); st.ball.vy = 4; roll(st, 0.2); ok(st.ball.x < 4.45, 'unten → links');
});
test('Drall: Gegenlenken hält die Kugel gerade – bis das Tempo zu hoch wird', () => {
  // Bei Bezugstempo reicht die Lenkkraft für Drall 1 (Querkraft = turn · v² / vRef), bei Höchsttempo und Drall 3 nicht mehr
  const need = (spin, v) => PHYS.turn * spin * v * v / PHYS.vRef;
  ok(need(1, PHYS.vRef) < PHYS.accel * 0.5, 'Drall 1 bei Bezugstempo: gut zu halten');
  ok(need(3, PHYS.accel / PHYS.friction) > PHYS.accel, 'Drall 3 bei Höchsttempo: nicht zu halten');
});

// ------------------------------------------------------------------ Wände
// Kugel rollt aus der Mitte mit Tempo 4 in eine Richtung, bis sie die Wand trifft; Ergebnis: Fahrtrichtung direkt danach
function hitWall(spin, vx, vy) {
  events.length = 0;
  const st = run(ROOM, 0); st.ball.vx = vx; st.ball.vy = vy;
  const near = b => Math.min(b.x - 1, 8 - b.x, b.y - 1, 8 - b.y) < PHYS.radius + 0.06;
  for (let i = 0; i < 600 && !count('kick'); i++) {
    const b = st.ball;
    if (near(b)) b.spin = spin; else { b.vx = vx; b.vy = vy; }     // ohne Drall und Reibung bis kurz vor die Wand, dann zählt der Drall
    step(st, {});
  }
  ok(count('kick') === 1, 'Wand getroffen');
  return [Math.round(st.ball.vx), Math.round(st.ball.vy)];
}
test('Wand: stößt nach rechts aus Sicht der Kugel (oben → rechts, rechts → unten, unten → links, links → oben)', () => {
  const s = Math.round(4 * PHYS.kickKeep);
  eq(hitWall(1, 0, -4), [s, 0], 'nach oben gerollt'); eq(hitWall(1, 4, 0), [0, s], 'nach rechts gerollt');
  eq(hitWall(1, 0, 4), [-s, 0], 'nach unten gerollt'); eq(hitWall(1, -4, 0), [0, -s], 'nach links gerollt');
});
test('Wand: bei Linksdrall stößt sie nach links, ohne Drall prallt die Kugel zurück', () => {
  const s = Math.round(4 * PHYS.kickKeep);
  eq(hitWall(-1, 0, -4), [-s, 0], 'Linksdrall, nach oben gerollt'); eq(hitWall(-2, 4, 0), [0, -s], 'Linksdrall, nach rechts gerollt');
  const back = hitWall(0, 0, -4); ok(back[0] === 0 && back[1] > 0, 'ohne Drall: zurück nach unten');
});
test('Wand: ein sanfter Kontakt stößt nicht, und die Kugel bleibt nie in der Wand', () => {
  events.length = 0;
  let st = run(ROOM, 1); st.ball.x = 1.5; st.ball.y = 1 + PHYS.radius + 0.001; st.ball.vx = 2; st.ball.vy = -0.2; roll(st, 0.05);
  eq(count('kick'), 0, 'kein Stoß beim Anliegen');
  st = run(ROOM, 1);
  const rnd = (() => { let a = 5; return () => (a = (a * 16807) % 2147483647) / 2147483647; })();
  for (let i = 0; i < 4000; i++) { step(st, { ux: rnd() * 2 - 1, uy: rnd() * 2 - 1 }); if (i % 40 === 0) { st.ball.vx = (rnd() - 0.5) * 14; st.ball.vy = (rnd() - 0.5) * 14; }
    const b = st.ball; ok(b.x > 1 + PHYS.radius - 1e-6 && b.x < 8 - PHYS.radius + 1e-6 && b.y > 1 + PHYS.radius - 1e-6 && b.y < 8 - PHYS.radius + 1e-6, `Kugel in der Wand bei Schritt ${i}`); }
});
test('Tempo: Höchsttempo = accel / friction', () => {
  const st = run(['#' .repeat(40), '#S' + '.'.repeat(37) + '#', '#'.repeat(40)], 0); roll(st, 3, 1, 0);
  const v = Math.hypot(st.ball.vx, st.ball.vy), top = PHYS.accel / PHYS.friction;
  ok(Math.abs(v - top) < 0.15, `Tempo ${v.toFixed(2)} statt ${top}`);
});

// ------------------------------------------------------------------ Felder
test('Loch: schluckt die Kugel, wenn ihre Mitte hineinrollt – am Rand vorbei geht es gut', () => {
  events.length = 0;
  let st = run(['#######', '#S.o..#', '#######'], 0); roll(st, 0.8, 1, 0);
  eq(st.ball.dead, 'hole', 'mitten hinein'); eq(count('die'), 1, 'Meldung');
  st = run(['#######', '#.....#', '#S.o..#', '#.....#', '#######'], 0); st.ball.y = 2.5 - PHYS.holeR - 0.05; st.ball.vx = 3; roll(st, 0.6);
  eq(st.ball.dead, null, 'am Rand vorbei');
});
test('Glutfeld: zerstört die Kugel bei Berührung, ein Feld Abstand ist sicher', () => {
  let st = run(['#######', '#S.x..#', '#######'], 0); roll(st, 0.6, 1, 0);
  eq(st.ball.dead, 'glut', 'berührt'); ok(st.ball.x < 3, 'schon an der Kante, nicht erst in der Mitte');
  st = run(['#######', '#..x..#', '#S....#', '#.....#', '#######'], 0); st.ball.y = 3.5; st.ball.vx = 3; roll(st, 0.6);
  eq(st.ball.dead, null, 'mit Abstand vorbei');
});
test('Neuer Versuch: nach dem Verlust zurück an den Start, Zeit null, Drall wie am Anfang', () => {
  events.length = 0;
  const st = run(['#######', '#.....#', '#S+.o.#', '#.....#', '#######'], 1); st.ball.vx = 3; roll(st, 0.3);
  eq(st.ball.spin, 2, 'Drallfeld überrollt'); st.ball.x = 3.9; st.ball.y = 2.5; st.ball.vx = 3; st.ball.vy = 0; roll(st, 0.3);
  eq(st.ball.dead, 'hole', 'verloren'); roll(st, PHYS.deadTime + 0.05);
  eq([st.tries, st.t, st.started, st.ball.spin, st.ball.dead, st.ball.x], [2, 0, false, 1, null, 1.5], 'neuer Versuch');
  eq(count('retry'), 1, 'Meldung');
  roll(st, 0.2); eq(st.t, 0, 'Zeit läuft erst mit dem ersten Lenken');
});
test('Drallfelder: + erhöht, − senkt um eine Stufe je Feld, höchstens ±3, unter null Linksdrall', () => {
  events.length = 0;
  let st = run(['#########', '#S+++++.#', '#########'], 0); roll(st, 2.5, 0.5, 0);
  eq(st.ball.spin, 3, 'fünf Drallfelder: bei 3 ist Schluss'); eq(count('spin'), 3, 'drei Änderungen');
  st = run(['#########', '#S--....#', '#########'], 1); roll(st, 2.5, 0.5, 0);
  eq(st.ball.spin, -1, 'zwei Gegendrallfelder: von +1 auf −1');
  st = run(['#########', '#.......#', '#S+.....#', '#.......#', '#########'], 1); st.ball.vx = 1.6; roll(st, 0.6); const s1 = st.ball.spin; ok(Math.floor(st.ball.x) === 2, 'liegt auf dem Feld'); roll(st, 0.2);
  eq([s1, st.ball.spin], [2, 2], 'ein Feld zählt beim Hineinrollen einmal, nicht je Schritt');
});

// ------------------------------------------------------------------ Ziel, Wertung, Fortschritt
test('Ziel: Zeit bleibt stehen, Sterne nach den Zeitvorgaben', () => {
  events.length = 0;
  const st = run(['######', '#S.Z.#', '######'], 0, [1, 2]); roll(st, 1.5, 0.4, 0);
  ok(st.done && st.result, 'im Ziel'); eq(count('finish'), 1, 'Meldung');
  const t = st.result.time; roll(st, 0.5); eq(st.result.time, t, 'Zeit steht'); eq(st.t, t, 'Uhr steht');
  eq([starsFor({ par: [5, 9] }, 4.9), starsFor({ par: [5, 9] }, 5), starsFor({ par: [5, 9] }, 7), starsFor({ par: [5, 9] }, 9.01)], [3, 3, 2, 1], 'Sterne');
});
test('Fortschritt: Bestzeit und Sterne bleiben, das nächste Level wird frei', () => {
  PROG = { levels: {} };
  eq([levelOpen(0), levelOpen(1)], [true, false], 'am Anfang nur das erste Level');
  eq(recordResult(LEVELS[0], { time: 8, stars: 2 }), { record: true, first: true, stars: true }, 'erstes Ergebnis');
  eq(recordResult(LEVELS[0], { time: 9, stars: 1 }), { record: false, first: false, stars: false }, 'schlechter');
  eq(recordResult(LEVELS[0], { time: 4, stars: 3 }), { record: true, first: false, stars: true }, 'besser');
  eq(PROG.levels[LEVELS[0].id], { best: 4, stars: 3 }, 'gespeichert'); eq(levelOpen(1), true, 'zweites Level frei');
  eq(totalStars(), 3, 'Sterne gesamt'); eq(nextOpenLevel().id, LEVELS[1].id, 'weiter mit dem zweiten');
  loadProgress(); eq(PROG.levels[LEVELS[0].id], { best: 4, stars: 3 }, 'aus dem Speicher gelesen');
});
test('Fortschritt: kaputte oder fremde Daten im Speicher werden verworfen', () => {
  for (const junk of [null, 5, 'x', [], { levels: 7 }, { levels: { '1-1': null } }, { levels: { '1-1': { best: 'abc', stars: 3 } } }, { levels: { '1-1': { best: -2, stars: 3 } } }, { levels: { 'constructor': { best: 3, stars: 3 }, '__proto__': { best: 3, stars: 3 } } }])
    eq(sanitizeProgress(junk), { levels: {} }, 'verworfen: ' + JSON.stringify(junk));
  eq(sanitizeProgress({ levels: { '1-1': { best: 3.5, stars: 99, x: '<b>' }, 'nix': { best: 1, stars: 1 } } }), { levels: { '1-1': { best: 3.5, stars: 3 } } }, 'bereinigt');
  mem.set('rechtsdrall-progress', '{kaputt'); loadProgress(); eq(PROG, { levels: {} }, 'kein gültiges JSON');
});
test('Zeitanzeige', () => { eq([fmtTime(0), fmtTime(7.256), fmtTime(65.5)], ['0,00', '7,26', '1:05,50'], 'Format'); });

// ------------------------------------------------------------------ Testspieler: jedes Level ist lösbar
test('Testspieler: schafft jedes Level im ersten Versuch – vorsichtig und zügig, zügig in der Drei-Sterne-Zeit', () => {
  for (const l of LEVELS) {
    const slow = botRun(l, { speed: 2.6 }), fast = botRun(l, { speed: 4 });
    ok(slow.ok, `Level ${l.id} vorsichtig: nicht geschafft`); ok(fast.ok, `Level ${l.id} zügig: nicht geschafft`);
    ok(fast.time <= l.par[0], `Level ${l.id}: zügig ${fast.time.toFixed(1)} s, drei Sterne erst unter ${l.par[0]} s`);
    ok(slow.time <= l.par[1], `Level ${l.id}: vorsichtig ${slow.time.toFixed(1)} s, zwei Sterne erst unter ${l.par[1]} s`);
  }
});
test('Lauf: gleiche Eingaben, gleicher Verlauf', () => {
  const a = botRun(LEVELS[3], { speed: 3 }), b = botRun(LEVELS[3], { speed: 3 });
  eq(a, b, 'zwei Läufe');
});

console.log(`\n${passed} bestanden, ${failed} fehlgeschlagen`);
if (failed) { console.log(fails.map(f => '  - ' + f).join('\n')); process.exit(1); }
