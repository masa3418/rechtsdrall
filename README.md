# Rechtsdrall

Ein Geschicklichkeitsspiel für den Browser: Du lenkst eine Kugel – von oben gesehen – über ein Spielfeld aus Feldern und Wänden
zum Ziel. Die Kugel hat **Drall**: Beim Rollen zieht sie nach rechts, je schneller, desto stärker. Auch die Wände spielen mit:
Sie stoßen die Kugel aus ihrer Sicht nach rechts weiter.

Läuft komplett im Browser, ohne Installation und ohne externe Bibliotheken – am PC wie auf dem Handy. Grafik und Klänge werden
im Programm erzeugt, es gibt keine Bild- oder Audiodateien.

*English:* a game of skill for the browser. Seen from above, you steer a ball across a field of tiles and walls to the goal.
The ball has **spin**: as it rolls it pulls to the right – the faster, the stronger – and walls kick it off to its right.
No installation, no libraries, desktop and phone. The game is available in English (language button in the main menu).

![Rechtsdrall: drei Level nebeneinander – links schießt die Kugel mit vier Wandstößen durch die Spirale ins Ziel, in der Mitte zerspringt sie an einem Glutfeld und kommt im zweiten Versuch an, rechts machen zwei blaue Felder aus Rechtsdrall Linksdrall](docs/rechtsdrall.gif)

*Drei Level, je eines aus jeder Welt.* **Links (Holzbrett):** Die Wände stoßen die Kugel aus ihrer Sicht nach rechts – mit vier
Stößen fegt sie im Uhrzeigersinn durch die Spirale ins Ziel. **Mitte (Schiefer):** Der erste Versuch endet an einem Glutfeld, der
zweite kommt an – vorbei an Löchern, Glut und roten Drallfeldern. **Rechts (Nachtschicht):** Zwei blaue Gegendrallfelder machen aus
Rechtsdrall Linksdrall; Spur und Wirbel der Kugel werden blau, und die Wände stoßen jetzt nach links.

*The scene:* three levels, one from each world. Left: walls kick the ball to its right – four kicks sweep it clockwise through the
spiral into the goal. Centre: the first attempt ends on an ember field, the second one makes it. Right: two blue counter-spin
fields turn right spin into left spin – trail and swirl turn blue, and walls now kick to the left.

## Spielen

- **Online:** https://masa3418.github.io/rechtsdrall/
- **Offline:** unter [Releases](https://github.com/masa3418/rechtsdrall/releases/latest) die Datei `rechtsdrall-offline.html`
  herunterladen und doppelklicken. Das ganze Spiel steckt in dieser einen Datei; es wird nichts installiert und
  keine Internetverbindung gebraucht.
- **Aus dem Quelltext:** Repository herunterladen und `index.html` doppelklicken.

## Regeln in Kürze

| | |
|---|---|
| **Lenken** | Pfeiltasten oder WASD, Finger oder Maus ziehen (Steuerkreis), Gamepad. Die Kugel wird in die gewählte Richtung geschoben und rollt mit Schwung weiter. |
| **Drall** | Dreht die Fahrtrichtung der Kugel im Uhrzeigersinn. Langsam ist er harmlos, bei hohem Tempo kaum noch zu halten. Drallstufe und Ausschlag stehen oben in der Kopfzeile; die Kugel zeigt je Stufe einen Wirbelarm. |
| **Wand** | Stößt die Kugel aus ihrer Sicht nach rechts: Wer nach oben dagegen rollt, schießt nach rechts weiter, wer nach unten rollt, nach links. |
| **Loch** | Schluckt die Kugel – der Versuch beginnt neu. |
| **Glutfeld** | Zerstört die Kugel bei der kleinsten Berührung. |
| **Drallfeld** (rot) | Erhöht den Drall um eine Stufe. |
| **Gegendrallfeld** (blau) | Senkt den Drall um eine Stufe. Unter null wird daraus Linksdrall – dann ziehen Kugel und Wände nach links. Ohne Drall prallt die Kugel einfach ab. |
| **Ziel** | Grünes Feld. Die Zeit des Versuchs zählt: ein Stern fürs Ankommen, zwei und drei für gute Zeiten. |

15 Level in drei Welten (Holzbrett, Schiefer, Nachtschicht); jedes passt auf einen Bildschirm. Sterne und Bestzeiten bleiben im
Browser gespeichert.

## Entwickeln

Kein Build, keine Abhängigkeiten: reines HTML, CSS und JavaScript.

```bash
node tools/serve.js .
```

startet einen kleinen Webserver auf http://localhost:8765 (nur vom eigenen Rechner erreichbar).

```bash
node tools/test.js
```

prüft die Regeln ohne Browser (Drall, Wände, Felder, Wertung, und ein Testspieler spielt jedes Level durch).

```bash
node tools/par.js
```

nennt die Zeiten des Testspielers je Level – daraus stammen die Zeitvorgaben für die Sterne.

```bash
node tools/pack.js
```

verpackt das Spiel in eine einzelne Datei (`dist/rechtsdrall-offline.html`) für einen Release.

```bash
node tools/readme-gif.js
```

nimmt das bewegte Bild oben neu auf (`docs/rechtsdrall.gif`; braucht Playwright und ffmpeg).

Ein Level ist ein Plan aus Zeichen in `js/data.js` (`#` Wand, `.` Boden, `S` Start, `Z` Ziel, `o` Loch, `x` Glutfeld,
`+` Drallfeld, `-` Gegendrallfeld) – neue Level lassen sich dort direkt eintragen. Mehr dazu in [CLAUDE.md](CLAUDE.md).

## Lizenz

[MIT](LICENSE)
