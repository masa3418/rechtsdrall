'use strict';
// ---------------------------------------------------------------------------
// Rechtsdrall – Grunddaten: Sprache, Speicher, Physik, Felder, Welten und Level
// ---------------------------------------------------------------------------

// Versionsnummer: steht in der Anleitung und bestimmt den Namen des Releases (siehe tools/pack.js, CHANGELOG.md)
const VERSION = '0.1.0';

// Alle Einträge im Browserspeicher beginnen mit „rechtsdrall-“ – „Alles zurücksetzen“ löscht genau diese.
const store = {
  get(k, def = null) { try { const v = localStorage.getItem('rechtsdrall-' + k); return v === null ? def : v; } catch (e) { return def; } },
  set(k, v) { try { localStorage.setItem('rechtsdrall-' + k, String(v)); } catch (e) {} },
  json(k, def = null) { try { const v = localStorage.getItem('rechtsdrall-' + k); return v ? JSON.parse(v) : def; } catch (e) { return def; } },
  del(k) { try { localStorage.removeItem('rechtsdrall-' + k); } catch (e) {} },
};

// Sprache: 'de' oder 'en'. Gewählt über den Sprachknopf (gespeichert), sonst nach Browsersprache.
// Ein Wechsel lädt die Seite neu, daher dürfen alle Texte schon beim Laden festgelegt werden.
// tt(deutsch, englisch) liefert den Text in der aktuellen Sprache – beide Fassungen stehen direkt im Code.
const LANG = (() => {
  const l = store.get('lang');
  if (l === 'de' || l === 'en') return l;
  const nl = (typeof navigator !== 'undefined' && navigator.language) || 'de';
  return /^de\b/i.test(nl) ? 'de' : 'en';
})();
const EN = LANG === 'en';
const tt = (de, en) => (EN ? en : de);

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- Physik
// Blick von oben. Einheiten: 1 = ein Feld (Kantenlänge), Zeit in Sekunden; x nach rechts, y nach unten (wie auf dem Bildschirm).
// Gerechnet wird in festen Schritten (dt), damit jeder Lauf genau gleich abläuft (Tests, Simulation).
//
// Der Drall (ball.spin, ganze Zahl −spinMax … +spinMax, + = rechts) wirkt auf zwei Arten:
//  1. Unterwegs dreht er die Fahrtrichtung: Drehrate = turn · spin · Tempo / vRef (im Uhrzeigersinn bei Rechtsdrall).
//     Ohne Lenken läuft die Kugel also einen Bogen mit Halbmesser vRef / (turn · spin) – bei Drall 1 gut 3 Felder, bei Drall 2 die Hälfte.
//     Die Kraft, die man zum Geradeaushalten braucht, wächst mit dem Quadrat des Tempos: schnell = schwer zu halten.
//  2. An einer Wand stößt er die Kugel zur Seite: bei Rechtsdrall aus ihrer Sicht nach rechts (entlang der Wand), bei Linksdrall
//     nach links, ohne Drall prallt sie ab wie eine Billardkugel.
const PHYS = {
  dt: 1 / 120,
  radius: 0.28,       // Halbmesser der Kugel
  accel: 14,          // Beschleunigung beim Lenken (Felder je s²)
  friction: 2.0,      // Rollwiderstand je Sekunde – Höchsttempo = accel / friction = 7 Felder je Sekunde
  vRef: 4,            // Bezugstempo für den Drall
  turn: 1.2,          // Drehrate (Bogenmaß je Sekunde) bei Drall 1 und Bezugstempo
  spinMax: 3,         // Drall bleibt zwischen −3 und +3
  kickMin: 0.35,      // ab diesem Tempo auf die Wand zu gibt es den Stoß (darunter gleitet die Kugel nur)
  kickKeep: 0.92,     // so viel Tempo bleibt beim Stoß erhalten …
  kickSpeed: 2.6,     // … mindestens aber dieses Tempo: Die Wand „stößt“
  kickOff: 0.35,      // kleiner Anteil von der Wand weg, damit die Kugel nicht an ihr klebt
  bounce: 0.6,        // Rückprall ohne Drall
  holeR: 0.4,         // ein Loch schluckt die Kugel, wenn ihre Mitte so nah an der Mitte des Feldes ist
  glutTol: 0.05,      // so weit darf die Kugel ein Glutfeld überlappen, bevor sie zerspringt
  deadTime: 0.9,      // so lange sieht man das Ende der Kugel, dann beginnt der Versuch neu
};

