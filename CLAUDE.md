# Rechtsdrall – Hinweise für Claude

Geschicklichkeitsspiel im Browser: eine Kugel mit Drall, von oben gesehen, auf einem Spielfeld aus Feldern und Wänden.
Repository: https://github.com/masa3418/rechtsdrall · Online: https://masa3418.github.io/rechtsdrall/
(GitHub Pages baut automatisch aus `main`, Root-Ordner, ca. 1 Minute nach dem Push).
Technik und Arbeitsweise sind vom Schwesterprojekt Archipel (masa3418/archipel) übernommen.

## Zusammenarbeit

- Sprache: **Deutsch** – im Gespräch, in Kommentaren und Commit-Nachrichten. Das Spiel selbst ist
  **zweisprachig (Deutsch/Englisch)**: jeden neuen sichtbaren Text in beiden Sprachen anlegen (siehe unten).
- Der Nutzer interessiert sich für das **Ergebnis**, nicht fürs Programmieren: Änderungen
  selbstständig umsetzen, im Browser prüfen, verständlich (ohne Code-Fachjargon) berichten.
- Spielerische Änderungen (Physik, Level, Zeitvorgaben) mit dem Testspieler absichern und Zahlen nennen (`node tools/par.js`).
- Committen und pushen nur auf Wunsch (Nutzer sagt z. B. „committe und pushe“).
- **Neue Version nur auf Wunsch** (öffentlicher Release): `VERSION` in `js/data.js` erhöhen, Abschnitt `## X.Y.Z` in
  `CHANGELOG.md` schreiben (deutsch, kurzer englischer Absatz), `node tools/pack.js` lokal prüfen, committen und pushen. Das Tag setzt
  der Nutzer selbst in der PowerShell – dort gibt es kein `&&`, deshalb immer als zwei einzelne Befehle nennen: `git tag vX.Y.Z`,
  danach `git push origin vX.Y.Z`. Den Rest erledigt GitHub (Actions, Releases). Commit-Nachrichten auf Deutsch, kurz, mit Co-Authored-By-Zeile.

## Das Spiel – Entscheidungen des Nutzers

Diese Punkte hat der Nutzer festgelegt; nicht ohne Rückfrage ändern:

- **Blick von oben**, **ein Bildschirm je Level** (Raster aus Feldern, ringsum Wand), am PC und auf dem Handy.
- **Direkt lenken**: Tasten bzw. Finger schieben die Kugel in eine Richtung, sie rollt mit Schwung weiter.
- **Eine normale Wand stößt nach rechts – aus Sicht der Kugel** (rollt sie nach oben, geht es nach rechts weiter; nach unten: nach links).
- Ein Feld **zerstört die Kugel** bei Berührung (Glutfeld), dazu das **Loch**.
- **Der Drall verändert sich bei Berührung mit Feldern und mit dem Tempo.**
- **Ziel:** das Zielfeld erreichen; gewertet wird die Zeit (Sterne).
- **Später weitere Feldtypen** – der Nutzer nennt sie; das Gerüst ist dafür vorbereitet (siehe „Neuer Feldtyp“).

Eigene Auslegungen, dem Nutzer genannt, von ihm noch nicht bestätigt (0.1.0):

- Bei **Linksdrall** (Drall unter null durch Gegendrallfelder) stoßen die Wände nach links, **ohne Drall** prallt die Kugel ab wie beim Billard.
- „Drall verändert sich mit dem Tempo“: Die **Stufe** (−3 … +3) ändern nur Felder; wie stark sie wirkt, wächst mit dem Tempo
  (Drehrate ∝ Stufe × Tempo). Die Anzeige oben zeigt beides: Stufe als Zahl, Ausschlag als Balken.
- Nach einem Verlust beginnt der **Versuch neu** (Zeit auf null, Drall wie am Start); es zählt nur der Versuch, der ankommt.
- Drei Sterne nach Zeit: einer fürs Ankommen, zwei und drei nach den Vorgaben `par` des Levels.
- Ein erster Entwurf (Bahn schräg von hinten, Sprünge, Münzen) wurde verworfen, bevor er fertig war – nichts davon ist im Code.

