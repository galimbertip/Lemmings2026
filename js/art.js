// Disegni di Nailcap: creatura, ruoli, sfondi dei 5 mondi, roccia, ingresso e uscita.
// Tutto è disegnato con il canvas, senza immagini. Qui non c'è nessuna regola di gioco:
// js/game.js decide cosa succede, questo file decide solo come si vede.
window.NailcapArt = (() => {
  'use strict';

  const TS = 2;                 // il terreno è dipinto a 2 punti per pixel di gioco
  const DEEP = 130;             // roccia disegnata oltre il bordo basso del campo
  const STEM = '#EFE8FF';
  const STEM_SHADE = '#B9AEDF';
  const INK = '#0A0716';
  const BASE = '#8A5CF6';
  const COLORS = {
    stump: '#8C99A6', rooter: '#C9824A', parasol: '#2EC4B6', ram: '#E5484D', stretch: '#F2B84B',
    clinger: '#7CF29A', puff: '#FF7AC6', glow: '#FFE66D', sprout: '#FF8A3D', mycelink: '#5B8CFF'
  };

  // ---------- Colori dei mondi ----------
  // edge: muschio in superficie (chiaro, medio, scuro) · rock: roccia in alto e in fondo
  const THEMES = {
    1: { sky: ['#070A1C', '#141238', '#2A1B52'], haze: '#3A2C78', far: '#1F1C4E', mid: '#1A1642', near: '#100D2B',
      glow: [61, 232, 240], edge: [[122, 246, 246], [38, 176, 184], [22, 92, 112]], rock: [[66, 54, 100], [30, 24, 50]], stone: [92, 78, 136], vein: [110, 92, 190], under: [104, 80, 168] },
    2: { sky: ['#04110F', '#0C2524', '#1D3B2E'], haze: '#2F5A40', far: '#143029', mid: '#10261F', near: '#081612',
      glow: [150, 240, 130], edge: [[190, 250, 130], [92, 178, 72], [44, 98, 56]], rock: [[92, 66, 56], [40, 28, 32]], stone: [122, 90, 70], vein: [150, 112, 78], under: [140, 98, 74] },
    3: { sky: ['#081230', '#17305E', '#41598F'], haze: '#5A74A8', far: '#2B4577', mid: '#1D325C', near: '#12203F',
      glow: [200, 226, 255], edge: [[214, 240, 255], [116, 168, 220], [58, 96, 150]], rock: [[70, 84, 122], [30, 38, 64]], stone: [98, 116, 160], vein: [128, 152, 200], under: [104, 124, 176] },
    4: { sky: ['#0A0710', '#1A101C', '#2C1A22'], haze: '#4A2A28', far: '#2C1B26', mid: '#20131D', near: '#120A12',
      glow: [255, 176, 96], edge: [[255, 206, 138], [206, 126, 66], [116, 66, 52]], rock: [[84, 62, 72], [36, 26, 38]], stone: [116, 88, 96], vein: [186, 110, 84], under: [136, 90, 88] },
    5: { sky: ['#0D0618', '#26103C', '#481A58'], haze: '#6A2A74', far: '#371A50', mid: '#28123E', near: '#180A28',
      glow: [255, 140, 224], edge: [[255, 178, 236], [208, 88, 184], [112, 48, 122]], rock: [[80, 46, 98], [36, 20, 52]], stone: [112, 66, 132], vein: [220, 110, 210], under: [150, 76, 160] }
  };

  const rgba = (c, a) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mixCache = {};
  // k > 0 schiarisce, k < 0 scurisce
  function tone(h, k) {
    const key = h + k;
    if (mixCache[key]) return mixCache[key];
    const t = k > 0 ? [255, 250, 255] : [24, 10, 50];
    const a = Math.abs(k);
    const c = hex(h).map((v, i) => Math.round(v + (t[i] - v) * a));
    return (mixCache[key] = `rgb(${c[0]}, ${c[1]}, ${c[2]})`);
  }

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- Nailcap ----------
  // forma con contorno scuro: stacca la creatura da qualunque sfondo
  function ink(c, fill, w) {
    c.strokeStyle = INK;
    c.lineWidth = w || 1.5;
    c.lineJoin = 'round';
    c.stroke();
    c.fillStyle = fill;
    c.fill();
  }
  function ell(c, x, y, rx, ry) { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); }
  function dot(c, x, y, r, fill) { ell(c, x, y, r, r); c.fillStyle = fill; c.fill(); }
  function limb(c, x0, y0, x1, y1, col, w) {
    c.lineCap = 'round';
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1);
    c.strokeStyle = INK; c.lineWidth = w + 1.3; c.stroke();
    c.strokeStyle = col; c.lineWidth = w; c.stroke();
  }

  function dome(c, by, w, h, lean) {
    c.beginPath();
    c.moveTo(-w, by);
    c.bezierCurveTo(-w * 1.06, by - h * 0.62, -w * 0.5 + lean, by - h, lean, by - h);
    c.bezierCurveTo(w * 0.5 + lean, by - h, w * 1.06, by - h * 0.62, w, by);
    c.quadraticCurveTo(0, by + 1.7, -w, by);
    c.closePath();
  }
  // cappello: cupola, ombra, lamelle, riflesso e macchioline
  function capShape(c, by, w, h, color, lean, spots) {
    lean = lean || 0;
    dome(c, by, w, h, lean);
    ink(c, color);
    c.beginPath();      // ombra sul bordo basso
    c.moveTo(-w, by);
    c.quadraticCurveTo(0, by - h * 0.42, w, by);
    c.quadraticCurveTo(0, by + 1.7, -w, by);
    c.fillStyle = tone(color, -0.38);
    c.fill();
    c.fillStyle = tone(color, 0.62);
    c.beginPath();
    c.ellipse(-w * 0.36 + lean * 0.6, by - h * 0.66, w * 0.25, h * 0.12, -0.55, 0, Math.PI * 2);
    c.fill();
    if (spots !== false) {
      const s = tone(color, 0.45);
      dot(c, w * 0.32 + lean * 0.6, by - h * 0.6, w * 0.13, s);
      dot(c, w * 0.02 + lean * 0.3, by - h * 0.4, w * 0.1, s);
      dot(c, w * 0.62, by - h * 0.3, w * 0.09, s);
    }
  }
  function stemShape(c, h, w) {
    c.beginPath();
    c.moveTo(-w * 0.8, -h);
    c.quadraticCurveTo(-w * 1.25, -h * 0.35, -w * 0.95, -1.2);
    c.quadraticCurveTo(0, -0.2, w * 0.95, -1.2);
    c.quadraticCurveTo(w * 1.25, -h * 0.35, w * 0.8, -h);
    c.closePath();
    ink(c, STEM);
    c.beginPath();      // lato in ombra, dietro
    c.moveTo(-w * 0.8, -h);
    c.quadraticCurveTo(-w * 1.25, -h * 0.35, -w * 0.95, -1.2);
    c.quadraticCurveTo(-w * 0.3, -h * 0.4, -w * 0.3, -h);
    c.closePath();
    c.fillStyle = STEM_SHADE;
    c.fill();
  }
  function eyes(c, y, dx, mood, closed) {
    c.fillStyle = '#150C2C';
    if (closed) {
      c.fillRect(dx - 1.7, y, 1.3, 0.5);
      c.fillRect(dx + 0.5, y, 1.3, 0.5);
      return;
    }
    ell(c, dx - 1, y, 0.72, 1.12); c.fill();
    ell(c, dx + 1.2, y, 0.72, 1.12); c.fill();
    if (mood === 'angry') {
      c.strokeStyle = '#150C2C'; c.lineWidth = 0.6;
      c.beginPath(); c.moveTo(dx - 2.1, y - 1.9); c.lineTo(dx - 0.2, y - 1.1);
      c.moveTo(dx + 2.3, y - 1.9); c.lineTo(dx + 0.5, y - 1.1); c.stroke();
    }
  }
  function feet(c, phase, col) {
    const a = Math.sin(phase * Math.PI * 2);
    ell(c, -1.3 - a * 1.7, -0.7 - Math.max(0, -Math.cos(phase * Math.PI * 2)) * 1.2, 1.5, 0.95); ink(c, col, 1.1);
    ell(c, 1.3 + a * 1.7, -0.7 - Math.max(0, Math.cos(phase * Math.PI * 2)) * 1.2, 1.5, 0.95); ink(c, col, 1.1);
  }
  function umbrella(c, t) {
    const col = COLORS.parasol;
    limb(c, 0, -10, 0, -17, STEM, 0.7);
    c.beginPath();
    c.moveTo(-10, -15.5);
    c.bezierCurveTo(-9, -23, -4, -26, 0, -26);
    c.bezierCurveTo(4, -26, 9, -23, 10, -15.5);
    c.quadraticCurveTo(7.5, -17.6, 5, -15.8);
    c.quadraticCurveTo(2.5, -17.6, 0, -15.8);
    c.quadraticCurveTo(-2.5, -17.6, -5, -15.8);
    c.quadraticCurveTo(-7.5, -17.6, -10, -15.5);
    c.closePath();
    ink(c, col);
    c.beginPath();
    c.moveTo(0, -26); c.quadraticCurveTo(-5.4, -23, -5, -15.8); c.quadraticCurveTo(-2.5, -17.6, 0, -15.8);
    c.quadraticCurveTo(2.5, -17.6, 5, -15.8); c.quadraticCurveTo(5.4, -23, 0, -26);
    c.fillStyle = tone(col, 0.35); c.fill();
    c.beginPath();
    c.moveTo(0, -26); c.quadraticCurveTo(-1.8, -22, 0, -15.8); c.quadraticCurveTo(1.8, -22, 0, -26);
    c.fillStyle = tone(col, -0.3); c.fill();
  }

  // Disegna un Nailcap con i piedi in (x, y).
  // kind: walk, fall, glide, climb, jump, stump, rooter, ram, stretch, puff, clinger · t: tempo in tick
  function cap(c, o) {
    const t = o.t || 0;
    const kind = o.kind;
    const blink = (t + (o.id || 0) * 47) % 210 < 7;
    c.save();
    c.translate(o.x, o.y);
    if (o.s) c.scale(o.s, o.s);

    if (o.glow && o.halo !== false) {
      const r = 17 + Math.sin(t / 14) * 1.2;
      const g = c.createRadialGradient(0, -10, 1, 0, -10, r);
      g.addColorStop(0, 'rgba(255, 230, 109, 0.6)');
      g.addColorStop(1, 'rgba(255, 230, 109, 0)');
      c.fillStyle = g;
      c.fillRect(-r, -10 - r, r * 2, r * 2);
    }
    if (o.dir < 0) c.scale(-1, 1);

    const foot = o.clinger ? COLORS.clinger : STEM_SHADE;
    let color = o.glow ? COLORS.glow : BASE;
    let phase = 0.25;

    if (kind === 'climb') {
      // cammina sulla parete: le ventose restano attaccate alla roccia
      c.translate(0.5, -5);
      c.rotate(-Math.PI / 2);
      phase = t / 16;
      color = COLORS.clinger;
    } else if (kind === 'walk') {
      phase = o.walk || 0;
      c.translate(0, -Math.abs(Math.sin(phase * Math.PI * 2)) * 0.7);
      c.rotate(Math.sin(phase * Math.PI * 2) * 0.05);
    } else if (kind === 'fall' || kind === 'jump') {
      phase = t / 12;
      c.rotate(Math.sin(t / 5) * 0.12);
    } else if (kind === 'glide') {
      c.translate(0, -20); c.rotate(Math.sin(t / 16) * 0.13); c.translate(0, 20);
    }

    if (kind === 'stump') {
      // piantato: radici larghe, cappello di pietra piatto, braccia aperte
      limb(c, -2, -2, -6.5, -0.4, STEM_SHADE, 1.5);
      limb(c, 2, -2, 6.5, -0.4, STEM_SHADE, 1.5);
      limb(c, -2, -5, -7.4, -6.6, STEM, 1.5);
      limb(c, 2, -5, 7.4, -6.6, STEM, 1.5);
      stemShape(c, 8, 3.1);
      capShape(c, -8, 7.6, 6.2, COLORS.stump, 0, false);
      c.strokeStyle = tone(COLORS.stump, -0.45); c.lineWidth = 0.7;
      ell(c, 0.4, -12, 3.2, 1.1); c.stroke();
      ell(c, 0.4, -12, 1.3, 0.45); c.stroke();
      eyes(c, -4.8, 0, 'angry', false);
    } else if (kind === 'rooter') {
      const dig = Math.sin(t / 3);
      c.translate(0, -0.6 + dig * 0.6);
      feet(c, 0.25, foot);
      stemShape(c, 8, 2.6);
      eyes(c, -4.6, 0.3, '', false);
      capShape(c, -7.4, 6, 8.6, COLORS.rooter, 0, false);
      c.strokeStyle = tone(COLORS.rooter, -0.4); c.lineWidth = 0.8;   // venature di corteccia
      c.beginPath(); c.moveTo(-2.4, -9.4); c.quadraticCurveTo(-2.2, -12.4, -0.8, -14.4); c.moveTo(2.8, -9.4); c.quadraticCurveTo(2.6, -12, 1.4, -14); c.stroke();
      // vanga
      const py = -dig * 2.6;
      limb(c, 4.8, -11 + py, 4.8, -3 + py, '#E8C79A', 1.1);
      limb(c, 3.4, -11.2 + py, 6.2, -11.2 + py, '#E8C79A', 1.1);
      c.beginPath(); c.moveTo(2.9, -4 + py); c.lineTo(6.7, -4 + py); c.lineTo(6.4, -0.6 + py); c.lineTo(4.8, 1.4 + py); c.lineTo(3.2, -0.6 + py); c.closePath();
      ink(c, '#D5E4EE', 1.2);
      limb(c, 1.8, -5.2, 4.6, -6.6 + py, STEM, 1.1);
    } else if (kind === 'ram') {
      const hit = Math.max(0, Math.sin(t / 3));
      c.translate(hit * 1.4 - 0.7, 0);
      feet(c, t / 18, foot);
      c.rotate(0.16 + hit * 0.14);
      stemShape(c, 8, 2.6);
      eyes(c, -4.8, 0.7, 'angry', false);
      capShape(c, -7, 6.3, 8.8, COLORS.ram, 0.8, false);
      // corna da ariete
      const horn = (hx, hy) => {
        c.lineCap = 'round';
        for (const [col, w] of [[INK, 3.4], ['#FFF1CF', 2]]) {
          c.strokeStyle = col; c.lineWidth = w;
          c.beginPath(); c.moveTo(hx, hy); c.bezierCurveTo(hx + 1.6, hy - 4.6, hx + 6.4, hy - 3.6, hx + 5.6, hy + 0.6); c.stroke();
        }
      };
      horn(-0.6, -12); horn(2.4, -10);
    } else if (kind === 'stretch') {
      // gambo lungo ad anelli e un mattone in mano
      const up = Math.abs(Math.sin(t / 10));
      feet(c, 0.25, foot);
      stemShape(c, 10.5, 2.4);
      c.strokeStyle = COLORS.stretch; c.lineWidth = 0.9;
      c.beginPath(); c.moveTo(-2.4, -2.6); c.lineTo(2.4, -2.6); c.moveTo(-2, -9.2); c.lineTo(2, -9.2); c.stroke();
      eyes(c, -6, 0.6, '', blink);
      capShape(c, -10, 5, 9.6, COLORS.stretch, 0, true);
      const by = -3.4 - up * 1.6;       // blocco chiaro tenuto con due mani, come i gradini della rampa
      c.beginPath(); c.rect(3.4, by - 3, 6, 5.4); ink(c, '#DCD2FA', 1.3);
      c.fillStyle = '#A99BD8'; c.fillRect(3.4, by + 1, 6, 1.4); c.fillRect(6.1, by - 3, 0.7, 4);
      limb(c, 1.6, -5, 4.2, by - 0.4, STEM, 1.1);
    } else if (kind === 'puff') {
      const p = o.prog === undefined ? 0.45 : o.prog;
      const k = 1 + p * 0.85 + (t % 8 < 4 ? 0.07 : 0);
      feet(c, 0.25, foot);
      stemShape(c, 7.5, 2.7);
      eyes(c, -4.2, 0.2, '', t % 8 < 4);
      c.save();
      c.translate(0, -6.6);
      ell(c, 0, -4.7 * k, 5.8 * k, 5 * k); ink(c, COLORS.puff);
      ell(c, 0.8 * k, -2.6 * k, 4.4 * k, 2.6 * k); c.fillStyle = tone(COLORS.puff, -0.2); c.fill();
      ell(c, -2.2 * k, -7 * k, 1.8 * k, 1 * k); c.fillStyle = tone(COLORS.puff, 0.7); c.fill();
      for (const [a, b, r] of [[2.4, -6.4, 0.9], [-3.6, -3.6, 0.8], [0.4, -4.4, 1], [3.8, -3.4, 0.7]]) dot(c, a * k, b * k, r * k, '#FFE3F3');
      c.restore();
    } else {
      // cammina, cade, plana, si arrampica
      const w = 5.9;
      feet(c, phase, foot);
      if (kind === 'clinger') {
        limb(c, -2, -5, -6.6, -8.4, STEM, 1.2); limb(c, 2, -5, 6.6, -8.4, STEM, 1.2);
      }
      if (kind === 'fall' || kind === 'jump') {
        const f = Math.sin(t / 3) * 1.4;
        limb(c, -2, -5, -5.6, -7 + f, STEM, 1.1); limb(c, 2, -5, 5.6, -7 - f, STEM, 1.1);
      }
      if (kind === 'glide') { limb(c, -2, -5, 0, -10, STEM, 1); limb(c, 2, -5, 0, -10, STEM, 1); }
      stemShape(c, 8, 2.5);
      eyes(c, -4.8, 0.7, '', blink);
      if (kind === 'glide') {
        capShape(c, -7, w * 0.8, 6, BASE, 0, false);
        umbrella(c, t);
      } else {
        if (kind === 'clinger') color = COLORS.clinger;
        capShape(c, -7, w, 9.6, color, 0, true);
        if (kind === 'clinger') {
          for (const sx of [-6.9, 6.9]) { ell(c, sx, -8.7, 1.7, 1.7); ink(c, COLORS.clinger, 1.2); dot(c, sx, -8.7, 0.7, '#1D6B3C'); }
        }
        // tratti permanenti sempre leggibili sul cappello
        if (o.clinger && kind === 'walk') {
          c.strokeStyle = COLORS.clinger; c.lineWidth = 1.5; c.lineCap = 'round';
          c.beginPath(); c.moveTo(-5.2, -8); c.quadraticCurveTo(0, -6.4, 5.2, -8); c.stroke();
        }
        if (o.parasol && kind !== 'climb') {
          c.beginPath(); c.moveTo(-2, -15.6); c.lineTo(0, -21.5); c.lineTo(2, -15.6); c.closePath();
          ink(c, COLORS.parasol, 1.2);
        }
      }
    }
    c.restore();
  }

  // Sprout: trampolino su un gambo a molla
  function sprout(c, x, y, g, squash) {
    const h = (4 + 6 * g) * (1 - 0.4 * squash);
    const w = (5 + 8.5 * g) * (1 + 0.22 * squash);
    c.save();
    c.translate(x, y);
    limb(c, -1.5, -1, -6 * g - 1, -0.4, STEM_SHADE, 1.4);
    limb(c, 1.5, -1, 6 * g + 1, -0.4, STEM_SHADE, 1.4);
    c.lineJoin = 'round'; c.lineCap = 'round';
    for (const [col, lw] of [[INK, 3.6], [STEM, 2.1]]) {
      c.strokeStyle = col; c.lineWidth = lw;
      c.beginPath();
      c.moveTo(-3, -0.8);
      for (let i = 1; i <= 4; i++) c.lineTo(i % 2 ? 3 : -3, -0.8 - (h - 1) * i / 4);
      c.stroke();
    }
    capShape(c, -h + 1, w, 3 + 4.5 * g, COLORS.sprout, 0, true);
    c.strokeStyle = '#FFE0C2'; c.lineWidth = 0.9;
    c.beginPath(); c.moveTo(-w * 0.8, -h - 0.6 - 1.2 * g); c.quadraticCurveTo(0, -h - 4 - 5.4 * g, w * 0.8, -h - 0.6 - 1.2 * g); c.stroke();
    c.restore();
  }

  // Mycelink: nodo piantato, con le radici che si allargano e un nucleo acceso
  function link(c, x, y, pulse, paired) {
    c.save();
    c.translate(x, y);
    const r = 9 + 7 * pulse;
    const g = c.createRadialGradient(0, -8, 1, 0, -8, r);
    g.addColorStop(0, `rgba(91, 140, 255, ${paired ? 0.55 : 0.22})`);
    g.addColorStop(1, 'rgba(91, 140, 255, 0)');
    c.fillStyle = g;
    c.fillRect(-r, -8 - r, r * 2, r * 2);
    c.strokeStyle = `rgba(150, 184, 255, ${paired ? 0.45 + 0.5 * pulse : 0.4})`;
    c.lineWidth = 1.2;
    ell(c, 0, -0.5, 10 + 2 * pulse, 2.8); c.stroke();
    for (const [a, b] of [[-7, 0.2], [-4, 0.9], [4, 0.9], [7, 0.2]]) limb(c, a * 0.25, -2.4, a, b, '#9DB9FF', 1.1);
    stemShape(c, 7, 2.6);
    capShape(c, -6.4, 7, 8, COLORS.mycelink, 0, false);
    ell(c, 0, -10.6, 2.5, 2.3); c.strokeStyle = '#DCE7FF'; c.lineWidth = 0.9; c.stroke();
    dot(c, 0, -10.6, 1.1, paired ? '#FFFFFF' : '#9DB9FF');
    c.restore();
  }

  // Icona del ruolo per i pulsanti: la stessa creatura che si vede in campo
  function icon(role, px) {
    const el = document.createElement('canvas');
    const dpr = Math.max(2, Math.min(3, window.devicePixelRatio || 1));
    el.width = el.height = Math.round(px * dpr);
    el.style.width = el.style.height = px + 'px';
    el.setAttribute('aria-hidden', 'true');
    const c = el.getContext('2d');
    const k = px * dpr;
    const u = k / (role === 'parasol' ? 29 : role === 'puff' || role === 'stretch' ? 23.5 : 21.5);
    c.setTransform(u, 0, 0, u, k / 2 - (role === 'ram' ? 1.6 * u : role === 'stretch' ? 1.8 * u : 0), k - 1.8 * u);
    if (role === 'sprout') { c.scale(0.78, 0.92); sprout(c, 0, 0, 1, 0); } else if (role === 'mycelink') link(c, 0, 0, 0, true);
    else cap(c, { x: 0, y: 0, dir: 1, t: 20, glow: role === 'glow', halo: false, kind: { parasol: 'glide', glow: 'walk' }[role] || role });
    return el;
  }

  // ---------- Sfondi ----------
  function bigMushroom(b, x, base, top, R, sw, lean, col, rim, glow, rand) {
    const hx = x + lean;
    b.fillStyle = col;
    b.beginPath();
    b.moveTo(x - sw * 0.8, base);
    b.quadraticCurveTo(x - sw * 0.35 + lean * 0.2, (top + base) / 2, hx - sw * 0.32, top);
    b.lineTo(hx + sw * 0.32, top);
    b.quadraticCurveTo(x + sw * 0.35 + lean * 0.2, (top + base) / 2, x + sw * 0.8, base);
    b.closePath();
    b.fill();
    const capPath = () => {
      b.beginPath();
      b.moveTo(hx - R, top + R * 0.12);
      b.bezierCurveTo(hx - R * 0.98, top - R * 0.42, hx - R * 0.45, top - R * 0.62, hx, top - R * 0.62);
      b.bezierCurveTo(hx + R * 0.45, top - R * 0.62, hx + R * 0.98, top - R * 0.42, hx + R, top + R * 0.12);
      b.quadraticCurveTo(hx, top + R * 0.3, hx - R, top + R * 0.12);
      b.closePath();
    };
    capPath(); b.fill();
    b.save();
    capPath(); b.clip();
    const g = b.createLinearGradient(0, top - R * 0.62, 0, top + R * 0.25);
    g.addColorStop(0, rgba(glow, rim));
    g.addColorStop(0.55, rgba(glow, rim * 0.18));
    g.addColorStop(1, rgba(glow, 0));
    b.fillStyle = g;
    b.fillRect(hx - R, top - R, R * 2, R * 1.4);
    // lamelle sotto il cappello
    b.fillStyle = 'rgba(0, 0, 0, 0.28)';
    b.beginPath(); b.ellipse(hx, top + R * 0.17, R * 0.9, R * 0.13, 0, 0, Math.PI * 2); b.fill();
    b.strokeStyle = rgba(glow, rim * 0.35); b.lineWidth = 0.7;
    for (let i = -6; i <= 6; i++) { b.beginPath(); b.moveTo(hx + i * R * 0.03, top + R * 0.06); b.lineTo(hx + i * R * 0.14, top + R * 0.3); b.stroke(); }
    // macchie luminose
    for (let i = 0; i < 7; i++) {
      const a = 0.35 + rand() * 2.44, q = 0.3 + rand() * 0.55, r = R * (0.03 + rand() * 0.05);
      b.fillStyle = rgba(glow, rim * 0.75);
      b.beginPath(); b.ellipse(hx - Math.cos(a) * R * q, top - Math.sin(a) * R * 0.5 * q, r * 1.3, r, 0, 0, Math.PI * 2); b.fill();
    }
    b.restore();
  }

  function trunk(b, x, y0, base, w, col, rim, glow, rand) {
    b.fillStyle = col;
    b.beginPath();
    b.moveTo(x - w * 0.5, y0);
    b.bezierCurveTo(x - w * 0.42, base - 110, x - w * 0.5, base - 50, x - w * 1.5, base + 8);
    b.lineTo(x + w * 1.6, base + 8);
    b.bezierCurveTo(x + w * 0.5, base - 50, x + w * 0.4, base - 110, x + w * 0.5, y0);
    b.closePath();
    b.fill();
    b.strokeStyle = rgba(glow, rim * 0.5); b.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      const dx = (-0.36 + i * 0.18) * w;
      b.beginPath(); b.moveTo(x + dx, y0);
      b.bezierCurveTo(x + dx + (rand() - 0.5) * 8, base - 140, x + dx * 0.8, base - 60, x + dx * 3, base + 8); b.stroke();
    }
    b.strokeStyle = rgba(glow, rim * 1.5); b.lineWidth = 1.4;
    b.beginPath(); b.moveTo(x - w * 0.47, y0); b.bezierCurveTo(x - w * 0.4, base - 110, x - w * 0.48, base - 50, x - w * 1.45, base + 8); b.stroke();
    // funghi a mensola sul tronco
    for (let i = 0; i < 4; i++) {
      const y = 50 + rand() * 130, sd = rand() < 0.5 ? -1 : 1, r = 5 + rand() * 7;
      b.fillStyle = rgba(glow, rim * 1.7);
      b.beginPath(); b.ellipse(x + sd * w * 0.42, y, r, r * 0.42, 0, Math.PI, 0); b.fill();
    }
  }

  function hills(b, X0, X1, Y1, y, amp, col, rand) {
    const p = rand() * 6, q = rand() * 6;
    b.fillStyle = col;
    b.beginPath();
    b.moveTo(X0, Y1);
    for (let x = X0; x <= X1 + 8; x += 8) b.lineTo(x, y + Math.sin(x * 0.011 + p) * amp + Math.sin(x * 0.027 + q) * amp * 0.35);
    b.lineTo(X1 + 8, Y1);
    b.closePath();
    b.fill();
  }

  function dandelion(b, x, base, top, R, col, glow, a, rand) {
    b.strokeStyle = col; b.lineWidth = 2.2; b.lineCap = 'round';
    b.beginPath(); b.moveTo(x - 10, base); b.quadraticCurveTo(x - 6, (top + base) / 2, x, top); b.stroke();
    b.lineWidth = 0.7;
    for (let i = 0; i < 30; i++) {
      const an = (i / 30) * Math.PI * 2, r = R * (0.82 + rand() * 0.2);
      const ex = x + Math.cos(an) * r, ey = top + Math.sin(an) * r;
      b.strokeStyle = rgba(glow, a * 0.6);
      b.beginPath(); b.moveTo(x, top); b.lineTo(ex, ey); b.stroke();
      b.fillStyle = rgba(glow, a);
      b.beginPath(); b.arc(ex, ey, 1.3, 0, Math.PI * 2); b.fill();
    }
    b.fillStyle = col; b.beginPath(); b.arc(x, top, R * 0.17, 0, Math.PI * 2); b.fill();
  }

  function spikes(b, X0, X1, y, dir, len, step, col, rim, glow, rand) {
    for (let x = X0; x < X1; x += step * (0.6 + rand() * 0.8)) {
      const w = step * (0.45 + rand() * 0.6), l = len * (0.3 + rand() * 0.9);
      b.fillStyle = col;
      b.beginPath(); b.moveTo(x - w, y);
      b.quadraticCurveTo(x - w * 0.25, y + dir * l * 0.35, x, y + dir * l);
      b.quadraticCurveTo(x + w * 0.25, y + dir * l * 0.35, x + w, y);
      b.closePath(); b.fill();
      b.strokeStyle = rgba(glow, rim); b.lineWidth = 1;
      b.beginPath(); b.moveTo(x - w, y); b.quadraticCurveTo(x - w * 0.25, y + dir * l * 0.35, x, y + dir * l); b.stroke();
    }
  }

  function crystals(b, x, y, s, glow, a, rand) {
    const g = b.createRadialGradient(x, y - 8 * s, 1, x, y - 8 * s, 34 * s);
    g.addColorStop(0, rgba(glow, a * 0.5)); g.addColorStop(1, rgba(glow, 0));
    b.fillStyle = g; b.fillRect(x - 34 * s, y - 42 * s, 68 * s, 68 * s);
    for (const k of [-1.1, 0.9, -0.35, 0.3]) {
      const h = (12 + rand() * 14) * s, w = 3 * s;
      b.save(); b.translate(x + k * 7 * s, y); b.rotate(k * 0.35);
      b.fillStyle = rgba(glow, a * 0.75);
      b.beginPath(); b.moveTo(-w, 0); b.lineTo(-w, -h * 0.75); b.lineTo(0, -h); b.lineTo(0, 0); b.closePath(); b.fill();
      b.fillStyle = rgba(glow, a * 0.4);
      b.beginPath(); b.moveTo(w, 0); b.lineTo(w, -h * 0.72); b.lineTo(0, -h); b.lineTo(0, 0); b.closePath(); b.fill();
      b.restore();
    }
  }

  function haze(b, X0, X1, y0, y1, col, a) {
    const g = b.createLinearGradient(0, y0, 0, y1);
    const c = hex(col);
    g.addColorStop(0, rgba(c, 0)); g.addColorStop(1, rgba(c, a));
    b.fillStyle = g; b.fillRect(X0, y0, X1 - X0, y1 - y0);
  }

  // Dipinge lo sfondo del mondo nel rettangolo X0..X1, Y0..Y1 (coordinate di gioco, terreno attorno a base)
  function scene(b, world, X0, Y0, X1, Y1, base, seed) {
    const T = THEMES[world] || THEMES[1];
    const rand = rng(seed);
    const w = X1 - X0;
    const each = (step, fn) => { const n = Math.max(2, Math.round(w / step)); for (let i = 0; i < n; i++) fn(X0 + (i + 0.5 + (rand() - 0.5) * 0.7) * w / n, i); };
    const g = b.createLinearGradient(0, Math.max(Y0, -60), 0, base);
    g.addColorStop(0, T.sky[0]); g.addColorStop(0.5, T.sky[1]); g.addColorStop(1, T.sky[2]);
    b.fillStyle = g;
    b.fillRect(X0, Y0, w, Y1 - Y0);
    for (let i = 0; i < w / 9; i++) {
      b.fillStyle = rgba(T.glow, 0.12 + rand() * 0.4);
      const r = 0.4 + rand() * 0.5;
      b.beginPath(); b.arc(X0 + rand() * w, Y0 + rand() * (base * 0.7 - Y0), r, 0, Math.PI * 2); b.fill();
    }

    if (world === 3) {
      // luna, nuvole tirate dal vento, colline e soffioni giganti
      const mx = X0 + w * (0.62 + rand() * 0.2), my = 58;
      const h = b.createRadialGradient(mx, my, 10, mx, my, 130);
      h.addColorStop(0, 'rgba(214, 232, 255, 0.42)'); h.addColorStop(1, 'rgba(214, 232, 255, 0)');
      b.fillStyle = h; b.fillRect(mx - 130, my - 130, 260, 260);
      b.fillStyle = '#B9CCEE'; b.beginPath(); b.arc(mx, my, 27, 0, Math.PI * 2); b.fill();
      b.fillStyle = 'rgba(120, 146, 196, 0.45)';
      for (const [a, c, r] of [[-9, -7, 6], [8, 5, 8], [-4, 12, 4], [11, -12, 3.4]]) { b.beginPath(); b.arc(mx + a, my + c, r, 0, Math.PI * 2); b.fill(); }
      for (let i = 0; i < 9; i++) {
        const y = 24 + rand() * 120, x = X0 + rand() * w, l = 60 + rand() * 110;
        const cg = b.createLinearGradient(x - l, 0, x + l, 0);
        cg.addColorStop(0, 'rgba(160, 190, 235, 0)'); cg.addColorStop(0.5, 'rgba(160, 190, 235, 0.2)'); cg.addColorStop(1, 'rgba(160, 190, 235, 0)');
        b.fillStyle = cg;
        b.beginPath(); b.ellipse(x, y, l, 3 + rand() * 5, 0, 0, Math.PI * 2); b.fill();
      }
      hills(b, X0, X1, Y1, base - 104, 20, T.far, rand);
      haze(b, X0, X1, base - 130, base, T.haze, 0.35);
      each(120, (x) => dandelion(b, x, base, 90 + rand() * 60, 15 + rand() * 9, T.mid, T.glow, 0.3, rand));
      hills(b, X0, X1, Y1, base - 62, 16, T.mid, rand);
      each(230, (x) => dandelion(b, x, base, 60 + rand() * 60, 24 + rand() * 10, T.near, T.glow, 0.42, rand));
      hills(b, X0, X1, Y1, base - 22, 9, T.near, rand);
    } else if (world === 2) {
      // tronchi e radici alte
      for (let i = 0; i < 4; i++) {
        const x = X0 + rand() * w, s = 26 + rand() * 40;
        const lg = b.createLinearGradient(0, Y0, 0, base);
        lg.addColorStop(0, rgba(T.glow, 0.13)); lg.addColorStop(1, rgba(T.glow, 0));
        b.fillStyle = lg;
        b.beginPath(); b.moveTo(x, Y0); b.lineTo(x + s, Y0); b.lineTo(x + s * 0.6 - 90, base); b.lineTo(x - 130, base); b.closePath(); b.fill();
      }
      each(95, (x) => trunk(b, x, Y0, base, 18 + rand() * 12, T.far, 0.07, T.glow, rand));
      haze(b, X0, X1, base - 190, base, T.haze, 0.5);
      each(240, (x) => trunk(b, x, Y0, base, 38 + rand() * 18, T.mid, 0.13, T.glow, rand));
      b.lineCap = 'round';
      each(150, (x) => {           // radici ad arco in primo piano
        const r = 50 + rand() * 60, hh = 50 + rand() * 70;
        b.strokeStyle = T.near; b.lineWidth = 9 + rand() * 8;
        b.beginPath(); b.moveTo(x - r, base + 6); b.bezierCurveTo(x - r * 0.7, base - hh * 1.3, x + r * 0.6, base - hh * 1.3, x + r, base + 6); b.stroke();
        b.strokeStyle = rgba(T.glow, 0.16); b.lineWidth = 1.2;
        b.beginPath(); b.moveTo(x - r - 4, base + 4); b.bezierCurveTo(x - r * 0.7 - 2, base - hh * 1.3 - 5, x + r * 0.6, base - hh * 1.3 - 5, x + r, base); b.stroke();
      });
    } else if (world === 4) {
      // caverna: stalattiti, colonne e cristalli
      const v = b.createRadialGradient(X0 + w * 0.5, 130, 20, X0 + w * 0.5, 130, w * 0.6);
      v.addColorStop(0, 'rgba(150, 82, 62, 0.4)'); v.addColorStop(1, 'rgba(150, 82, 62, 0)');
      b.fillStyle = v; b.fillRect(X0, Y0, w, Y1 - Y0);
      const roof = Math.max(Y0, 0);
      spikes(b, X0, X1, roof, 1, 150, 34, T.far, 0.08, T.glow, rand);
      spikes(b, X0, X1, base, -1, 130, 38, T.far, 0.08, T.glow, rand);
      haze(b, X0, X1, base - 150, base, T.haze, 0.45);
      each(170, (x) => crystals(b, x, base - 20 - rand() * 30, 1.3 + rand() * 0.8, rand() < 0.5 ? T.glow : [150, 200, 255], 0.42, rand));
      spikes(b, X0, X1, roof, 1, 105, 46, T.near, 0.14, T.glow, rand);
      spikes(b, X0, X1, base, -1, 70, 44, T.near, 0.14, T.glow, rand);
    } else if (world === 5) {
      // rete di micelio: nodi e fili luminosi tra grandi funghi rosa
      each(120, (x) => bigMushroom(b, x, base, 70 + rand() * 70, 30 + rand() * 18, 12, (rand() - 0.5) * 20, T.far, 0.16, T.glow, rand));
      haze(b, X0, X1, base - 180, base, T.haze, 0.5);
      const nodes = [];
      for (let i = 0; i < w / 26; i++) nodes.push([X0 + rand() * w, Y0 + 6 + rand() * (base - Y0 - 20)]);
      b.lineCap = 'round';
      nodes.forEach((p, i) => {
        nodes.map((q, j) => [Math.hypot(p[0] - q[0], p[1] - q[1]), j]).sort((m, n) => m[0] - n[0]).slice(1, 4).forEach(([d, j]) => {
          if (d > 130 || j < i) return;
          const q = nodes[j], ox = (rand() - 0.5) * 26, oy = (rand() - 0.5) * 26 + 8;
          for (const [lw, a] of [[3.4, 0.05], [0.9, 0.3]]) {
            b.strokeStyle = rgba(T.glow, a); b.lineWidth = lw;
            b.beginPath(); b.moveTo(p[0], p[1]); b.quadraticCurveTo((p[0] + q[0]) / 2 + ox, (p[1] + q[1]) / 2 + oy, q[0], q[1]); b.stroke();
          }
        });
        const ng = b.createRadialGradient(p[0], p[1], 0, p[0], p[1], 9);
        ng.addColorStop(0, rgba(T.glow, 0.55)); ng.addColorStop(0.25, rgba(T.glow, 0.2)); ng.addColorStop(1, rgba(T.glow, 0));
        b.fillStyle = ng; b.fillRect(p[0] - 9, p[1] - 9, 18, 18);
      });
      each(280, (x) => bigMushroom(b, x, base, 95 + rand() * 50, 52 + rand() * 26, 22, (rand() - 0.5) * 24, T.near, 0.26, T.glow, rand));
    } else {
      // sottobosco: funghi giganti su tre piani di profondità
      each(74, (x) => bigMushroom(b, x, base, 90 + rand() * 70, 20 + rand() * 14, 6, (rand() - 0.5) * 14, T.far, 0.14, T.glow, rand));
      haze(b, X0, X1, base - 190, base, T.haze, 0.5);
      each(130, (x) => bigMushroom(b, x, base, 66 + rand() * 60, 38 + rand() * 18, 12, (rand() - 0.5) * 26, T.mid, 0.26, T.glow, rand));
      haze(b, X0, X1, base - 120, base, T.haze, 0.28);
      each(300, (x) => bigMushroom(b, x, base, 50 + rand() * 60, 66 + rand() * 24, 24, (rand() - 0.5) * 30, T.near, 0.34, T.glow, rand));
    }

    // radici e liane che pendono dall'alto (non nel cielo aperto)
    if (world !== 3 && world !== 4) {
      b.lineCap = 'round';
      each(62, (x) => {
        const len = 18 + rand() * 60 - Math.min(0, Y0) * 0.7, dx = (rand() - 0.5) * 24;
        b.strokeStyle = T.near; b.lineWidth = 1.4 + rand() * 3;
        b.beginPath(); b.moveTo(x, Y0); b.bezierCurveTo(x + dx, Y0 + len * 0.4, x - dx, Y0 + len * 0.7, x + dx * 0.4, Y0 + len); b.stroke();
        b.fillStyle = rgba(T.glow, 0.5); b.beginPath(); b.arc(x + dx * 0.4, Y0 + len + 1, 1.3, 0, Math.PI * 2); b.fill();
      });
    }
    // nebbia scura in basso: dove manca il terreno si capisce che è un vuoto
    haze(b, X0, X1, base - 70, base, '#04050E', 0.96);
    b.fillStyle = 'rgba(4, 5, 14, 0.96)';
    b.fillRect(X0, base, w, Math.max(0, Y1 - base));
  }

  // ---------- Roccia ----------
  // Dipinge una volta sola la materia del terreno (strati, sassi, radici, cristalli, micelio)
  function rockTexture(world, W, H, seed) {
    const T = THEMES[world] || THEMES[1];
    const rand = rng(seed + 991);
    const el = document.createElement('canvas');
    const full = H;
    H += DEEP;      // un po' di roccia in più, per continuare sotto il campo senza ripetizioni
    el.width = W * TS; el.height = H * TS;
    const b = el.getContext('2d', { willReadFrequently: true });
    b.scale(TS, TS);
    const g = b.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, rgba(T.rock[0], 1)); g.addColorStop(1, rgba(T.rock[1], 1));
    b.fillStyle = g; b.fillRect(0, 0, W, H);
    // chiazze morbide
    for (let i = 0; i < 90; i++) {
      b.fillStyle = rand() < 0.5 ? 'rgba(0, 0, 0, 0.09)' : rgba(T.stone, 0.1);
      b.beginPath(); b.ellipse(rand() * W, rand() * H, 16 + rand() * 40, 5 + rand() * 14, (rand() - 0.5) * 0.5, 0, Math.PI * 2); b.fill();
    }
    b.lineCap = 'round';
    // strati di sedimento
    for (let y = 8; y < H; y += (world === 3 ? 9 : 22) + rand() * 9) {
      b.strokeStyle = world === 3 ? rgba(T.vein, 0.2) : 'rgba(0, 0, 0, 0.16)';
      b.lineWidth = 0.8 + rand() * 1.6;
      const p = rand() * 6;
      b.beginPath();
      for (let x = 0; x <= W; x += 10) { const yy = y + Math.sin(x * 0.018 + p) * 5 + Math.sin(x * 0.05 + p * 2) * 1.5; if (x) b.lineTo(x, yy); else b.moveTo(x, yy); }
      b.stroke();
    }
    // sassi con luce dall'alto
    for (let i = 0; i < (world === 2 ? 90 : 170); i++) {
      const x = rand() * W, y = rand() * H, r = 1.6 + rand() * rand() * 9, n = 6 + Math.floor(rand() * 3), rot = rand() * 6;
      const pts = [];
      for (let k = 0; k < n; k++) { const a = rot + k / n * Math.PI * 2, q = r * (0.75 + rand() * 0.35); pts.push([x + Math.cos(a) * q * 1.3, y + Math.sin(a) * q * 0.85]); }
      const poly = (dy) => { b.beginPath(); pts.forEach((p, k) => (k ? b.lineTo(p[0], p[1] + dy) : b.moveTo(p[0], p[1] + dy))); b.closePath(); };
      poly(1.1); b.fillStyle = 'rgba(0, 0, 0, 0.3)'; b.fill();
      poly(0); b.fillStyle = rgba(T.stone, 0.32 + rand() * 0.25); b.fill();
      b.save(); poly(0); b.clip(); poly(1.3); b.strokeStyle = 'rgba(255, 255, 255, 0.13)'; b.lineWidth = 1; b.stroke(); b.restore();
    }
    // radici (mondi 1 e 2) o fili di micelio (1 e 5)
    const thread = (x, y, len, lw, a, col, depth) => {
      let an = rand() * Math.PI * 2;
      b.strokeStyle = rgba(col, a); b.lineWidth = lw;
      b.beginPath(); b.moveTo(x, y);
      for (let k = 0; k < len; k++) {
        an += (rand() - 0.5) * 0.9; x += Math.cos(an) * 6; y += Math.sin(an) * 4; b.lineTo(x, y);
      }
      b.stroke();
      if (depth > 0) { thread(x, y, len * 0.6, lw * 0.7, a, col, depth - 1); thread(x, y, len * 0.5, lw * 0.7, a, col, depth - 1); }
      else if (world !== 2) { b.fillStyle = rgba(col, Math.min(1, a * 1.7)); b.beginPath(); b.arc(x, y, 1.1, 0, Math.PI * 2); b.fill(); }
    };
    const count = { 1: 16, 2: 26, 3: 4, 4: 6, 5: 34 }[world] || 12;
    for (let i = 0; i < count; i++) {
      const x = rand() * W, y = rand() * H;
      if (world === 2) thread(x, y, 14, 3.4, 0.42, T.vein, 2);
      else thread(x, y, 9, 0.9, world === 5 ? 0.5 : 0.34, T.vein, 2);
    }
    if (world === 4) for (let i = 0; i < 20; i++) crystals(b, rand() * W, rand() * H, 0.4 + rand() * 0.45, rand() < 0.6 ? T.glow : [150, 200, 255], 0.75, rand);
    return { canvas: el, data: b.getImageData(0, 0, W * TS, full * TS).data, W, H: full, theme: T };
  }

  // Ridipinge una zona del terreno (coordinate di gioco). orig = terreno all'inizio del livello:
  // dove la roccia è stata scavata resta il fondo buio del cunicolo.
  function terrain(tctx, rock, mask, orig, x0, y0, w, h) {
    const { W, H, data, theme: T } = rock;
    x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0);
    const x1 = Math.min(W, x0 + w), y1 = Math.min(H, y0 + h);
    if (x1 <= x0 || y1 <= y0) return;
    const img = tctx.createImageData((x1 - x0) * TS, (y1 - y0) * TS);
    const d = img.data, iw = img.width, tw = W * TS;
    const hard = (x, y) => { const m = mask[y * W + x]; return m === 1 || m === 2; };
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const k = y * W + x, m = mask[k];
        if (m === 3 || (!m && !orig[k])) continue;
        let up = 0, dn = 0, le = 0, ri = 0;
        if (m) {
          while (up < 9 && y - up - 1 >= 0 && hard(x, y - up - 1)) up++;
          if (y - up - 1 < 0) up = 9;
          while (dn < 4 && y + dn + 1 < H && hard(x, y + dn + 1)) dn++;
          if (y + dn + 1 >= H) dn = 4;
          while (le < 3 && x - le - 1 >= 0 && hard(x - le - 1, y)) le++;
          if (x - le - 1 < 0) le = 3;
          while (ri < 3 && x + ri + 1 < W && hard(x + ri + 1, y)) ri++;
          if (x + ri + 1 >= W) ri = 3;
        }
        const grown = up < 9 && !orig[(y - up - 1) * W + x];   // superficie originale: ha il muschio
        for (let sy = 0; sy < TS; sy++) {
          for (let sx = 0; sx < TS; sx++) {
            const hx = x * TS + sx, hy = y * TS + sy;
            const p = ((y - y0) * TS + sy) * iw * 4 + ((x - x0) * TS + sx) * 4;
            const q = (hy * tw + hx) * 4;
            let r = data[q], g = data[q + 1], bl = data[q + 2], a = 255;
            if (!m) {                       // fondo del cunicolo scavato
              r *= 0.3; g *= 0.28; bl *= 0.36; a = 205;
            } else if (m === 2) {           // rampa di Stretch: gradini chiari
              const top = up * TS + sy;
              const s = top < 2 ? 1.08 : top < 5 ? 0.88 : 0.68;
              const seam = ((hx + (y % 4 < 2 ? 0 : 6)) % 12) === 0 ? 0.8 : 1;
              r = 226 * s * seam; g = 214 * s * seam; bl = 250 * s * seam;
            } else {
              const u = up * TS + sy, dd = dn * TS + (TS - 1 - sy), side = Math.min(le * TS + sx, ri * TS + TS - 1 - sx);
              const moss = 5 + Math.sin(hx * 0.11) * 1.6 + Math.sin(hx * 0.37 + 1) * 1.5 + (((hx * 7919) >> 3) % 5) * 0.45;
              if (up < 9 && grown && u < moss) {
                const c = u < 2 ? T.edge[0] : u < moss - 2 ? T.edge[1] : T.edge[2];
                r = c[0]; g = c[1]; bl = c[2];
              } else {
                let l = 1.12;
                if (up < 9 && grown) l *= 0.62 + Math.min(0.38, (u - moss) * 0.045);   // ombra sotto il muschio
                if (up < 9 && !grown && u < 3) l *= u < 2 ? 2.1 : 1.5;                  // terra appena scavata
                if (side < 2) l *= 1.5; else if (side < 5) l *= 0.8;
                r *= l; g *= l; bl *= l;
                if (dd < 2) { r = T.under[0]; g = T.under[1]; bl = T.under[2]; } else if (dd < 8) { const s = 0.6 + dd * 0.05; r *= s; g *= s; bl *= s; }
              }
            }
            d[p] = r; d[p + 1] = g; d[p + 2] = bl; d[p + 3] = a;
          }
        }
      }
    }
    tctx.putImageData(img, x0 * TS, y0 * TS);
  }

  // Prolunga la roccia oltre il campo (barre sopra/sotto o ai lati), sfumandola nel buio
  function outside(b, rock, mask, X0, Y0, X1, Y1) {
    const { W, H, canvas, theme: T } = rock;
    const solid = (x, y) => mask[y * W + x] === 1;
    const runs = (n, test) => { const out = []; let s = -1; for (let i = 0; i <= n; i++) { const on = i < n && test(i); if (on && s < 0) s = i; if (!on && s >= 0) { out.push([s, i]); s = -1; } } return out; };
    const shade = (x, y, w, h, gx0, gy0, gx1, gy1) => {
      const g = b.createLinearGradient(gx0, gy0, gx1, gy1);
      g.addColorStop(0, 'rgba(5, 5, 14, 0)'); g.addColorStop(1, 'rgba(5, 5, 14, 0.94)');
      b.fillStyle = g; b.fillRect(x, y, w, h);
    };
    for (const [y, end, sgn] of [[H - 1, Y1, 1], [0, Y0, -1]]) {
      const len = Math.min(DEEP, Math.abs(end - (sgn > 0 ? H : 0)));
      if (len < 1) continue;
      for (const [a, z] of runs(W, (x) => solid(x, y))) {
        if (sgn > 0) b.drawImage(canvas, a * TS, H * TS, (z - a) * TS, len * TS, a, H, z - a, len);
        else {
          b.save();
          b.scale(1, -1);
          b.drawImage(canvas, a * TS, 0, (z - a) * TS, len * TS, a, 0, z - a, len);
          b.restore();
        }
        const ed = sgn > 0 ? H : 0;
        shade(a, sgn > 0 ? H : -len, z - a, len, 0, ed, 0, ed + sgn * len);
      }
    }
    for (const [x, end, sgn] of [[W - 1, X1, 1], [0, X0, -1]]) {
      const len = Math.min(W, Math.abs(end - (sgn > 0 ? W : 0)));
      if (len < 1) continue;
      for (const [a, z] of runs(H, (y) => solid(x, y))) {
        b.save();
        b.translate(sgn > 0 ? 2 * W : 0, 0); b.scale(-1, 1);
        const sx = sgn > 0 ? W - len : 0;
        b.drawImage(canvas, sx * TS, a * TS, len * TS, (z - a) * TS, sx, a, len, z - a);
        b.restore();
        const X = sgn > 0 ? W : -len;
        if (a > 0) { b.fillStyle = rgba(T.edge[1], 1); b.fillRect(X, a, len, 3); b.fillStyle = rgba(T.edge[0], 1); b.fillRect(X, a, len, 1); }
        shade(X, a, len, z - a, sgn > 0 ? W : 0, 0, (sgn > 0 ? W : 0) + sgn * Math.min(len, 130), 0);
      }
    }
  }

  // ---------- Vegetazione sulle superfici ----------
  function plants(world, mask, W, H, seed, avoid) {
    const rand = rng(seed + 313);
    const out = [];
    for (let y = 9; y < H - 2; y++) {
      let next = 3 + Math.floor(rand() * 9);
      for (let x = 2; x < W - 2; x++) {
        const k = y * W + x;
        const top = mask[k] === 1 && !mask[k - W] && mask[k - 1] === 1 && mask[k + 1] === 1;
        const bottom = mask[k] === 1 && !mask[k + W] && mask[k - 1] === 1 && mask[k + 1] === 1;
        if (!top && !bottom) continue;
        if (--next > 0) continue;
        next = (bottom ? 13 : 7) + Math.floor(rand() * 13);
        if (avoid.some((a) => Math.abs(a - x) < 28) && top) continue;
        out.push({ x, y, up: top, s: 0.6 + rand() * 0.7, v: Math.floor(rand() * 4), r: rand() });
      }
    }
    return out;
  }
  function drawPlants(b, world, list, mask, W) {
    const T = THEMES[world] || THEMES[1];
    b.lineCap = 'round';
    for (const p of list) {
      if (mask[p.y * W + p.x] !== 1) continue;
      const x = p.x + 0.5, s = p.s;
      if (!p.up) {                        // radichette o stalattiti sotto le sporgenze
        const y = p.y + 1, l = 3 + 7 * s;
        if (world === 4) {
          b.fillStyle = rgba(T.under, 0.9); b.beginPath(); b.moveTo(x - 2, y); b.lineTo(x, y + l); b.lineTo(x + 2, y); b.closePath(); b.fill();
        } else {
          b.strokeStyle = rgba(T.under, 0.85); b.lineWidth = 0.9;
          b.beginPath(); b.moveTo(x, y); b.quadraticCurveTo(x + (p.r - 0.5) * 7, y + l * 0.5, x + (p.r - 0.5) * 4, y + l); b.stroke();
          if (p.v === 0) { b.fillStyle = rgba(T.glow, 0.8); b.beginPath(); b.arc(x + (p.r - 0.5) * 4, y + l, 0.9, 0, Math.PI * 2); b.fill(); }
        }
        continue;
      }
      const y = p.y + 0.5;
      const blade = (dx, h, col, lw) => { b.strokeStyle = col; b.lineWidth = lw; b.beginPath(); b.moveTo(x + dx * 0.3, y); b.quadraticCurveTo(x + dx * 0.4, y - h * 0.6, x + dx, y - h); b.stroke(); };
      if (world === 4) {
        if (p.v < 2) { b.fillStyle = rgba(T.stone, 1); b.beginPath(); b.ellipse(x, y, 2.6 * s, 1.8 * s, 0, Math.PI, 0); b.fill(); } else {
          const c = p.v === 2 ? T.glow : [150, 200, 255];
          for (const [dx, h] of [[-1.6, 4], [0.2, 6.5], [1.8, 3.4]]) { b.fillStyle = rgba(c, 0.85); b.beginPath(); b.moveTo(x + dx - 1, y); b.lineTo(x + dx * 1.4, y - h * s); b.lineTo(x + dx + 1, y); b.closePath(); b.fill(); }
        }
      } else if (world === 5 || (world === 1 && p.v === 0)) {
        blade((p.r - 0.5) * 4, 6 * s, rgba(T.edge[1], 1), 0.8);          // filo con spora luminosa
        b.fillStyle = rgba(T.glow, 0.25); b.beginPath(); b.arc(x + (p.r - 0.5) * 4, y - 6 * s, 2.3, 0, Math.PI * 2); b.fill();
        b.fillStyle = rgba(T.edge[0], 1); b.beginPath(); b.arc(x + (p.r - 0.5) * 4, y - 6 * s, 1, 0, Math.PI * 2); b.fill();
        if (world === 5) blade(-2.4, 3 * s, rgba(T.edge[1], 1), 0.8);
      } else {
        const lean = world === 3 ? 3 : 0;
        blade(-2.6 + lean, 4.4 * s, rgba(T.edge[2], 1), 1.1);
        blade(2.6 + lean, 4.8 * s, rgba(T.edge[1], 1), 1);
        blade(0.4 + lean, 6.6 * s, rgba(T.edge[1], 1), 1);
        if (world === 2 && p.v === 1) { b.strokeStyle = rgba(T.edge[0], 1); b.lineWidth = 0.9; b.beginPath(); b.moveTo(x, y); b.lineTo(x, y - 5 * s); b.arc(x + 1.3, y - 5 * s, 1.3, Math.PI, Math.PI * 2.4); b.stroke(); }
      }
    }
  }

  // ---------- Ingresso e uscita ----------
  // Baccello di spore: scaglie, foglie in cima e bocca luminosa verso il basso
  function entrance(c, cx, cy, top, tick) {
    const glow = 0.6 + 0.4 * Math.sin(tick / 20);
    for (const [col, lw] of [[INK, 5], ['#5B4592', 3], ['#8468C8', 0.9]]) {
      c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round';
      c.beginPath(); c.moveTo(cx, top); c.quadraticCurveTo(cx + 5, (top + cy) / 2, cx, cy - 13); c.stroke();
    }
    // cono di luce
    const g = c.createLinearGradient(0, cy + 10, 0, cy + 38);
    g.addColorStop(0, `rgba(122, 246, 246, ${0.34 * glow})`); g.addColorStop(1, 'rgba(122, 246, 246, 0)');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(cx - 7, cy + 11); c.lineTo(cx + 7, cy + 11); c.lineTo(cx + 15, cy + 38); c.lineTo(cx - 15, cy + 38); c.closePath(); c.fill();
    const body = () => { c.beginPath(); c.moveTo(cx, cy - 17); c.bezierCurveTo(cx + 13, cy - 14, cx + 21, cy + 2, cx + 9, cy + 13); c.lineTo(cx - 9, cy + 13); c.bezierCurveTo(cx - 21, cy + 2, cx - 13, cy - 14, cx, cy - 17); c.closePath(); };
    const bg = c.createLinearGradient(cx - 16, cy - 12, cx + 14, cy + 12);
    bg.addColorStop(0, '#86B4F2'); bg.addColorStop(0.45, '#4560B8'); bg.addColorStop(1, '#1F2766');
    body(); ink(c, bg, 2.2);
    c.strokeStyle = 'rgba(24, 14, 52, 0.75)'; c.lineWidth = 1.1;
    for (const k of [-10, -4, 4, 10]) { c.beginPath(); c.moveTo(cx, cy - 16); c.quadraticCurveTo(cx + k * 1.7, cy - 3, cx + k * 0.75, cy + 12); c.stroke(); }
    c.fillStyle = 'rgba(255, 255, 255, 0.28)';
    c.beginPath(); c.ellipse(cx - 7.5, cy - 5, 1.8, 5, 0.35, 0, Math.PI * 2); c.fill();
    for (const [a, b] of [[-3, -2], [3, 3], [-6, 4], [7, -4], [1, -9]]) dot(c, cx + a, cy + b, 0.9, `rgba(122, 246, 246, ${0.35 + 0.6 * glow})`);
    // foglie
    for (const k of [-1, 1, 0]) {
      c.beginPath(); c.moveTo(cx, cy - 18); c.quadraticCurveTo(cx + k * 10 - 3, cy - 18, cx + k * 12, cy - 8 + (k ? 0 : 1)); c.quadraticCurveTo(cx + k * 5 + 3, cy - 10, cx, cy - 18); c.closePath();
      ink(c, k ? '#7A55D8' : '#A07CF2', 1.3);
    }
    ell(c, cx, cy + 12.5, 9, 3.4); ink(c, '#120A26', 1.6);
    c.strokeStyle = `rgba(122, 246, 246, ${0.45 + 0.55 * glow})`; c.lineWidth = 1.6; c.stroke();
    ell(c, cx, cy + 12.8, 5.4, 1.7); c.fillStyle = `rgba(122, 246, 246, ${0.35 * glow})`; c.fill();
  }

  // Cerchio delle fate: porta ad arco scavata in un grande fungo, con luce e funghetti
  function exit(c, ex, ey, tick, scale) {
    const x = 0, y = 0;
    c.save();
    c.translate(ex, ey);
    c.scale(scale, scale);
    const glow = 0.5 + 0.5 * Math.sin(tick / 15);
    const halo = c.createRadialGradient(x, y - 17, 4, x, y - 17, 54);
    halo.addColorStop(0, `rgba(61, 232, 240, ${0.34 + 0.12 * glow})`); halo.addColorStop(1, 'rgba(61, 232, 240, 0)');
    c.fillStyle = halo; c.fillRect(x - 54, y - 71, 108, 72);
    // gambo del fungo-casa
    c.beginPath();
    c.moveTo(x - 20, y + 1); c.quadraticCurveTo(x - 14, y - 14, x - 14, y - 32); c.lineTo(x + 14, y - 32); c.quadraticCurveTo(x + 14, y - 14, x + 20, y + 1); c.closePath();
    const sg = c.createLinearGradient(x - 18, 0, x + 18, 0);
    sg.addColorStop(0, '#A79BD6'); sg.addColorStop(0.35, '#E4DBFB'); sg.addColorStop(1, '#7466AC');
    ink(c, sg, 2.2);
    // porta di luce
    const arch = (k) => { c.beginPath(); c.moveTo(x - 9 * k, y + 1); c.lineTo(x - 9 * k, y - 13); c.bezierCurveTo(x - 9 * k, y - 26 * k, x + 9 * k, y - 26 * k, x + 9 * k, y - 13); c.lineTo(x + 9 * k, y + 1); c.closePath(); };
    arch(1.16); c.fillStyle = '#3B2A6C'; c.fill();
    const dg = c.createLinearGradient(0, y - 24, 0, y);
    dg.addColorStop(0, '#0E6C86'); dg.addColorStop(0.6, '#3DE8F0'); dg.addColorStop(1, '#E9FEFF');
    arch(1); c.fillStyle = dg; c.fill();
    c.save(); arch(1); c.clip();
    c.strokeStyle = 'rgba(233, 254, 255, 0.75)'; c.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      const k = ((tick / 70 + i / 3) % 1);
      c.globalAlpha = Math.sin(k * Math.PI);
      ell(c, x, y - 2 - k * 20, 8 - k * 4, 2 - k); c.stroke();
    }
    c.restore();
    // cappello
    c.beginPath();
    c.moveTo(x - 27, y - 28); c.bezierCurveTo(x - 26, y - 45, x - 11, y - 52, x, y - 52); c.bezierCurveTo(x + 11, y - 52, x + 26, y - 45, x + 27, y - 28);
    c.quadraticCurveTo(x, y - 21, x - 27, y - 28); c.closePath();
    const cg = c.createLinearGradient(x - 20, y - 50, x + 16, y - 24);
    cg.addColorStop(0, '#7CF6F6'); cg.addColorStop(0.45, '#1FA3B4'); cg.addColorStop(1, '#124C6B');
    ink(c, cg, 2.2);
    c.beginPath(); c.moveTo(x - 27, y - 28); c.quadraticCurveTo(x, y - 34, x + 27, y - 28); c.quadraticCurveTo(x, y - 21, x - 27, y - 28); c.fillStyle = '#0E3A56'; c.fill();
    c.fillStyle = `rgba(233, 254, 255, ${0.6 + 0.4 * glow})`;
    for (const [a, b, r] of [[-13, -39, 2.6], [-3, -45, 2], [6, -38, 3], [16, -36, 1.8], [-19, -33, 1.4]]) { c.beginPath(); c.ellipse(x + a, y + b, r * 1.2, r, 0, 0, Math.PI * 2); c.fill(); }
    // funghetti del cerchio
    for (const [dx, s] of [[-25, 1], [-32, 0.7], [25, 1], [32, 0.7]]) {
      const fx = x + dx;
      limb(c, fx, y, fx, y - 5 * s, '#CFC6EE', 1.5 * s);
      c.beginPath(); c.moveTo(fx - 4 * s, y - 4 * s); c.quadraticCurveTo(fx, y - 12 * s, fx + 4 * s, y - 4 * s); c.closePath();
      ink(c, `rgb(${61 + 90 * glow}, ${212 + 34 * glow}, 240)`, 1.2);
    }
    c.restore();
  }

  // Fungo-lampada: a cupola, spento grigio-viola, acceso giallo con alone
  function bulb(c, x, y, on, power) {
    if (on) {
      const g = c.createRadialGradient(x, y - 14, 2, x, y - 14, 30);
      g.addColorStop(0, `rgba(255, 230, 109, ${0.5 * power})`); g.addColorStop(1, 'rgba(255, 230, 109, 0)');
      c.fillStyle = g; c.fillRect(x - 30, y - 44, 60, 60);
    }
    c.save();
    c.translate(x, y);
    limb(c, -1, -1, -5, -0.3, STEM_SHADE, 1.3); limb(c, 1, -1, 5, -0.3, STEM_SHADE, 1.3);
    stemShape(c, 10, 2.4);
    capShape(c, -9, 9, 10.5, on ? (power > 0.6 ? '#FFE66D' : '#C9A94E') : '#5A5284', 0, true);
    c.restore();
  }

  return { TS, THEMES, rgba, rng, cap, sprout, link, icon, scene, rockTexture, terrain, outside, plants, drawPlants, entrance, exit, bulb };
})();
