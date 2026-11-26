'use strict';
// ---------------------------------------------------------------------------
// Rechtsdrall – Klang: alles entsteht im Code (Web Audio), es gibt keine Audiodateien.
// ---------------------------------------------------------------------------
// Sfx.play(name) spielt einen Effekt, Sfx.roll(tempo, drall) regelt das Rollgeräusch der Kugel. Der Ton startet erst mit der ersten
// Eingabe (Sfx.unlock) – vorher erlauben Browser keinen Klang.
const Sfx = (() => {
  let ac = null, master = null, fx = null, noise = null, rollGain = null, rollFilt = null, hum = null, humGain = null;
  const FX_LEVEL = 2, ROLL_LEVEL = 0.08, HUM_LEVEL = 0.035;
  let volume = clamp(parseFloat(store.get('volume', '0.7')), 0, 1);
  if (!isFinite(volume)) volume = 0.7;

  function unlock() {
    if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ac = new AC(); } catch (e) { ac = null; return; }
    master = ac.createGain(); master.gain.value = volume; master.connect(ac.destination);
    // Abmischung (gemessen im Klangtest, Spitzenpegel bei voller Lautstärke): Effekte 0,2 … 0,4, Rollen bei Höchsttempo 0,1.
    // Vorher war es umgekehrt (Rollen 0,66, Effekte 0,1 … 0,2) – das Rollen übertönte alles andere.
    fx = ac.createGain(); fx.gain.value = FX_LEVEL; fx.connect(master);
    // Rauschen (2 s, wiederholt) für Rollen, Stöße und Zerspringen
    const len = ac.sampleRate * 2, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.04 * w) / 1.04; d[i] = last * 6 + w * 0.15; }
    noise = buf;
    // Rollgeräusch: Rauschen durch einen Tiefpass, Lautstärke und Klangfarbe folgen dem Tempo
    const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
    rollFilt = ac.createBiquadFilter(); rollFilt.type = 'lowpass'; rollFilt.frequency.value = 200;
    rollGain = ac.createGain(); rollGain.gain.value = 0;
    src.connect(rollFilt); rollFilt.connect(rollGain); rollGain.connect(master); src.start();
    // leises Sirren des Dralls
    hum = ac.createOscillator(); hum.type = 'triangle'; hum.frequency.value = 90;
    humGain = ac.createGain(); humGain.gain.value = 0;
    hum.connect(humGain); humGain.connect(master); hum.start();
  }
  function setVolume(v) { volume = clamp(v, 0, 1); store.set('volume', volume); if (master) master.gain.value = volume; }
  function roll(speed, eff) {
    if (!ac) return;
    const t = ac.currentTime, s = clamp(speed / 7, 0, 1), e = clamp(Math.abs(eff) / 3, 0, 1);
    rollGain.gain.setTargetAtTime(s * ROLL_LEVEL, t, 0.05);
    rollFilt.frequency.setTargetAtTime(160 + 900 * s, t, 0.05);
    humGain.gain.setTargetAtTime(e * HUM_LEVEL, t, 0.08);
    hum.frequency.setTargetAtTime(80 + 170 * e, t, 0.08);
  }
  // Bausteine: Ton mit Tonhöhenverlauf, Rauschstoß
  function tone(type, f0, f1, dur, gain, at = 0) {
    const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(fx); o.start(t); o.stop(t + dur + 0.03);
  }
  function burst(freq, q, dur, gain, at = 0, f1 = freq) {
    const t = ac.currentTime + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(freq, t); if (f1 !== freq) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(fx); s.start(t, Math.random()); s.stop(t + dur + 0.03);
  }
  const SOUNDS = {
    click() { tone('square', 660, 660, 0.04, 0.05); },
    start() { tone('triangle', 330, 660, 0.12, 0.12); },
    // Wandstoß: hölzernes „Tock“ und ein kurzes Wischen in Stoßrichtung
    kick(p) { const s = clamp((p || 3) / 7, 0.3, 1); burst(900, 3, 0.07, 0.5 * s); tone('sine', 190, 120, 0.09, 0.35 * s); burst(1500, 1.2, 0.16, 0.12 * s, 0.02, 3200); },
    bounce(p) { const s = clamp((p || 3) / 7, 0.3, 1); burst(700, 3, 0.07, 0.45 * s); tone('sine', 150, 100, 0.09, 0.3 * s); },
    plus() { tone('sawtooth', 220, 880, 0.22, 0.09); tone('sine', 440, 1320, 0.25, 0.12, 0.03); },
    minus() { tone('sawtooth', 880, 220, 0.22, 0.09); tone('sine', 1320, 440, 0.25, 0.12, 0.03); },
    hole() { tone('sine', 620, 70, 0.55, 0.3); burst(400, 1, 0.3, 0.1, 0.25, 120); },
    glut() { burst(2600, 0.8, 0.35, 0.6); burst(500, 1, 0.5, 0.4, 0.02, 120); tone('square', 180, 50, 0.3, 0.12); },
    finish() { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.32, 0.16, i * 0.09)); tone('sine', 1568, 1568, 0.6, 0.08, 0.36); },
    star() { tone('triangle', 1175, 1175, 0.25, 0.14); tone('sine', 2350, 2350, 0.3, 0.06); },
    record() { [784, 988, 1175, 1568].forEach((f, i) => tone('triangle', f, f, 0.2, 0.12, i * 0.06)); },
  };
  function play(name, p) { if (!ac || volume <= 0 || !SOUNDS[name]) return; try { SOUNDS[name](p); } catch (e) {} }
  return { unlock, play, roll, setVolume, names: Object.keys(SOUNDS), get volume() { return volume; } };
})();
