'use strict';
// ---------------------------------------------------------------------------
// Rechtsdrall – Steuerung: Tastatur, Finger/Maus (Steuerkreis) und Gamepad liefern denselben Lenkausschlag
// ---------------------------------------------------------------------------
// Input.read() → { ux, uy } (Länge höchstens 1). Finger oder Maus: irgendwo aufsetzen und ziehen – der Steuerkreis entsteht dort,
// wo man aufsetzt, und wandert mit, wenn man über seinen Rand hinauszieht. Tasten für Pause und Neustart meldet Input.on.
const Input = (() => {
  const keys = new Set();
  let stick = null;          // { id, x0, y0, x, y } in CSS-Pixeln
  let range = clamp(parseFloat(store.get('stick', '56')) || 56, 30, 110);
  const on = { pause() {}, restart() {}, any() {} };
  const DIR = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
  let enabled = false, padBtn = {};

  function attach(el) {
    window.addEventListener('keydown', e => {
      if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
      on.any();
      if (!enabled || e.defaultPrevented) return;     // defaultPrevented: Die Oberfläche hat die Taste schon verbraucht (Esc beendet die Pause)
      if (DIR[e.code]) { keys.add(e.code); e.preventDefault(); }
      else if (e.code === 'Escape' || e.code === 'KeyP') { on.pause(); e.preventDefault(); }
      else if (e.code === 'KeyR') { on.restart(); e.preventDefault(); }
    });
    window.addEventListener('keyup', e => keys.delete(e.code));
    window.addEventListener('blur', () => { keys.clear(); stick = null; });
    el.addEventListener('pointerdown', e => {
      on.any();
      if (!enabled || stick) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
    });
    el.addEventListener('pointermove', e => {
      if (!stick || e.pointerId !== stick.id) return;
      stick.x = e.clientX; stick.y = e.clientY;
      const dx = stick.x - stick.x0, dy = stick.y - stick.y0, d = Math.hypot(dx, dy);
      if (d > range) { stick.x0 = stick.x - dx / d * range; stick.y0 = stick.y - dy / d * range; }   // Kreis wandert mit
    });
    const up = e => { if (stick && e.pointerId === stick.id) stick = null; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
  function read() {
    let ux = 0, uy = 0;
    for (const k of keys) { ux += DIR[k][0]; uy += DIR[k][1]; }
    ux = clamp(ux, -1, 1); uy = clamp(uy, -1, 1);
    if (stick) {
      const dx = (stick.x - stick.x0) / range, dy = (stick.y - stick.y0) / range, d = Math.hypot(dx, dy);
      if (d > 0.08) { ux += dx; uy += dy; }
    }
    // Gamepad: linker Knüppel oder Steuerkreuz; Start = Pause, B/Y = Neustart
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p || !p.connected) continue;
      const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
      if (Math.hypot(ax, ay) > 0.18) { ux += ax; uy += ay; }
      const b = i => !!(p.buttons[i] && p.buttons[i].pressed);
      if (b(14)) ux -= 1; if (b(15)) ux += 1; if (b(12)) uy -= 1; if (b(13)) uy += 1;
      const edge = (i, fn) => { const now = b(i); if (now && !padBtn[i]) fn(); padBtn[i] = now; };
      edge(9, () => { on.any(); if (enabled) on.pause(); }); edge(3, () => { if (enabled) on.restart(); }); edge(0, () => on.any());
      break;
    }
    const l = Math.hypot(ux, uy);
    if (l > 1) { ux /= l; uy /= l; }
    return { ux, uy };
  }
  return {
    attach, read, on,
    enable(v) { enabled = v; if (!v) { keys.clear(); stick = null; } },
    stickView() { return stick ? { x0: stick.x0, y0: stick.y0, x: stick.x, y: stick.y, r: range } : null; },
    get range() { return range; },
    setRange(v) { range = clamp(v, 30, 110); store.set('stick', range); },
  };
})();
