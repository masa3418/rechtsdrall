'use strict';
// ---------------------------------------------------------------------------
// Rechtsdrall – Oberfläche: Spielschleife, Kopfzeile, Fenster (Menü, Levelwahl, Ergebnis, Anleitung, Einstellungen), Sprache
// Muss als letztes Skript geladen werden.
// ---------------------------------------------------------------------------
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const coarse = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);

// mode: was gerade zu sehen ist. Solange kein eigener Lauf offen ist, spielt im Hintergrund der Testspieler vor (S.demo).
let mode = 'title';          // title | levels | intro | play | pause | result | help | settings | sound
let backTo = 'title';        // wohin „Zurück“ aus Anleitung und Einstellungen führt
let acc = 0, last = 0, demoI = 0, demoWait = 0, resultTimer = 0, pendingDef = null;
let AUTOPLAY = null;         // Entwicklungshilfe: AUTOPLAY = { speed: 3 } lässt den Testspieler das laufende Level spielen
const SCREENS = { title: 'scTitle', levels: 'scLevels', intro: 'scIntro', pause: 'scPause', result: 'scResult', help: 'scHelp', settings: 'scSettings', sound: 'scSound' };
const seen = new Set((store.get('seen', '') || '').split(',').filter(k => FEATURES[k]));

function setMode(m) {
  mode = m;
  document.querySelectorAll('.screen').forEach(s => { if (s.id !== 'scConfirm') s.classList.toggle('on', s.id === SCREENS[m]); });
  Input.enable(m === 'play');
  const inGame = !!S && !S.demo && (m === 'play' || m === 'pause' || m === 'result' || ((m === 'help' || m === 'settings' || m === 'sound') && backTo === 'pause'));
  $('hud').classList.toggle('hidden', !inGame);
  updateHint();
  const scr = $(SCREENS[m]);
  if (scr) { scr.scrollTop = 0; const f = scr.querySelector('button.primary') || scr.querySelector('button'); if (f && !coarse) f.focus({ preventScroll: true }); } else if (document.activeElement) document.activeElement.blur();
}
function updateHint() {
  const on = mode === 'play' && S && !S.demo && !S.started && !S.done && !S.ball.dead;
  $('hint').classList.toggle('hidden', !on);
  if (on) $('hint').textContent = coarse ? tt('Finger aufsetzen und ziehen – die Kugel folgt dem Schub', 'Touch and drag – the ball follows your push')
    : tt('Pfeiltasten oder WASD – oder mit der Maus ziehen', 'Arrow keys or WASD – or drag with the mouse');
}

// ---------------------------------------------------------------- Vorführung im Hintergrund der Menüs
function startDemo() {
  newRun(LEVELS[demoI % LEVELS.length]); S.demo = true; demoWait = 0; fxClear();
}
// ---------------------------------------------------------------- Level starten
function startLevel(def) {
  clearTimeout(resultTimer);
  const news = (def.intro || []).filter(k => FEATURES[k] && !seen.has(k));
  if (news.length) {
    pendingDef = def;
    $('iTitle').textContent = `${def.id} · ${def.name}`;
    $('iBody').innerHTML = news.map(featHtml).join('');
    paintFeats($('iBody'), themeOf(def));
    setMode('intro');
    return;
  }
  playLevel(def);
}
function playLevel(def) {
  newRun(def); fxClear(); acc = 0;
  $('hLevel').innerHTML = `${esc(def.id)}<small>${esc(def.name)}</small>`;
  setMode('play');
  updateHud(true);
}
function newAttempt() {
  if (!S || S.demo) return;
  clearTimeout(resultTimer);
  if (S.started || S.done || S.ball.dead) retry(S);
  fxClear(); acc = 0;
  setMode('play');
}
function quitToLevels() { clearTimeout(resultTimer); startDemo(); renderLevels(); backTo = 'title'; setMode('levels'); }

// ---------------------------------------------------------------- Kopfzeile
let hudKey = '';
function updateHud(force) {
  if (!S || S.demo) return;
  const b = S.ball;
  $('hTime').textContent = fmtTime(S.done && S.result ? S.result.time : S.t);
  const key = b.spin + '|' + S.tries;
  if (force || key !== hudKey) {
    hudKey = key;
    const n = $('hSpinN');
    n.textContent = (b.spin > 0 ? '↻ ' : b.spin < 0 ? '↺ ' : '○ ') + (b.spin > 0 ? tt('Rechtsdrall', 'Right spin') : b.spin < 0 ? tt('Linksdrall', 'Left spin') : tt('kein Drall', 'no spin')) + (b.spin ? ' ' + Math.abs(b.spin) : '');
    n.className = 'spin-n ' + (b.spin > 0 ? 'r' : b.spin < 0 ? 'l' : 'z');
    $('hTries').textContent = tt('Versuch ', 'Attempt ') + S.tries;
  }
  const e = clamp(b.eff / 3, -1, 1), f = $('hSpinFill');
  f.style.width = Math.abs(e) * 50 + '%'; f.style.left = (e < 0 ? 50 + e * 50 : 50) + '%';
  f.style.background = e < 0 ? 'var(--blue)' : 'var(--accent)';
}