## Grundsätze der Technik

- **Keine Abhängigkeiten, kein Build.** Reines HTML/CSS/JavaScript, klassische `<script>`-Tags
  (keine ES-Module), damit `index.html` auch per Doppelklick (`file://`) läuft.
- **Keine Asset-Dateien.** Grafik (`gfx.js`) und Klänge (`sfx.js`) werden im Code erzeugt. Einzige Ausnahmen: `favicon.svg` (auch App-Symbol)
  und `docs/rechtsdrall.gif` (bewegtes Bild im README – gehört nicht zum Spiel und nicht in den Release; `sw.js` fängt `docs/` nicht ab).
- **Installierbare App nur online:** `manifest.webmanifest` und `sw.js` (Service Worker, „erst Netz, dann Zwischenspeicher“, aus Archipel
  übernommen) liegen im Repository für GitHub Pages, gehören aber **nicht** in den Release: `tools/pack.js` entfernt den Manifest-Verweis
  aus der Einzeldatei, ui.js meldet `sw.js` nur bei https/localhost an. Kommt ein Skript hinzu: in `index.html` **und** in `CORE` von
  `sw.js` eintragen (ein Test prüft das).
- Alle Skripte teilen sich den globalen Namensraum. Reihenfolge in `index.html`:
  `data.js → level.js → game.js → gfx.js → sfx.js → input.js → ui.js`. Code, der beim Laden sofort läuft, darf nur Funktionen aus
  demselben oder einem früheren Skript aufrufen; `ui.js` muss das letzte sein.
- Der laufende Lauf liegt komplett in der globalen Variable `S` (game.js).
- **Zweisprachigkeit**: `LANG`/`EN`/`tt(deutsch, englisch)` stehen oben in `data.js`. Im Code jeden sichtbaren Text als `tt('…', '…')`.
  Feste Texte in `index.html`: `data-en="…"` (englischer Inhalt), `data-en-title`/`-aria-label`; lange Absätze doppelt mit
  `data-lang="de"`/`"en"`. `applyLang()` (ui.js) setzt das um. Der Sprachknopf speichert `rechtsdrall-lang` und lädt die Seite neu –
  Texte dürfen daher beim Laden festgelegt werden.
- **Browserspeicher** nur über `store` (data.js); alle Schlüssel beginnen mit `rechtsdrall-` (`progress`, `lang`, `volume`, `stick`,
  `shake`, `unlock`, `seen`). „Alles zurücksetzen“ löscht genau diese. Werte von dort sind nicht vertrauenswürdig: `sanitizeProgress`
  übernimmt nur bekannte Level und plausible Zahlen; Texte nie ungeprüft per `innerHTML` ausgeben (`esc()`).

## Dateien

