// Nimmt das bewegte Bild fürs README auf: docs/rechtsdrall.gif – drei Level nebeneinander, je eines aus jeder Welt.
// Aufruf: node tools/readme-gif.js        Braucht Playwright (mit Chromium) und ffmpeg; gehört nicht zum Spiel und nicht in den Release.
// Nach Änderungen an Regeln, Leveln oder Aussehen neu erzeugen – das Skript bricht ab, wenn eine Szene nicht mehr wie geplant verläuft.
//
// Aufnahme Bild für Bild, ohne Bildschirmaufnahme: Die Seite wird aus der Datei geöffnet, ihre eigene Spielschleife angehalten, dann
// je Bild sechs Rechenschritte (20 Bilder je Sekunde) und ein Foto der Leinwand. Weil die Regeln in festen Schritten rechnen,
// verläuft jede Aufnahme gleich. Die Bildfolgen setzt ffmpeg nebeneinander und rechnet sie auf 128 Farben herunter.
//
// Die Szenen:
//   links   1-5 Spirale     Eingabefolge, die vier Wandstöße nutzt (gesucht per Zufallssuche: schnellster Lauf mit vier Stößen)
//   Mitte   2-5 Schmiede    erster Versuch endet an der Glut, der zweite kommt an (Testspieler)
//   rechts  3-2 Wechselbad  Testspieler auf vorgegebenem Weg durch zwei Gegendrallfelder: aus Rechts- wird Linksdrall
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..'), out = path.join(root, 'docs', 'rechtsdrall.gif');
const FPS = 20, STEPS = 6, PANEL_W = 272, PANEL_H = 370, GAP = 4, HOLD = 1.6;
// Größe der Datei (gemessen an derselben Aufnahme, 840 × 378): 20 Bilder/s, 256 Farben, gekörnt 4,1 MB · ohne Körnung 3,7 MB ·
// 16,7 Bilder/s ohne Körnung 3,2 MB · dazu 128 Farben 2,5 MB (gewählt; kaum sichtbarer Unterschied) · 12,5 Bilder/s 2,2 MB (ruckelt).
// Was die Datei schwer macht, ist das Glühen der Glut und das Leuchten der Neon-Wände: Sie ändern sich in jedem Bild.
const GIF_FPS = '50/3';

// Richtungen der Eingabefolge: 0 = nichts, dann im Uhrzeigersinn ab „oben“
const SPIRALE = [[1, 0.203], [8, 0.1], [8, 0.237], [2, 0.144], [8, 0.408], [8, 0.226], [1, 0.1], [8, 0.1], [7, 0.152], [1, 0.369], [8, 0.175], [1, 0.182],
  [2, 0.436], [2, 0.242], [3, 0.283], [3, 0.1], [4, 0.1], [3, 0.1], [5, 0.106], [4, 0.537], [6, 0.376], [8, 0.464]];