// ---------------------------------------------------------------- Ergebnis
function showResult() {
  if (!S || S.demo || !S.result) return;
  const def = S.def, res = S.result, news = recordResult(def, res), old = PROG.levels[def.id];
  $('rLevel').textContent = `${def.id} · ${def.name}`;
  $('rTime').textContent = fmtTime(res.time) + ' s';
  $('rNew').textContent = news.first ? '' : news.record ? tt('Neue Bestzeit!', 'New best time!') : tt('Bestzeit: ', 'Best time: ') + fmtTime(old.best) + ' s';
  $('rPars').innerHTML = [[3, def.par[0]], [2, def.par[1]]].map(([n, t]) =>
    `<span class="${res.time <= t ? 'ok' : ''}">${'★'.repeat(n)}</span><span class="${res.time <= t ? 'ok' : ''}">${tt('unter', 'under')} ${fmtTime(t)} s</span>`).join('');
  $('rTries').textContent = res.tries > 1 ? tt(`im ${res.tries}. Versuch`, `on attempt ${res.tries}`) : tt('im ersten Versuch', 'on the first attempt');
  const next = LEVELS[def.index + 1];
  $('bNext').classList.toggle('hidden', !next);
  $('bNext').classList.toggle('primary', !!next); $('bAgain').classList.toggle('primary', !next);
  const stars = $('rStars').children;
  for (let i = 0; i < 3; i++) stars[i].classList.remove('on');
  setMode('result');
  for (let i = 0; i < res.stars; i++) setTimeout(() => { if (mode === 'result') { stars[i].classList.add('on'); Sfx.play('star'); } }, 250 + i * 320);
  if (news.record && !news.first) setTimeout(() => { if (mode === 'result') Sfx.play('record'); }, 400 + res.stars * 320);
}

// ---------------------------------------------------------------- Levelwahl
function renderLevels() {
  let html = '';
  WORLDS.forEach((w, wi) => {
    const lv = LEVELS.filter(l => l.world === wi), got = lv.reduce((n, l) => n + (PROG.levels[l.id] ? PROG.levels[l.id].stars : 0), 0);
    html += `<div class="world"><b>${wi + 1} · ${esc(w.name)}</b><span class="muted small">${esc(w.sub)}</span><span class="muted small" style="margin-left:auto">★ ${got} / ${lv.length * 3}</span></div><div class="lv-grid">`;
    for (const l of lv) {
      const p = PROG.levels[l.id], open = levelOpen(l.index), st = p ? p.stars : 0;
      html += `<button class="lv${p ? ' done' : ''}" data-level="${esc(l.id)}"${open ? '' : ' disabled'} title="${esc(l.name)}">` +
        `<span class="n">${open ? esc(l.id) : '🔒'}</span><span class="nm">${esc(l.name)}</span>` +
        `<span class="st"><b>${'★'.repeat(st)}</b>${'★'.repeat(3 - st)}</span><span class="bt">${p ? fmtTime(p.best) + ' s' : '&nbsp;'}</span></button>`;
    }
    html += '</div>';
  });
  $('lvList').innerHTML = html;
}
$('lvList').addEventListener('click', e => {
  const b = e.target.closest('button[data-level]'); if (!b) return;
  const def = levelById(b.dataset.level); if (def && levelOpen(def.index)) startLevel(def);
});

