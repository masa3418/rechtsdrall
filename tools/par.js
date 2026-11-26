// Lässt den Testspieler alle Level spielen und nennt Zeiten – Grundlage für die Zeitvorgaben (par) in js/data.js.
// Aufruf: node tools/par.js        Gehört nicht zum Spiel und nicht in den Release.
//   vorsichtig / zügig   Zeit eines Laufs ohne Fehler bei Reisetempo 2,6 bzw. 4 Feldern je Sekunde (– = nicht geschafft)
//   Vorschlag            par = [zügig × 1,3, zügig × 2,2], aufgerundet – drei Sterne verlangen also fast das Tempo des zügigen Testspielers
//   Mensch               60 Läufe mit verzögerter, ungenauer Lenkung: Anteil der Läufe, die im ersten Versuch ins Ziel kommen
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.resolve(__dirname, '..');
globalThis.localStorage = { getItem: k => (k === 'rechtsdrall-lang' ? 'de' : null), setItem() {}, removeItem() {} };
for (const f of ['data', 'level', 'game']) vm.runInThisContext(fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8'), { filename: f + '.js' });
function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const f1 = t => (isFinite(t) ? t.toFixed(1) : '–').padStart(6);
console.log('Level  Name               vorsichtig  zügig   par jetzt   Vorschlag   Mensch');
for (const l of LEVELS) {
  const slow = botRun(l, { speed: 2.6 }), fast = botRun(l, { speed: 4 });
  const rnd = rng(7 + l.index);
  let okN = 0; const N = 60;
  for (let i = 0; i < N; i++) if (botRun(l, { speed: 2.4 + rnd() * 1.4, noise: 0.3 + rnd() * 0.5, lag: 0.06 + rnd() * 0.08, ffErr: rnd() * 0.5 - 0.25, rnd }).ok) okN++;
  const base = fast.ok ? fast.time : slow.time;
  console.log(`${l.id}    ${l.name.padEnd(18)} ${f1(slow.ok ? slow.time : Infinity)}     ${f1(fast.ok ? fast.time : Infinity)}   [${l.par.join(', ')}]`.padEnd(60) +
    `[${Math.ceil(base * 1.3)}, ${Math.ceil(base * 2.2)}]`.padEnd(12) + `${Math.round(okN / N * 100)} %`.padStart(5));
}