| Datei | Inhalt |
|---|---|
| `js/data.js` | `VERSION`, Sprache `LANG`/`tt()`, Speicher `store`, Physikwerte `PHYS`, Feldtypen `T`/`TILE`/`TILE_CHARS`, Neuheiten `FEATURES`, Welten `WORLDS`, Level `LEVELS` (Pläne aus Zeichen) |
| `js/level.js` | Plan einlesen und prüfen `parseLevel`, `tileAt`, Wegsuche `findPath` (für den Testspieler) |
| `js/game.js` | Regeln: `newRun`, `step` (ein Rechenschritt), Wände `collideWalls`, Verlust `die`/`retry`, Sterne `starsFor`, Fortschritt `PROG`/`recordResult`/`sanitizeProgress`, Testspieler `botInput`/`botRun`, Ereignisse `hooks` |
| `js/gfx.js` | Zeichnen: Aussehen je Welt `THEMES`, ruhendes Feld `buildBoard`/`drawBoard`, Glut, Drallfelder, Ziel, Kugel `drawBall`, Effekte `fx…`, ein Bild `render`, Steuerkreis `drawStick`, Bilder für die Anleitung `tileIcon` |
| `js/sfx.js` | Klang (Web Audio): `Sfx.play(name, beiwert)`, Töne in `SOUNDS`, Rollgeräusch `Sfx.roll(tempo, ausschlag)`, Lautstärke, Abmischung `FX_LEVEL`/`ROLL_LEVEL`/`HUM_LEVEL` |
| `js/input.js` | Steuerung: Tastatur, Finger/Maus (wandernder Steuerkreis), Gamepad → `Input.read()` = `{ ux, uy }` |
| `js/ui.js` | Oberfläche: Spielschleife `frame`, Kopfzeile, Fenster (Menü, Levelwahl, Neuheiten, Pause, Ergebnis, Anleitung, Einstellungen, Klangtest `SOUND_TEST`), `applyLang`, Start |
| `index.html` | Layout, CSS, alle Fenster |
| `tools/serve.js` | Mini-Webserver für die Entwicklung (nur 127.0.0.1, Port 8765) |
| `tools/test.js` | Regeltests ohne Browser: `node tools/test.js` (nicht im Release) |
| `tools/par.js` | Zeiten des Testspielers je Level → Zeitvorgaben (nicht im Release) |
| `tools/readme-gif.js` | Nimmt `docs/rechtsdrall.gif` fürs README auf (Playwright + ffmpeg, nicht im Release) |
| `tools/pack.js` | Verpackt die Offline-Fassung nach `dist/` (`rechtsdrall-offline.html`, Release-Text); `dist/` gehört nicht ins Repository |
| `manifest.webmanifest`, `sw.js` | Installierbare App für die Online-Fassung (nicht im Release) |
| `.github/workflows/tests.yml` | Syntaxprüfung und Regeltests bei jedem Push auf `main` und bei Pull Requests |
| `.github/workflows/release.yml` | Legt bei einem Tag `vX.Y.Z` den Release mit der Offline-Fassung an – erst nach bestandenen Tests |

## Wichtige Zusammenhänge (beim Ändern beachten)

- **Einheiten:** 1 = ein Feld, Sekunden; x nach rechts, y nach unten. Feste Rechenschritte `PHYS.dt` (1/120 s) – gleiche Eingaben,
  gleicher Verlauf (ein Test prüft das). In den Regeln (`game.js`, `level.js`) kein `Math.random` und keine Uhrzeit.
- **Bewegung** (`step`): Lenken beschleunigt (`accel` 14), Rollwiderstand bremst (`friction` 2 je Sekunde) → Höchsttempo 7 Felder je Sekunde.
- **Drall** (`ball.spin`, ganze Zahl −3 … +3): dreht die Fahrtrichtung mit der Rate `turn · spin · Tempo / vRef` (bei + im Uhrzeigersinn).
  Ohne Lenken läuft die Kugel einen Bogen mit Halbmesser `vRef / (turn · spin)` – Drall 1: 3,3 Felder, Drall 2: 1,7, Drall 3: 1,1.
  Die Kraft zum Geradeaushalten wächst mit dem Quadrat des Tempos (`turn · spin · v² / vRef`): Bei Drall 1 reicht die Lenkkraft bis
  knapp unter das Höchsttempo, bei Drall 2 bis etwa 4,8, bei Drall 3 bis etwa 3,9 Felder je Sekunde. `ball.eff` = spin · Tempo / vRef
  ist der Ausschlag für Anzeige und Klang.
- **Wand** (`collideWalls`): Trifft die Kugel mit mehr als `kickMin` auf, bekommt sie Tempo `max(Tempo · kickKeep, kickSpeed)` entlang
  der Wand – bei Rechtsdrall in Richtung `(n.y, −n.x)` (n = Normale von der Wand zur Kugel), bei Linksdrall entgegengesetzt, ohne Drall
  Rückprall mit `bounce`. Darunter gleitet sie nur. Folge, die das Spiel prägt: **In einem Raum trägt der Stoß die Kugel im Uhrzeigersinn
  herum; in einem Gang stößt die linke Wand vorwärts, die rechte zurück – und der Drall drückt die Kugel zur rechten.** Gänge von einem
  Feld Breite sind deshalb schwer; Level der ersten Welten haben mindestens zwei Felder Breite.