// ---------------------------------------------------------------- Neuheiten und Anleitung
const featHtml = k => { const f = FEATURES[k]; return `<div class="feat"><canvas width="128" height="128" data-feat="${esc(k)}"></canvas><div><b>${esc(f.title)}</b>${esc(f.text)}</div></div>`; };
function paintFeats(root, th) {
  root.querySelectorAll('canvas[data-feat]').forEach(c => { const f = FEATURES[c.dataset.feat]; if (f) tileIcon(c, f.tile, th); });
}
function buildHelp() {
  $('helpFeats').innerHTML = FEATURE_ORDER.filter(k => k !== 'drall').map(featHtml).join('') +
    `<div class="feat"><canvas width="128" height="128" id="helpGoal"></canvas><div><b>${tt('Ziel', 'Goal')}</b>${tt('Rollt die Kugel auf das grüne Zielfeld, ist das Level geschafft – die Zeit bleibt stehen.', 'Roll the ball onto the green goal and the level is done – the clock stops.')}</div></div>`;
  paintFeats($('helpFeats'), THEMES.holz);
  tileIcon($('helpGoal'), T.GOAL, THEMES.holz);
}
function openSub(m) { backTo = mode === 'pause' ? 'pause' : 'title'; setMode(m); }
function goBack() {
  if (mode === 'sound') { rollTest = false; syncSettings(); setMode('settings'); return; }
  if (mode === 'help' || mode === 'settings') setMode(backTo);
  else if (mode === 'levels' || mode === 'intro') { refreshTitle(); setMode('title'); }
}

// ---------------------------------------------------------------- Rückfrage
let confirmFn = null;
function askConfirm(title, text, yes, fn) {
  $('cTitle').textContent = title; $('cText').textContent = text; $('cYes').textContent = yes; confirmFn = fn;
  $('scConfirm').classList.add('on'); $('cNo').focus();
}
$('cNo').onclick = () => { $('scConfirm').classList.remove('on'); confirmFn = null; };
$('cYes').onclick = () => { const f = confirmFn; $('scConfirm').classList.remove('on'); confirmFn = null; if (f) f(); };

// ---------------------------------------------------------------- Einstellungen
let shakeOn = store.get('shake') === null ? !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) : store.get('shake') === '1';
G.calm = !shakeOn;
UNLOCK_ALL = store.get('unlock') === '1';
function syncSettings() {
  $('sVol').value = Math.round(Sfx.volume * 100); $('sStick').value = Input.range; $('sShake').checked = shakeOn; $('sUnlock').checked = UNLOCK_ALL;
}
$('sVol').oninput = e => { Sfx.setVolume(e.target.value / 100); };
$('sVol').onchange = () => Sfx.play('kick', 4);
$('sStick').oninput = e => Input.setRange(+e.target.value);
$('sShake').onchange = e => { shakeOn = e.target.checked; G.calm = !shakeOn; store.set('shake', shakeOn ? '1' : '0'); };
$('sUnlock').onchange = e => { UNLOCK_ALL = e.target.checked; store.set('unlock', UNLOCK_ALL ? '1' : '0'); };
$('bReset').onclick = () => askConfirm(tt('Alles zurücksetzen?', 'Reset everything?'),
  tt('Sterne, Bestzeiten und Einstellungen auf diesem Gerät werden gelöscht. Das lässt sich nicht rückgängig machen.', 'Stars, best times and settings on this device will be deleted. This cannot be undone.'),
  tt('Zurücksetzen', 'Reset'), () => {
    try { for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.startsWith('rechtsdrall-')) localStorage.removeItem(k); } } catch (e) {}
    location.reload();
  });