const WEG_RECHTS = [[5, 13], [6, 12], [7, 12], [8, 11], [8, 10], [8, 9], [8, 8], [8, 7], [8, 6], [8, 5], [8, 4], [8, 3], [7, 2], [6, 2], [5, 2], [4, 2], [3, 2], [2, 2], [1, 1]];
// delay: so lange liegt die Kugel am Start, bevor es losgeht; expect: so muss die Szene enden (sonst Abbruch)
const SCENES = [
  { name: 'spirale', level: '1-5', delay: 0.6, kind: 'script', data: SPIRALE, expect: { tries: 1, kicks: 4 } },
  { name: 'schmiede', level: '2-5', delay: 0.6, kind: 'fail', data: { until: 1.6, speed: 3.6 }, expect: { tries: 2 } },
  { name: 'wechselbad', level: '3-2', delay: 1.3, kind: 'path', data: { path: WEG_RECHTS, speed: 3.4 }, expect: { tries: 1, spin: -1 } },
];

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rechtsdrall-gif-'));
  const br = await chromium.launch();
  const done = [];
  for (const sc of SCENES) {
    const page = await (await br.newContext({ viewport: { width: PANEL_W, height: PANEL_H }, deviceScaleFactor: 2, locale: 'de-DE' })).newPage();
    page.on('pageerror', e => { throw e; });
    await page.goto('file://' + path.join(root, 'index.html'));
    await page.addStyleTag({ content: '.screen, #hud, #hint { display: none !important; }' });
    await page.evaluate(() => { window.requestAnimationFrame = () => 0; });      // die Spielschleife der Seite anhalten
    await page.waitForTimeout(150);
    await page.evaluate(({ sc, STEPS }) => {
      const DIRS = [[0, 0], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
      G.top = 0; G.calm = false; gfxResize();
      newRun(levelById(sc.level)); fxClear();
      let kicks = 0, k = 0;
      const seg = { i: 0, left: sc.kind === 'script' ? sc.data[0][1] : 0 };
      hooks.kick = (...a) => { kicks++; fxKick(...a); };
      hooks.finish = () => fxFinish(S.L.goal.x + 0.5, S.L.goal.y + 0.5);            // kein Ergebnisfenster
      const wait = Math.round(sc.delay / PHYS.dt);
      const ctl = {
        // genau so gerechnet wie bei der Suche (Restzeit je Abschnitt herunterzählen): Ein Rechenschritt Versatz genügt, und die
        // Kugel trifft die Wand anders – der Lauf verliefe ganz anders
        script() { while (seg.left <= 0 && seg.i < sc.data.length - 1) { seg.i++; seg.left = sc.data[seg.i][1]; } seg.left -= PHYS.dt; const d = DIRS[sc.data[seg.i][0]]; return { ux: d[0], uy: d[1] }; },
        fail() { return S.tries === 1 && S.t >= sc.data.until ? { ux: 1, uy: 0 } : botInput(S, { speed: sc.data.speed }); },
        path() { if (!S.bot) S.bot = { path: sc.data.path.map(([x, y]) => [x + 0.5, y + 0.5]), i: 0, stuck: 0, lx: S.ball.x, ly: S.ball.y, fixed: true }; return botInput(S, { speed: sc.data.speed }); },
      }[sc.kind];
      window.__frame = () => {
        for (let i = 0; i < STEPS; i++) { step(S, k < wait ? { ux: 0, uy: 0 } : ctl(k - wait)); k++; }
        render(S, 1, STEPS * PHYS.dt);
        return { done: S.done, tries: S.tries, kicks, spin: S.ball.spin, t: S.t };
      };
    }, { sc, STEPS });
    done.push({ sc, page, frames: 0, end: null });
  }
  // alle Szenen gleich lang: bis die letzte im Ziel ist, dann noch HOLD Sekunden
  let n = 0, last = Infinity;
  for (; n < last && n < FPS * 16; n++) {
    for (const d of done) {
      const r = await d.page.evaluate(() => __frame());
      if (r.done && !d.end) d.end = { frame: n, ...r };
      await d.page.locator('#cv').screenshot({ path: path.join(tmp, `${d.sc.name}-${String(n).padStart(4, '0')}.png`) });
    }
    if (last === Infinity && done.every(d => d.end)) last = n + Math.round(HOLD * FPS);
  }
  await br.close();
  const fail = msg => { fs.rmSync(tmp, { recursive: true, force: true }); throw new Error(msg); };
  for (const d of done) {
    if (!d.end) fail(`Szene ${d.sc.name}: kommt nicht ins Ziel`);
    for (const k in d.sc.expect) if (d.end[k] !== d.sc.expect[k]) fail(`Szene ${d.sc.name}: ${k} = ${d.end[k]}, geplant ${d.sc.expect[k]}`);
    console.log(`${d.sc.name.padEnd(11)} im Ziel nach ${(d.end.frame / FPS).toFixed(1)} s · Versuche ${d.end.tries} · Wandstöße ${d.end.kicks} · Drall am Ende ${d.end.spin}`);
  }
  // nebeneinandersetzen, verkleinern, auf 128 Farben rechnen
  const inputs = done.flatMap(d => ['-framerate', String(FPS), '-i', path.join(tmp, d.sc.name + '-%04d.png')]);
  const pads = done.map((d, i) => `[${i}:v]scale=${PANEL_W}:${PANEL_H}:flags=lanczos,pad=${PANEL_W + 2 * GAP}:${PANEL_H + 2 * GAP}:${GAP}:${GAP}:color=0x14110f[v${i}]`).join(';');
  const filter = `${pads};${done.map((d, i) => `[v${i}]`).join('')}hstack=inputs=${done.length},fps=${GIF_FPS},split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`;
  fs.mkdirSync(path.dirname(out), { recursive: true });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', filter, '-loop', '0', out]);
  if (process.env.KEEP_FRAMES) console.log('Einzelbilder bleiben in ' + tmp); else fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`docs/rechtsdrall.gif: ${n} Bilder aufgenommen, ${(n / FPS).toFixed(1)} s, ${Math.round(fs.statSync(out).size / 1024)} kB`);
})().catch(e => { console.error(e.message); process.exit(1); });