// ---------------------------------------------------------------- Felder
// Zeichen im Levelplan → Feldtyp. Neue Feldtypen: hier eintragen, in TILE beschreiben, in game.js (step) auswerten,
// in gfx.js zeichnen, in FEATURES erklären und in tools/test.js prüfen.
const T = { FLOOR: 0, WALL: 1, HOLE: 2, GLUT: 3, PLUS: 4, MINUS: 5, START: 6, GOAL: 7 };
const TILE_CHARS = { '.': T.FLOOR, '#': T.WALL, 'o': T.HOLE, 'x': T.GLUT, '+': T.PLUS, '-': T.MINUS, 'S': T.START, 'Z': T.GOAL };
// solid: Wand (stößt die Kugel), deadly: zerstört die Kugel, spin: ändert den Drall beim Hineinrollen
const TILE = [];
TILE[T.FLOOR] = { name: tt('Boden', 'Floor') };
TILE[T.WALL]  = { name: tt('Wand', 'Wall'), solid: true };
TILE[T.HOLE]  = { name: tt('Loch', 'Hole'), deadly: 'hole' };
TILE[T.GLUT]  = { name: tt('Glutfeld', 'Ember field'), deadly: 'glut' };
TILE[T.PLUS]  = { name: tt('Drallfeld', 'Spin field'), spin: +1 };
TILE[T.MINUS] = { name: tt('Gegendrallfeld', 'Counter-spin field'), spin: -1 };
TILE[T.START] = { name: tt('Start', 'Start') };
TILE[T.GOAL]  = { name: tt('Ziel', 'Goal') };

// Neuheiten: Beim ersten Level, das sie bringt, erklärt eine Karte sie kurz; die Anleitung zeigt alle (Bild aus gfx.js: tileIcon).
const FEATURES = {
  drall: { tile: 'ball', title: tt('Rechtsdrall', 'Right spin'),
    text: tt('Die Kugel hat Drall: Sie zieht beim Rollen nach rechts – je schneller, desto stärker. Lenke dagegen und bring sie ins Ziel.',
      'The ball is spinning: as it rolls it pulls to the right – the faster, the stronger. Steer against it and bring it to the goal.') },
  wall: { tile: T.WALL, title: tt('Wände', 'Walls'),
    text: tt('Eine Wand stößt die Kugel nach rechts – aus ihrer Sicht. Wer nach oben gegen eine Wand rollt, schießt nach rechts weiter; wer nach unten rollt, nach links. Nutze das für schnelle Kurven.',
      'A wall kicks the ball to the right – from the ball’s point of view. Roll up into a wall and you shoot off to the right; roll down and you go left. Use it for quick turns.') },
  hole: { tile: T.HOLE, title: tt('Löcher', 'Holes'),
    text: tt('Rollt die Kugel mit ihrer Mitte in ein Loch, ist sie weg – der Versuch beginnt neu.',
      'If the centre of the ball rolls into a hole, it is gone – the attempt starts over.') },
  glut: { tile: T.GLUT, title: tt('Glutfelder', 'Ember fields'),
    text: tt('Glutfelder zerstören die Kugel schon bei der kleinsten Berührung. Abstand halten!',
      'Ember fields destroy the ball at the slightest touch. Keep your distance!') },
  plus: { tile: T.PLUS, title: tt('Drallfelder', 'Spin fields'),
    text: tt('Jedes rote Drallfeld, über das die Kugel rollt, erhöht ihren Drall um eine Stufe: Sie zieht stärker nach rechts. Langsamer rollen hilft.',
      'Every red spin field the ball rolls over raises its spin by one step: it pulls harder to the right. Rolling more slowly helps.') },
  minus: { tile: T.MINUS, title: tt('Gegendrallfelder', 'Counter-spin fields'),
    text: tt('Blaue Felder nehmen eine Stufe Drall weg. Unter null wird daraus Linksdrall: Die Kugel zieht nach links, und die Wände stoßen nach links. Ohne Drall prallt sie einfach ab.',
      'Blue fields take away one step of spin. Below zero it becomes left spin: the ball pulls to the left, and walls kick to the left. With no spin it simply bounces.') },
};
const FEATURE_ORDER = ['drall', 'wall', 'hole', 'glut', 'plus', 'minus'];