// ---------------------------------------------------------------- Klangtest
// Jeder Ton des Spiels einzeln (Einstellungen → Klangtest). Neue Töne aus sfx.js hier eintragen – ein Regeltest vergleicht die Listen.
// [Name in Sfx, Beiwert (Tempo beim Stoß), Titel, wann man ihn hört]
const SOUND_TEST = [
  ['start', 0, tt('Start', 'Start'), tt('erster Lenkausschlag – die Zeit läuft', 'first push – the clock is running')],
  ['kick', 3, tt('Wandstoß, sanft', 'Wall kick, gentle'), tt('die Wand stößt die Kugel zur Seite', 'the wall kicks the ball sideways')],
  ['kick', 7, tt('Wandstoß, hart', 'Wall kick, hard'), tt('derselbe Stoß bei Höchsttempo', 'the same kick at top speed')],
  ['bounce', 5, tt('Abprall', 'Bounce'), tt('ohne Drall prallt die Kugel nur zurück', 'with no spin the ball just bounces back')],
  ['plus', 0, tt('Drallfeld', 'Spin field'), tt('eine Stufe mehr Drall', 'one step more spin')],
  ['minus', 0, tt('Gegendrallfeld', 'Counter-spin field'), tt('eine Stufe weniger Drall', 'one step less spin')],
  ['hole', 0, tt('Loch', 'Hole'), tt('die Kugel fällt hinein', 'the ball drops in')],
  ['glut', 0, tt('Glutfeld', 'Ember field'), tt('die Kugel zerspringt', 'the ball shatters')],
  ['finish', 0, tt('Ziel', 'Goal'), tt('angekommen', 'you made it')],
  ['star', 0, tt('Stern', 'Star'), tt('je Stern im Ergebnis', 'one for each star in the result')],
  ['record', 0, tt('Neue Bestzeit', 'New best time'), tt('im Ergebnis, wenn die alte Zeit unterboten ist', 'in the result when you beat your old time')],
  ['click', 0, tt('Klick', 'Click'), tt('Knöpfe in den Fenstern', 'buttons in the windows')],
];
let rollTest = false;
function syncSound() {
  $('tVol').value = Math.round(Sfx.volume * 100);
  $('bRoll').textContent = rollTest ? tt('■ Stopp', '■ Stop') : tt('▶ Rollen', '▶ Roll');
  const v = +$('tSpeed').value, sp = +$('tSpin').value;
  $('tSpeedOut').textContent = String(v).replace('.', tt(',', '.')) + ' / 7';
  $('tSpinOut').textContent = sp > 0 ? '↻ ' + sp : sp < 0 ? '↺ ' + -sp : '0';
}
$('sndList').innerHTML = SOUND_TEST.map((s, i) => `<button data-snd="${i}" aria-label="${esc(s[2])}">▶</button><div><b>${esc(s[2])}</b><span class="muted small">${esc(s[3])}</span></div>`).join('');
$('sndList').addEventListener('click', e => {
  const b = e.target.closest('button[data-snd]'); if (!b) return;
  const s = SOUND_TEST[+b.dataset.snd]; Sfx.unlock(); Sfx.play(s[0], s[1]);
});
$('bSound').onclick = () => { rollTest = false; syncSound(); setMode('sound'); };
$('bRoll').onclick = () => { Sfx.unlock(); rollTest = !rollTest; syncSound(); };
$('tSpeed').oninput = $('tSpin').oninput = syncSound;
$('tVol').oninput = e => Sfx.setVolume(e.target.value / 100);

// ---------------------------------------------------------------- Sprache
// Texte in index.html: data-en (englischer Inhalt), data-en-title / -aria-label; lange Absätze doppelt mit data-lang.
function applyLang() {
  document.documentElement.lang = LANG;
  document.querySelectorAll('.ver').forEach(el => { el.textContent = VERSION; });
  // Der Sprachknopf nennt die Sprache, in die er umschaltet – in dieser Sprache, damit man ihn auch ohne Deutsch findet
  $('bLangLbl').textContent = $('bLangLbl2').textContent = EN ? 'Deutsch' : 'English';
  if (!EN) return;
  document.querySelectorAll('[data-en]').forEach(el => { el.innerHTML = el.dataset.en; });
  for (const a of ['title', 'placeholder', 'aria-label'])
    document.querySelectorAll(`[data-en-${a}]`).forEach(el => el.setAttribute(a, el.getAttribute('data-en-' + a)));
}
const switchLang = () => { store.set('lang', EN ? 'de' : 'en'); location.reload(); };
$('bLang').onclick = switchLang; $('bLang2').onclick = switchLang;

// ---------------------------------------------------------------- Hauptmenü
function refreshTitle() {
  const any = Object.keys(PROG.levels).length > 0, nx = nextOpenLevel();
  $('bPlay').textContent = any ? tt('Weiter: ', 'Continue: ') + nx.id + ' · ' + nx.name : tt('Spielen', 'Play');
  $('tStars').textContent = totalStars() + ' / ' + LEVELS.length * 3;
}
// Schriftzug: Jeder Buchstabe neigt sich etwas weiter nach rechts – der Name bekommt Drall
(function logo() {
  const word = 'Rechtsdrall';
  $('logo').innerHTML = [...word].map((ch, i) => `<span${i < 6 ? ' class="r"' : ''} style="transform:rotate(${(i * 2.2).toFixed(1)}deg) translateY(${(i * i * 0.011).toFixed(3)}em)">${ch}</span>`).join('');
})();
$('bPlay').onclick = () => startLevel(nextOpenLevel());
$('bLevels').onclick = () => { renderLevels(); setMode('levels'); };
$('bHelp').onclick = () => openSub('help');
$('bSettings').onclick = () => { syncSettings(); openSub('settings'); };
$('bIntroGo').onclick = () => {
  const def = pendingDef; pendingDef = null; if (!def) return;
  for (const k of def.intro || []) seen.add(k);
  store.set('seen', [...seen].join(','));
  playLevel(def);
};
$('bPause').onclick = () => pause();
$('bRetry').onclick = () => { if (mode === 'play') newAttempt(); };
$('bResume').onclick = () => resume();
$('bRestart').onclick = () => newAttempt();
$('bPauseHelp').onclick = () => openSub('help');
$('bPauseSettings').onclick = () => { syncSettings(); openSub('settings'); };
$('bQuit').onclick = quitToLevels;
$('bAgain').onclick = () => newAttempt();
$('bResLevels').onclick = quitToLevels;
$('bNext').onclick = () => { const n = S && LEVELS[S.def.index + 1]; if (n) startLevel(n); };
document.querySelectorAll('[data-close]').forEach(b => { b.onclick = goBack; });