- **Felder** (`step`): Glut tötet, sobald die Kugel das Feld um mehr als `glutTol` überlappt (alle Felder unter der Kugel werden geprüft);
  ein Loch, wenn die Mitte der Kugel näher als `holeR` an der Feldmitte ist; Drallfelder zählen einmal beim Hineinrollen der Mitte
  (`ball.tile`); Ziel, sobald die Mitte auf dem Zielfeld ist.
- **Neuer Feldtyp** (der Nutzer will weitere nennen): Zeichen in `TILE_CHARS` und Typ in `T`/`TILE` (data.js) · Wirkung in `step` bzw.
  `collideWalls` (game.js) · Wegsuche `findPath` (begehbar? teuer?) · Bild in `drawBoard` (ruhend) oder `render` (bewegt) und in `tileIcon`
  (gfx.js) · Klang in `SOUNDS` (sfx.js) über einen `hook` (ui.js) · Erklärung in `FEATURES` + `FEATURE_ORDER`, `intro` beim ersten Level,
  das ihn bringt · Zeile in der README-Tabelle · Test in `tools/test.js`.
- **Level** (`LEVELS` in data.js): Plan aus Zeichen, alle Reihen gleich lang, ringsum `#`, genau ein `S` und ein `Z`. Bisher alle
  11 × 15 Felder (hochkant, passt aufs Handy); andere Größen gehen, das Bild passt sich an. `spin` = Drall am Start, `intro` = Neuheiten,
  die vor dem ersten Versuch erklärt werden (einmal je Gerät, `rechtsdrall-seen`), `par` = [drei Sterne, zwei Sterne] in Sekunden.
  `world` ergibt sich aus der ersten Ziffer der Kennung, das Aussehen aus `WORLDS[world].key` → `THEMES`.
- **Zeitvorgaben** (`par`): aus `node tools/par.js` – zügiger Testspieler × 1,3 bzw. × 2,2, aufgerundet. Nach Änderungen an Physik oder
  Plänen neu messen und eintragen; der Test „Testspieler“ verlangt, dass der zügige Lauf die Drei-Sterne-Zeit schafft.
- **Testspieler** (`botInput`, `botRun` in game.js): folgt dem Weg aus `findPath` (hält Abstand zu Löchern und Glut, meidet Drallfelder),
  hält ein Reisetempo (vorsichtig 2,6 / zügig 4), lenkt gegen den Drall vor. Er dient den Tests, den Zeitvorgaben und der **Vorführung
  im Hintergrund der Menüs** (`S.demo`, ohne Ton). Entwicklungshilfe im Browser: `AUTOPLAY = { speed: 3 }` lässt ihn das laufende
  Level spielen.
- **Ereignisse** (`hooks` in game.js: start, kick, spin, die, retry, finish): Die Regeln melden, die Oberfläche (ui.js) hängt Klang und
  Effekte daran. In den Regeln nie direkt zeichnen oder tönen – die Tests laden nur data, level, game.
- **Bild** (gfx.js): Das ruhende Feld liegt auf einer eigenen Leinwand (`G.board`, neu bei anderem Level oder anderer Größe: `boardKey`).
  `layoutFor` legt Feldgröße `G.ts` und Lage fest; von der Wand ringsum ist nur die innere Hälfte zu sehen (`EDGE_CUT`, auf dem Handy
  18 % größere Felder). Im Hochformat rückt das Feld nach oben, darunter bleibt Platz für den Daumen. Alle Zeichenfunktionen arbeiten
  über `ctx` in Feld-Pixeln – `tileIcon` leitet `ctx` kurz um und zeichnet damit die Bilder der Anleitung (nie nachbauen).
- **Kugel** (`drawBall`): weiß, Wirbelarme rot (Rechtsdrall) oder blau (Linksdrall), je Stufe ein Arm, ohne Drall ein grauer Punkt;
  das Muster dreht sich umso schneller, je stärker der Drall gerade wirkt. Die Spur hinter der Kugel hat dieselbe Farbe.