// ---------------------------------------------------------------- Welten und Level
// Jede Welt hat ihr eigenes Aussehen (THEMES in gfx.js).
const WORLDS = [
  { key: 'holz', name: tt('Holzbrett', 'Wooden Board'), sub: tt('Lenken, Wände, Löcher', 'Steering, walls, holes') },
  { key: 'schiefer', name: tt('Schiefer', 'Slate'), sub: tt('Glut und Drallfelder', 'Embers and spin fields') },
  { key: 'neon', name: tt('Nachtschicht', 'Night Shift'), sub: tt('Gegendrall und Linksdrall', 'Counter-spin and left spin') },
];

// Ein Level ist ein Plan aus Zeichen, eine Zeile je Reihe (alle gleich lang, ringsum Wand):
//   #  Wand          .  Boden        S  Start        Z  Ziel
//   o  Loch          x  Glutfeld     +  Drallfeld    -  Gegendrallfeld
// spin = Drall am Start. par = [Zeit für drei Sterne, Zeit für zwei Sterne] in Sekunden – aus tools/par.js (Testspieler), siehe CLAUDE.md.
// intro = Neuheiten, die vor dem ersten Versuch erklärt werden.
const LEVELS = [
  // ---- Welt 1: Holzbrett
  { id: '1-1', name: tt('Anrollen', 'Rolling Start'), spin: 1, par: [4, 6], intro: ['drall'], map: [
    '###########',
    '#.........#',
    '#....Z....#',
    '#.........#',
    '#.........#',
    '#####.....#',
    '#.........#',
    '#.........#',
    '#.........#',
    '#.....#####',
    '#.........#',
    '#.........#',
    '#....S....#',
    '#.........#',
    '###########'] },
  { id: '1-2', name: tt('Rechts herum', 'Round to the Right'), spin: 1, par: [9, 15], intro: ['wall'], map: [
    '###########',
    '#.........#',
    '#.........#',
    '#..#####..#',
    '#..#####..#',
    '#..#####..#',
    '#..#####..#',
    '#..#####..#',
    '#..#####..#',
    '#..#####..#',
    '#..#####..#',
    '#..#####..#',
    '#.S#####Z.#',
    '#..#####..#',
    '###########'] },
  { id: '1-3', name: tt('Löcher', 'Holes'), spin: 1, par: [5, 9], intro: ['hole'], map: [
    '###########',
    '#....Z....#',
    '#.........#',
    '#..o...o..#',
    '#.........#',
    '#.........#',
    '#.o..o..o.#',
    '#.........#',
    '#.........#',
    '#...o.o...#',
    '#.........#',
    '#.o.....o.#',
    '#.........#',
    '#....S....#',
    '###########'] },
  { id: '1-4', name: tt('Schikane', 'Chicane'), spin: 1, par: [10, 17], map: [
    '###########',
    '#Z........#',
    '#.........#',
    '#######...#',
    '#.....o...#',
    '#.........#',
    '#...#######',
    '#...o.....#',
    '#.........#',
    '#######...#',
    '#.........#',
    '#..o......#',
    '#.........#',
    '#........S#',
    '###########'] },
  { id: '1-5', name: tt('Spirale', 'Spiral'), spin: 1, par: [10, 16], map: [
    '###########',
    '#........o#',
    '#.........#',
    '#..#####..#',
    '#..#o..#..#',
    '#..#...#..#',
    '#..#.Z.#..#',
    '#..#...#..#',
    '#..#......#',
    '#..#......#',
    '#..########',
    '#..########',
    '#..########',
    '#S.########',
    '###########'] },
  // ---- Welt 2: Schiefer
  { id: '2-1', name: tt('Glut', 'Embers'), spin: 1, par: [6, 9], intro: ['glut'], map: [
    '###########',
    '#Z........#',
    '#.........#',
    '#....x....#',
    '#....x....#',
    '#.........#',
    '#xxx...xxx#',
    '#.........#',
    '#.........#',
    '#...x.....#',
    '#...x.....#',
    '#.........#',
    '#......x..#',
    '#S.....x..#',
    '###########'] },
  { id: '2-2', name: tt('Aufgeladen', 'Charged Up'), spin: 1, par: [6, 9], intro: ['plus'], map: [
    '###########',
    '#....Z....#',
    '#.........#',
    '#..o...o..#',
    '#.........#',
    '#.........#',
    '#+++++++++#',
    '#.........#',
    '#.........#',
    '#...###...#',
    '#.........#',
    '#.........#',
    '#.........#',
    '#....S....#',
    '###########'] },
  { id: '2-3', name: tt('Glutgasse', 'Ember Alley'), spin: 1, par: [7, 12], map: [
    '###########',
    '#.........#',
    '#.#######.#',
    '#.#.....#.#',
    '#.#.Z...#.#',
    '#.#.....#.#',
    '#.#..xxx#.#',
    '#.#.......#',
    '#.#.......#',
    '#.#xxxxx..#',
    '#.........#',
    '#.........#',
    '#..xxxxxxx#',
    '#S........#',
    '###########'] },
  { id: '2-4', name: tt('Wirbel', 'Whirl'), spin: 1, par: [6, 11], map: [
    '###########',
    '#Z..o.....#',
    '#....+....#',
    '#.........#',
    '#o..###...#',
    '#.....+...#',
    '#.........#',
    '#..+...o..#',
    '#.........#',
    '#...###..o#',
    '#.+.......#',
    '#......+..#',
    '#.........#',
    '#........S#',
    '###########'] },
  { id: '2-5', name: tt('Schmiede', 'The Forge'), spin: 1, par: [7, 11], map: [
    '###########',
    '#....x...Z#',
    '#.++.x....#',
    '#....x..o.#',
    '#.o.......#',
    '#.....xxxx#',
    '#xxx......#',
    '#......o..#',
    '#..x+x....#',
    '#..x.x.xxx#',
    '#..x.x....#',
    '#....x....#',
    '#.o..x..+.#',
    '#S...x....#',
    '###########'] },
  // ---- Welt 3: Nachtschicht
  { id: '3-1', name: tt('Links herum', 'Round to the Left'), spin: 1, par: [10, 16], intro: ['minus'], map: [
    '###########',
    '#.........#',
    '#.........#',
    '#..#####..#',
    '#..#####..#',
    '#..#####..#',
    '#..#####..#',
    '#..#####..#',
    '#..#####..#',
    '#..#####--#',
    '#..#####..#',
    '#..#####--#',
    '#.Z#####..#',
    '#..#####S.#',
    '###########'] },
  { id: '3-2', name: tt('Wechselbad', 'Hot and Cold'), spin: 1, par: [7, 11], map: [
    '###########',
    '#Z........#',
    '#.........#',
    '#..#####..#',
    '#......#..#',
    '#.o....#..#',
    '#++++++#--#',
    '#......#..#',
    '#...o..#..#',
    '#......#--#',
    '#.o....#..#',
    '#......#..#',
    '#.........#',
    '#....S....#',
    '###########'] },
  { id: '3-3', name: tt('Pendel', 'Pendulum'), spin: 0, par: [6, 10], map: [
    '###########',
    '#........Z#',
    '#.........#',
    '#---------#',
    '#.........#',
    '#######...#',
    '#.........#',
    '#+++++++++#',
    '#+++++++++#',
    '#.........#',
    '#...#######',
    '#.........#',
    '#---------#',
    '#S........#',
    '###########'] },
  { id: '3-4', name: tt('Gegenspirale', 'Counter-Spiral'), spin: 1, par: [10, 16], map: [
    '###########',
    '#o........#',
    '#.........#',
    '#..#####..#',
    '#..#..o#..#',
    '#..#...#..#',
    '#..#.Z.#..#',
    '#..#...#..#',
    '#......#..#',
    '#......#..#',
    '########--#',
    '########..#',
    '########--#',
    '########.S#',
    '###########'] },
  { id: '3-5', name: tt('Rechtsdrall', 'Right Spin'), spin: 1, par: [6, 11], map: [
    '###########',
    '#Z..x.....#',
    '#...x.o...#',
    '#.......+.#',
    '#--######.#',
    '#.........#',
    '#.o...x...#',
    '#.....x.++#',
    '#xxx..x...#',
    '#.........#',
    '#..o..--..#',
    '#.....#####',
    '#.+.......#',
    '#........S#',
    '###########'] },
];
LEVELS.forEach((l, i) => { l.index = i; l.world = +l.id[0] - 1; });
const levelById = id => LEVELS.find(l => l.id === id) || null;