function pause() { if (mode !== 'play' || !S || S.demo || S.done) return; $('pLevel').textContent = `${S.def.id} · ${S.def.name}`; setMode('pause'); }
function resume() { if (mode !== 'pause') return; acc = 0; setMode('play'); }
Input.on.pause = pause;
Input.on.restart = () => { if (mode === 'play') newAttempt(); };
Input.on.any = () => Sfx.unlock();

// Tasten in den Fenstern: Esc = zurück, Eingabe = der hervorgehobene Knopf, R = nochmal (im Ergebnis)
window.addEventListener('keydown', e => {
  if ($('scConfirm').classList.contains('on')) { if (e.code === 'Escape') $('cNo').click(); return; }
  if (e.code === 'Escape') {
    if (mode === 'pause') { resume(); e.preventDefault(); }
    else if (mode === 'help' || mode === 'settings' || mode === 'levels' || mode === 'intro' || mode === 'sound') { goBack(); e.preventDefault(); }
    else if (mode === 'result') { quitToLevels(); e.preventDefault(); }
  } else if (e.code === 'KeyR' && mode === 'result') newAttempt();
});
document.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { Sfx.unlock(); if (!b.dataset.snd && b.id !== 'bRoll') Sfx.play('click'); } });
document.addEventListener('pointerdown', () => Sfx.unlock(), { passive: true });

// ---------------------------------------------------------------- Ereignisse der Regeln → Klang und Effekte
hooks.start = () => { if (!S.demo) { Sfx.play('start'); updateHint(); } };
hooks.kick = (x, y, nx, ny, dir, sp) => { fxKick(x, y, nx, ny, dir, sp); if (!S.demo) Sfx.play(dir ? 'kick' : 'bounce', sp); };
hooks.spin = (x, y, d, now) => { fxSpin(x, y, d, now); if (!S.demo) Sfx.play(d > 0 ? 'plus' : 'minus'); };
hooks.die = (kind, x, y) => { fxDie(kind, x, y); if (!S.demo) { Sfx.play(kind); if (kind === 'glut' && navigator.vibrate && shakeOn) try { navigator.vibrate(60); } catch (e) {} } };
hooks.retry = () => { G.trail.length = 0; updateHint(); };
hooks.finish = () => {
  fxFinish(S.L.goal.x + 0.5, S.L.goal.y + 0.5);
  if (S.demo) return;
  Sfx.play('finish');
  clearTimeout(resultTimer); resultTimer = setTimeout(showResult, 900);
};

// ---------------------------------------------------------------- Spielschleife
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
  if (S) {
    const run = S.demo || mode === 'play';
    if (run) {
      acc += dt;
      const inp = S.demo ? null : Input.read();
      let n = 0;
      while (acc >= PHYS.dt && n < 24) {
        step(S, S.demo ? botInput(S, { speed: 3 }) : AUTOPLAY ? botInput(S, AUTOPLAY) : inp);
        acc -= PHYS.dt; n++;
      }
      if (n === 24) acc = 0;
      if (S.demo && S.done && (demoWait += dt) > 1.4) { demoI++; startDemo(); }
    }
    render(S, run ? acc / PHYS.dt : 1, dt);
    if (mode === 'play' && !S.demo) {
      drawStick(Input.stickView());
      Sfx.roll(S.ball.dead || S.done ? 0 : Math.hypot(S.ball.vx, S.ball.vy), S.ball.eff);
      if (!S.started) updateHint();
    } else if (mode === 'sound' && rollTest) Sfx.roll(+$('tSpeed').value, +$('tSpin').value * +$('tSpeed').value / PHYS.vRef);
    else Sfx.roll(0, 0);
    updateHud();
  }
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- Start
window.addEventListener('resize', gfxResize);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
// Installierbare App: nur online (GitHub Pages) oder am Entwicklungsrechner, nicht aus der Offline-Datei
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
(function init() {
  applyLang();
  loadProgress();
  gfxInit($('cv'));
  Input.attach($('cv'));
  buildHelp();
  refreshTitle();
  demoI = Math.min(LEVELS.length - 1, Object.keys(PROG.levels).length);
  startDemo();
  setMode('title');
  requestAnimationFrame(frame);
})();