- **Steuerung** (input.js): Der Steuerkreis entsteht, wo Finger oder Maus aufsetzen, und wandert mit, wenn man über seinen Rand zieht
  (Größe in den Einstellungen). `Input.enable` ist nur im Spiel an. Esc: Die Oberfläche bekommt die Taste zuerst; hat sie sie verbraucht
  (`preventDefault`, z. B. Pause beenden), reagiert input.js nicht mehr – sonst hätte dieselbe Taste die Pause sofort wieder ausgelöst.
- **Klangtest** (Wunsch des Nutzers; Einstellungen → Klangtest, Fenster `#scSound`, `SOUND_TEST` in ui.js): jeder Ton einzeln per ▶,
  dazu das Rollgeräusch mit Reglern für Tempo und Drallstufe (`rollTest`; die Spielschleife ruft dann `Sfx.roll` mit den Reglerwerten).
  Neuer Ton in `SOUNDS` (sfx.js) → auch in `SOUND_TEST` eintragen, ein Regeltest vergleicht beide Listen. Die ▶-Knöpfe und „Rollen“
  geben keinen Klick dazu (`data-snd`).
- **Abmischung** (sfx.js; beim Bau des Klangtests gemessen – ein Messgerät am Ausgang, Spitzenpegel bei voller Lautstärke): Anfangs war
  das Rollen bei Höchsttempo 0,66 laut, die Effekte nur 0,03 … 0,21 – man hörte fast nur Rollen (dem Nutzer aufgefallen). Jetzt Effekte
  über einen eigenen Regler `FX_LEVEL` 2 (Klick 0,06, Start/Drallfelder/Stern 0,17 … 0,21, Wandstoß 0,21 sanft bis 0,51 hart, Loch 0,42,
  Glut 0,62), Rollen `ROLL_LEVEL` 0,08 (Tempo 4: 0,05, Tempo 7: 0,10), Sirren des Dralls `HUM_LEVEL` 0,035. Nichts übersteuert (< 1).
  Wie es klingt, kann nur der Nutzer beurteilen – nach Änderungen an Tönen die Pegel wieder so messen.
- **Bild im README** (Wunsch des Nutzers, wie bei Archipel; `tools/readme-gif.js` → `docs/rechtsdrall.gif`, 840 × 378, 10 s, 2,5 MB):
  drei Level nebeneinander, Bild für Bild aufgenommen (Seite aus der Datei geöffnet, ihre Spielschleife angehalten, je Bild sechs
  Rechenschritte und ein Foto der Leinwand – kein Bildschirmvideo). Links 1-5 mit einer Eingabefolge, die vier Wandstöße nutzt
  (per Zufallssuche gefunden: schnellster Lauf mit vier Stößen, 5,4 s); Mitte 2-5, erster Versuch endet an der Glut, der zweite
  kommt an; rechts 3-2 auf vorgegebenem Weg durch zwei Gegendrallfelder (`bot.fixed` in `botInput`: Weg nicht neu suchen).
  Das Skript prüft, dass jede Szene wie geplant endet (Versuche, Wandstöße, Drall), und bricht sonst ab. **Nach Änderungen an Physik,
  an diesen drei Leveln oder am Aussehen neu aufnehmen** (`NODE_PATH=$(npm root -g) node tools/readme-gif.js`, ca. 1 Minute) und den
  Bildtext im README prüfen; ändert sich die Physik, verläuft die Eingabefolge links anders und muss neu gesucht werden. Achtung:
  Die Folge wird mit herunterzählender Restzeit je Abschnitt abgespielt, genau wie bei der Suche – schon ein Rechenschritt Versatz
  lässt die Kugel die Wand anders treffen. Kodierung (Messung im Skript): 16,7 Bilder/s, 128 Farben, ohne Körnung.
- **Oberfläche** (ui.js): `mode` (title, levels, intro, play, pause, result, help, settings, sound) bestimmt über `setMode`, welches Fenster
  offen ist. Neue Einstellungen kommen ins Fenster „Einstellungen“ (`.set-row` mit erklärendem Satz); Seltenes und Schummeleien in den
  gestrichelten Kasten `.set-special` (Alle Level freischalten, Zurücksetzen).

## Entwickeln und testen

1. Server starten: `node tools/serve.js .` → http://localhost:8765
2. Syntax prüfen: `for f in js/*.js tools/*.js sw.js; do node --check $f; done`
3. **Regeltests – vor jedem Commit, der Regeln, Level oder Aufbau ändert:** `node tools/test.js` (unter 1 s, 21 Tests): Drall
   (Richtung, Stufen, Tempo), Wandstoß in alle vier Richtungen bei Rechts-, Links- und ohne Drall, Loch, Glut, Drallfelder, neuer Versuch,
   Ziel und Sterne, Fortschritt samt kaputten Speicherdaten, alle Levelpläne gültig, Testspieler schafft jedes Level, Skriptlisten in
   `index.html`/`sw.js`/`js/` gleich, Klangtest nennt jeden Ton. `node tools/test.js wand` = nur Tests mit dem Wort im Namen.
   Neue Regel, neuer Feldtyp oder behobener Fehler → Test ergänzen.
4. Im Browser prüfen (Playwright ist in der Cloud-Umgebung vorhanden): Menüs, ein Level mit Tastatur, eines mit `AUTOPLAY`,
   Handy-Hochformat (390 × 844, Finger), Englisch, die Offline-Datei aus `dist/`. Wie das Spiel aussieht und sich anfühlt, prüft kein Test.

### Stand der Messung (0.1.0)

`node tools/par.js`: Zeit des Testspielers je Level (vorsichtig / zügig) und – als grobes Maß für die Schwierigkeit – der Anteil von
60 Läufen mit verzögerter, ungenauer Lenkung, die im ersten Versuch ankommen („Mensch“; ein echter Mensch lenkt anders, die Zahl taugt
nur zum Vergleich der Level untereinander):

| Level | vorsichtig | zügig | par | „Mensch“ |
|---|---|---|---|---|
| 1-1 Anrollen | 3,8 s | 2,6 s | 4 / 6 | 100 % |
| 1-2 Rechts herum | 9,9 | 6,7 | 9 / 15 | 97 % |
| 1-3 Löcher | 5,4 | 3,8 | 5 / 9 | 60 % |
| 1-4 Schikane | 10,7 | 7,6 | 10 / 17 | 55 % |
| 1-5 Spirale | 10,5 | 7,2 | 10 / 16 | 92 % |
| 2-1 Glut | 5,7 | 4,0 | 6 / 9 | 27 % |
| 2-2 Aufgeladen | 6,5 | 4,0 | 6 / 9 | 87 % |
| 2-3 Glutgasse | 7,3 | 5,3 | 7 / 12 | 7 % |
| 2-4 Wirbel | 7,4 | 4,6 | 6 / 11 | 90 % |
| 2-5 Schmiede | 6,6 | 4,7 | 7 / 11 | 5 % |
| 3-1 Links herum | 10,3 | 6,9 | 10 / 16 | 97 % |
| 3-2 Wechselbad | 7,0 | 4,8 | 7 / 11 | 85 % |
| 3-3 Pendel | 7,1 | 4,5 | 6 / 10 | 100 % |
| 3-4 Gegenspirale | 10,5 | 7,2 | 10 / 16 | 93 % |
| 3-5 Rechtsdrall | 6,5 | 4,6 | 6 / 11 | 38 % |

Auffällig: Die Level mit Glut (2-1, 2-3, 2-5) fallen dem ungenauen Testspieler am schwersten – Glut verzeiht keine Berührung. Ob das
für Menschen auch so ist, muss das Spielen zeigen; die Schwierigkeitskurve ist noch nicht mit dem Nutzer abgestimmt.

## Bekannte Eigenheiten und offene Punkte

- In der Cloud-Sitzung darf Claude nur auf den Arbeitszweig pushen; nach `main` jedes Mal nur, wenn der Nutzer es ausdrücklich sagt
  („auch nach main“). Erster Release: 0.1.0.
- Noch nicht vorhanden: Musik, Erklärbilder zum Wandstoß in der Neuheiten-Karte (dort steht nur das Wandfeld), Steuern durch Neigen
  des Handys, ein Oberflächentest wie `tools/test-ui.js` in Archipel.
- Lange Ersetzungen lieber als Skript im Scratchpad ausführen statt per `sed`/Heredoc.
