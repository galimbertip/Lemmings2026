(() => {
  'use strict';

  // ---------- Costanti ----------
  const W = 640;
  const H = 280;
  const TICK = 1000 / 60;
  const FALL_DEATH = 60;   // pixel di caduta oltre cui un Nailcap senza Parasol muore
  const STEP_UP = 4;       // gradino massimo che un Nailcap scavalca
  const TAP_RADIUS = 22;   // raggio di tocco generoso: niente click al pixel
  const KEYFRAME_EVERY = 300;  // un'istantanea ogni 5 secondi di gioco
  const REWIND_STEP = 300;     // il pulsante Riavvolgi torna indietro di 5 secondi
  const STRETCH_BRICKS = 14;
  const PUFF_FUSE = 60;        // 1 s di rigonfiamento prima dello scoppio
  const PUFF_RADIUS = 7;       // cratere piccolo: non intrappola chi passa dopo
  const GERMINATE = 120;       // 2 s perché una spora atterrata diventi un Nailcap
  const SPORE_COLOR = '#FF7AC6';
  const GLOW_COLOR = '#FFE66D';
  const SPROUT_COLOR = '#FF8A3D';
  const LINK_COLOR = '#5B8CFF';
  const SPROUT_GROW = 45;      // 0,75 s perché il trampolino sia pronto
  const JUMP_VY = -3.4;        // spinta verso l'alto del trampolino (circa 48 px di salto)
  const JUMP_VX = 1.2;
  const GRAVITY = 0.12;
  const LINK_COOLDOWN = 45;
  const BLOOM_TIME = 300;      // Fioritura: 5 s di conto alla rovescia    // dopo un passaggio nel micelio non si rientra subito
  const GLOW_RADIUS = 56;      // un Glow accende le mensole entro questo raggio
  const BULB_TIME = 600;       // un fungo-lampada acceso resta acceso 10 s
  const BULB_IGNITE = 20;      // distanza a cui un Glow accende la lampada
  const REVEAL_CELL = 8;       // griglia della memoria delle zone già viste
  const BASE_CAP = '#8A5CF6';
  const STEM = '#EFE8FF';
  const STORAGE_KEY = 'gpverse.nailcap.progress.v1';

  // Ruoli: "trait" = tratto permanente che si somma al ruolo (Parasol, Clinger)
  const ROLE_DEFS = {
    stump:   { name: 'Stump',   color: '#8C99A6', desc: 'Si pianta e fa girare la folla' },
    rooter:  { name: 'Rooter',  color: '#C9824A', desc: 'Scava verso il basso' },
    parasol: { name: 'Parasol', color: '#2EC4B6', desc: 'Plana senza farsi male', trait: true },
    ram:     { name: 'Ram',     color: '#E5484D', desc: 'Sfonda in orizzontale' },
    stretch: { name: 'Stretch', color: '#F2B84B', desc: 'Allunga il gambo in una rampa' },
    clinger: { name: 'Clinger', color: '#7CF29A', desc: 'Scala le pareti', trait: true },
    puff:    { name: 'Puff',    color: SPORE_COLOR, desc: 'Scoppia in una spora che il vento trasporta: dove atterra rinasce' },
    glow:    { name: 'Glow',    color: GLOW_COLOR, desc: 'Il cappello si accende: illumina il buio e rende solide le mensole di luce', trait: true },
    sprout:  { name: 'Sprout',  color: SPROUT_COLOR, desc: 'Si pianta e cresce in un trampolino: chi ci passa sopra spicca un salto' },
    mycelink: { name: 'Mycelink', color: LINK_COLOR, desc: 'Si pianta e diventa un nodo di micelio: due nodi collegano due punti sotto terra' }
  };
  const ROLE_ORDER = ['stump', 'rooter', 'parasol', 'ram', 'stretch', 'clinger', 'puff', 'glow', 'sprout', 'mycelink'];

  // Disegni (js/art.js): creatura, sfondi dei mondi, roccia, ingresso e uscita
  const Art = window.NailcapArt;

  const LEVELS = window.NAILCAP_LEVELS;
  const WORLDS = window.NAILCAP_WORLDS;
  const VERSION = window.NAILCAP_VERSION;

  // ---------- DOM ----------
  const $ = (id) => document.getElementById(id);
  const canvas = $('game');
  const ctx = canvas.getContext('2d');
  const terrainCanvas = document.createElement('canvas');
  terrainCanvas.width = W * Art.TS;
  terrainCanvas.height = H * Art.TS;
  const tctx = terrainCanvas.getContext('2d');
  const plantCanvas = document.createElement('canvas');   // erba, cristalli e radichette
  plantCanvas.width = W * Art.TS;
  plantCanvas.height = H * Art.TS;
  const pctx = plantCanvas.getContext('2d');
  const bgCanvas = document.createElement('canvas');      // sfondo grande quanto lo schermo di gioco
  const bctx = bgCanvas.getContext('2d');
  const darkCanvas = document.createElement('canvas');
  darkCanvas.width = W;
  darkCanvas.height = H;
  const dctx = darkCanvas.getContext('2d');
  const seenCanvas = document.createElement('canvas');    // zone già viste, sfumate
  const sctx = seenCanvas.getContext('2d');
  const portraitQuery = window.matchMedia('(orientation: portrait) and (max-width: 900px)');

  // ---------- Stato ----------
  // mask: 0 aria, 1 roccia, 2 gambo (costruito da Stretch), 3 mensola di luce
  let mask = new Uint8Array(W * H);
  let shelfId = new Uint8Array(W * H);   // quale mensola occupa il pixel (statico per livello)
  let shelfLit = [];                     // mensole accese in questo istante
  let painted = mask;                    // terreno come risulta già dipinto (solo grafica)
  let exitScale = 1;                     // uscita più piccola se sopra c'è poco spazio (solo grafica)
  let origMask = mask;                   // terreno all'inizio del livello (solo grafica)
  let rock = null;                       // materia della roccia del mondo (solo grafica)
  let plantList = [];
  let plantsDirty = false;
  let revealed = null;                   // zone già viste nei livelli bui (solo grafica)
  let state = null;
  let ambient = [];
  let selectedRole = null;
  let paused = false;
  let fast = false;
  let tapFx = null;
  const view = { scale: 1, ox: 0, oy: 0, dpr: 1 };

  // ---------- Progressi ----------
  // done: livelli superati · best: record di Nailcap salvati · last: ultimo livello aperto su questo dispositivo
  function loadProgress() {
    try {
      const p = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (p && p.done) return { done: p.done, best: p.best || {}, last: p.last || 0 };
    } catch (e) { /* storage non disponibile */ }
    return { done: {}, best: {}, last: 0 };
  }
  function saveLocal() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(progress)); } catch (e) { /* ignora */ }
  }
  // salva e avvisa la sincronizzazione (js/sync.js) che c'è qualcosa da caricare
  function saveProgress() {
    saveLocal();
    try { window.dispatchEvent(new Event('nailcap:progress')); } catch (e) { /* ignora */ }
  }
  let progress = loadProgress();

  // Unione con i progressi di un altro dispositivo: si tiene sempre il meglio dei due
  function mergeProgress(remote) {
    if (!remote) return false;
    let changed = false;
    for (const code in remote.done || {}) {
      if (remote.done[code] && !progress.done[code]) { progress.done[code] = true; changed = true; }
    }
    for (const code in remote.best || {}) {
      const v = Number(remote.best[code]) || 0;
      if (v > (progress.best[code] || 0)) { progress.best[code] = v; changed = true; }
    }
    if (changed) {
      saveLocal();
      if (overlayKind === 'levels') showLevels();
      try { if (!titleEl.hidden) refreshTitle(); } catch (e) { /* schermata iniziale non ancora pronta */ }
    }
    return changed;
  }
  window.NailcapProgress = {
    get: () => ({ done: Object.assign({}, progress.done), best: Object.assign({}, progress.best) }),
    merge: mergeProgress
  };

  // un livello si apre superando il precedente; quelli già superati restano sempre aperti
  // (così l'aggiunta di livelli nuovi non blocca i progressi di chi è già avanti)
  function isUnlocked(i) {
    const l = LEVELS[i];
    if (i === 0 || progress.done[l.code]) return true;
    const prev = LEVELS[i - 1];
    if (prev.world === l.world) return !!progress.done[prev.code];
    // primo livello di un mondo: basta il percorso principale del mondo precedente, le sfide sono facoltative
    const main = LEVELS.filter((x) => x.world === prev.world && !x.challenge);
    return !!progress.done[main[main.length - 1].code];
  }

  // ---------- Terreno ----------
  function solid(x, y) {
    x |= 0; y |= 0;
    if (x < 0 || x >= W) return true;
    if (y < 0 || y >= H) return false;
    const k = y * W + x;
    const m = mask[k];
    if (m === 3) return shelfLit[shelfId[k]] === true;
    return m !== 0;
  }

  // Mensole di luce: solide solo se un Glow o una lampada accesa è abbastanza vicino
  function distToRect(px, py, r) {
    const dx = Math.max(r[0] - px, 0, px - (r[0] + r[2] - 1));
    const dy = Math.max(r[1] - py, 0, py - (r[1] + r[3] - 1));
    return dx * dx + dy * dy;
  }
  function updateLights() {
    const s = state;
    const shelves = s.level.shelves || [];
    shelfLit = [false];
    const r2 = GLOW_RADIUS * GLOW_RADIUS;
    for (let i = 0; i < shelves.length; i++) {
      let lit = false;
      for (const c of s.caps) {
        if (c.dead || c.saved || !c.glow) continue;
        if (distToRect(c.x, c.y - 6, shelves[i]) <= r2) { lit = true; break; }
      }
      if (!lit) {
        for (const b of s.bulbs) {
          if (b.t > 0 && distToRect(b.x, b.y - 8, shelves[i]) <= r2) { lit = true; break; }
        }
      }
      shelfLit[i + 1] = lit;
    }
  }

  function buildMask(level) {
    mask = new Uint8Array(W * H);
    for (const s of level.terrain) {
      if (s.r) {
        const [x, y, w, h] = s.r;
        for (let j = Math.max(0, y); j < Math.min(H, y + h); j++) {
          for (let i = Math.max(0, x); i < Math.min(W, x + w); i++) mask[j * W + i] = 1;
        }
      } else if (s.e) {
        const [cx, cy, rx, ry] = s.e;
        for (let j = cy - ry; j <= cy + ry; j++) {
          for (let i = cx - rx; i <= cx + rx; i++) {
            const dx = (i - cx) / rx, dy = (j - cy) / ry;
            if (dx * dx + dy * dy <= 1 && i >= 0 && i < W && j >= 0 && j < H) mask[j * W + i] = 1;
          }
        }
      }
    }
    shelfId = new Uint8Array(W * H);
    (level.shelves || []).forEach((r, n) => {
      const [x, y, w, h] = r;
      for (let j = Math.max(0, y); j < Math.min(H, y + h); j++) {
        for (let i = Math.max(0, x); i < Math.min(W, x + w); i++) {
          const k = j * W + i;
          if (mask[k]) continue;
          mask[k] = 3;
          shelfId[k] = n + 1;
        }
      }
    });
  }

  // Disegna il terreno a partire dalla mask: tutto a inizio livello, dopo un riavvolgimento
  // solo il rettangolo che è cambiato (così la timeline scorre fluida)
  function paintTerrain(all) {
    if (all) {
      Art.terrain(tctx, rock, mask, origMask, 0, 0, W, H);
      painted = mask.slice();
      plantsDirty = true;
      return;
    }
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let k = 0; k < mask.length; k++) {
      if (mask[k] === painted[k]) continue;
      const x = k % W, y = (k / W) | 0;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    if (x1 >= 0) touchTerrain(x0, y0, x1 - x0 + 1, y1 - y0 + 1);
  }

  // Ridipinge solo la zona toccata da uno scavo o da un mattone, con i bordi vicini.
  // Durante la risimulazione silenziosa si salta: alla fine si ridipinge tutto una volta.
  function touchTerrain(x0, y0, w, h) {
    if (state && state.silent) return;
    Art.terrain(tctx, rock, mask, origMask, x0 - 4, y0 - 6, w + 8, h + 17);
    for (let j = Math.max(0, y0); j < Math.min(H, y0 + h); j++) {
      const a = j * W + Math.max(0, x0), b = j * W + Math.min(W, x0 + w);
      painted.set(mask.subarray(a, b), a);
    }
    plantsDirty = true;
  }

  function paintPlants() {
    pctx.setTransform(1, 0, 0, 1, 0, 0);
    pctx.clearRect(0, 0, plantCanvas.width, plantCanvas.height);
    pctx.setTransform(Art.TS, 0, 0, Art.TS, 0, 0);
    Art.drawPlants(pctx, state.level.world, plantList, mask, W);
    plantsDirty = false;
  }

  function carve(x0, y0, w, h) {
    x0 |= 0; y0 |= 0;
    for (let j = y0; j < y0 + h; j++) {
      if (j < 0 || j >= H) continue;
      // le mensole di luce non si scavano
      for (let i = x0; i < x0 + w; i++) if (i >= 0 && i < W && mask[j * W + i] !== 3) mask[j * W + i] = 0;
    }
    touchTerrain(x0, y0, w, h);
  }

  function fillBrick(x0, y, w) {
    if (y < 0 || y >= H) return;
    for (let i = x0; i < x0 + w; i++) {
      if (i < 0 || i >= W || mask[y * W + i]) continue;
      mask[y * W + i] = 2;
    }
    touchTerrain(x0, y, w, 1);
  }

  // ---------- Sfondo ----------
  // Riempie tutto lo schermo di gioco: niente bande nere sopra e sotto il campo
  function buildBackground() {
    if (!state || !rock) return;
    bgCanvas.width = canvas.width;
    bgCanvas.height = canvas.height;
    const k = view.scale;
    const x0 = -view.ox / k, y0 = -view.oy / k;
    bctx.setTransform(k, 0, 0, k, view.ox, view.oy);
    Art.scene(bctx, state.level.world, x0, y0, W - x0, H - y0, H, state.index * 7919 + 17);
    Art.outside(bctx, rock, origMask, x0, y0, W - x0, H - y0);
  }

  function buildAmbient() {
    ambient = [];
    for (let i = 0; i < 28; i++) {
      ambient.push({ x: Math.random() * W, y: Math.random() * H, r: 0.6 + Math.random() * 1.1, v: 0.05 + Math.random() * 0.12, ph: Math.random() * Math.PI * 2 });
    }
  }

  function drawAmbient(now) {
    const glow = Art.THEMES[state.level.world].glow;
    for (const s of ambient) {
      const y = ((s.y - now * s.v * 0.03) % H + H) % H;
      const x = s.x + Math.sin(now * 0.0006 + s.ph) * 6;
      const a = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(now * 0.002 + s.ph));
      ctx.fillStyle = Art.rgba(glow, a * 0.25);
      ctx.beginPath(); ctx.arc(x, y, s.r * 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = Art.rgba(glow, a);
      ctx.beginPath(); ctx.arc(x, y, s.r, 0, Math.PI * 2); ctx.fill();
    }
  }

  // ---------- Vento ----------
  // Raffiche a onda triangolare: niente Math.sin né numeri casuali nella simulazione,
  // così la stessa partita si ripete identica (riavvolgimento, replay futuri).
  // Valore in pixel per tick: positivo verso destra.
  function windAt(level, tick) {
    const w = level.wind;
    if (!w) return 0;
    if (!w.gust) return w.base;
    const u = (((tick + (w.phase || 0)) % w.period) + w.period) % w.period / w.period;
    const tri = 1 - 4 * Math.abs(u - 0.5);
    return w.base + w.gust * tri;
  }

  // ---------- Livello ----------
  function loadLevel(index) {
    const level = LEVELS[index];
    buildMask(level);
    origMask = mask.slice();
    rock = Art.rockTexture(level.world, W, H, index * 7919 + 17);
    plantList = Art.plants(level.world, mask, W, H, index * 7919 + 17, [level.exit.x].concat((level.bulbs || []).map((b) => b.x)));
    paintTerrain(true);
    buildAmbient();
    let room = 0;
    while (room < 53 && level.exit.y - 1 - room > 0 && !mask[(level.exit.y - 1 - room) * W + level.exit.x]) room++;
    exitScale = Math.max(0.6, Math.min(1, room / 53));
    if (window.NailcapAudio) window.NailcapAudio.setTheme('w' + level.world);
    progress.last = index;
    saveLocal();
    state = {
      index,
      level,
      caps: [],
      spores: [],
      bulbs: (level.bulbs || []).map((b) => ({ x: b.x, y: b.y, t: 0 })),
      particles: [],
      roles: Object.assign({}, level.roles),
      released: 0,
      saved: 0,
      tick: 0,
      nextSpawn: 30,
      bloomAt: 0,
      started: false,
      over: false,
      silent: false,
      // riavvolgimento: log delle azioni + istantanee periodiche
      log: [],
      ai: 0,
      keyframes: [],
      maxTick: 0
    };
    buildBackground();
    revealed = level.dark ? new Uint8Array(Math.ceil(W / REVEAL_CELL) * Math.ceil(H / REVEAL_CELL)) : null;
    updateLights();
    saveKeyframe();
    selectedRole = ROLE_ORDER.find((r) => level.roles[r] > 0) || null;
    paused = false;
    updatePauseUi();
    $('lvl-code').textContent = level.code;
    $('lvl-name').textContent = level.name;
    $('total').textContent = level.total;
    $('goal').textContent = level.goal;
    timelineDirty = true;
    renderRoles();
    showIntro();
  }

  // ---------- Riavvolgimento ----------
  // La simulazione è deterministica: stesso livello + stesse azioni = stessa partita.
  // Per tornare a un istante si riparte dall'istantanea precedente e si risimula.
  function saveKeyframe() {
    const s = state;
    if (s.keyframes.some((k) => k.tick === s.tick)) return;
    s.keyframes.push({
      tick: s.tick,
      mask: mask.slice(),
      caps: s.caps.map((c) => Object.assign({}, c)),
      spores: s.spores.map((p) => Object.assign({}, p)),
      bulbs: s.bulbs.map((b) => Object.assign({}, b)),
      roles: Object.assign({}, s.roles),
      released: s.released,
      saved: s.saved,
      nextSpawn: s.nextSpawn,
      bloomAt: s.bloomAt
    });
  }

  function seek(target) {
    const s = state;
    target = Math.max(0, Math.min(Math.round(target), s.maxTick));
    let kf = s.keyframes[0];
    for (const k of s.keyframes) if (k.tick <= target && k.tick >= kf.tick) kf = k;
    mask = kf.mask.slice();
    s.caps = kf.caps.map((c) => Object.assign({}, c));
    s.spores = kf.spores.map((p) => Object.assign({}, p));
    s.bulbs = kf.bulbs.map((b) => Object.assign({}, b));
    s.roles = Object.assign({}, kf.roles);
    s.released = kf.released;
    s.saved = kf.saved;
    s.nextSpawn = kf.nextSpawn;
    s.bloomAt = kf.bloomAt;
    s.tick = kf.tick;
    s.over = false;
    s.particles = [];
    s.ai = 0;
    while (s.ai < s.log.length && s.log[s.ai].tick < s.tick) s.ai++;
    updateLights();
    s.silent = true;
    while (s.tick < target && !s.over) step();
    s.silent = false;
    paintTerrain();
    sfx('rewind');
    renderRoles();
    if (s.over) showResult(s.saved >= s.level.goal);
    else closeOverlay();
  }

  function rewindBy(ticks) {
    if (!state || !state.started) return;
    paused = true;
    updatePauseUi();
    seek(state.tick - ticks);
  }

  // ---------- Nailcap ----------
  function newCap(x, y, dir) {
    return { x, y, dir, mode: 'fall', fall: 0, sub: 0, t: 0, parasol: false, clinger: false, glow: false, bricks: 0, wx: 0, linkCd: 0 };
  }

  // Suoni (js/audio.js): mai durante la risimulazione silenziosa del riavvolgimento
  function sfx(name, o) {
    if (state && state.silent) return;
    const a = window.NailcapAudio;
    if (a) a.play(name, o);
  }

  function spawn() {
    const e = state.level.entrance;
    state.caps.push(newCap(e.x, e.y, 1));
    state.released++;
    sfx('spawn', { x: e.x });
  }

  // ---------- Spore ----------
  function puffExplode(c) {
    // lo scoppio rompe pareti e soffitti attorno al corpo, mai il terreno sotto i piedi
    carve(c.x - PUFF_RADIUS, c.y - 6 - PUFF_RADIUS, PUFF_RADIUS * 2 + 1, PUFF_RADIUS + 7);
    c.dead = true;
    state.spores.push({ x: c.x, y: c.y - 8, vx: 0, vy: -1.1, root: 0, dir: c.dir });
    burst(c.x, c.y - 6, SPORE_COLOR, 18);
    sfx('puff', { x: c.x });
  }

  function updateSpores() {
    const s = state;
    const w = windAt(s.level, s.tick);
    for (let i = s.spores.length - 1; i >= 0; i--) {
      const p = s.spores[i];
      if (p.root > 0) {
        // atterrata: germoglia e diventa un nuovo Nailcap
        if (++p.root >= GERMINATE) {
          s.caps.push(newCap(Math.round(p.x), Math.round(p.y), p.dir));
          s.spores.splice(i, 1);
          burst(p.x, p.y - 6, '#9FF6FA', 8);
          sfx('germinate', { x: p.x });
        }
        continue;
      }
      p.vx += (w - p.vx) * 0.05;
      p.vy = Math.min(p.vy + 0.02, 0.35);
      const nx = p.x + p.vx;
      if (solid(Math.round(nx), Math.round(p.y))) p.vx = 0;
      else p.x = nx;
      const ny = p.y + p.vy;
      if (p.vy > 0 && solid(Math.round(p.x), Math.round(ny) + 1)) {
        p.y = Math.round(ny);
        while (solid(Math.round(p.x), p.y)) p.y--;
        p.root = 1;
        if (Math.abs(w) > 0.05) p.dir = w > 0 ? 1 : -1;
        continue;
      }
      if (p.vy < 0 && solid(Math.round(p.x), Math.round(ny) - 1)) p.vy = 0;
      else p.y = ny;
      if (p.x < -8 || p.x > W + 8 || p.y > H + 8) s.spores.splice(i, 1);
    }
  }

  function startFall(c) { c.mode = 'fall'; c.fall = 0; c.sub = 0; }

  function die(c, quiet) {
    c.dead = true;
    if (!quiet) burst(c.x, c.y - 5, BASE_CAP, 14);
    sfx(quiet ? 'fallout' : 'death', { x: c.x });
  }

  function blockedByStump(c) {
    for (const o of state.caps) {
      if (o === c || o.dead || o.saved || o.mode !== 'stump') continue;
      const dx = o.x - c.x;
      if (Math.sign(dx) === c.dir && Math.abs(dx) <= 4 && Math.abs(o.y - c.y) < 8) return true;
    }
    return false;
  }

  function partnerOf(node) {
    for (const o of state.caps) if (o.mode === 'link' && o.link === (node.link ^ 1)) return o;
    return null;
  }

  // Trampolino e micelio agiscono su chi cammina e ci passa sopra
  function touchSpecial(c) {
    for (const o of state.caps) {
      if (o === c || o.dead || o.saved) continue;
      if (Math.abs(o.x - c.x) > 2 || Math.abs(o.y - c.y) > 3) continue;
      if (o.mode === 'sprout' && o.t >= SPROUT_GROW) {
        c.mode = 'jump';
        c.jx = c.x; c.jy = c.y; c.vx = JUMP_VX * c.dir; c.vy = JUMP_VY; c.peak = c.y;
        o.bounce = state.tick;
        sfx('boing', { x: c.x });
        burst(o.x, o.y - 12, SPROUT_COLOR, 6);
        return true;
      }
      if (o.mode === 'link' && c.linkCd === 0) {
        const p = partnerOf(o);
        if (!p) continue;
        burst(c.x, c.y - 6, LINK_COLOR, 10);
        c.x = p.x; c.y = p.y;
        c.linkCd = LINK_COOLDOWN;
        sfx('link', { x: c.x });
        burst(c.x, c.y - 6, LINK_COLOR, 10);
        return true;
      }
    }
    return false;
  }

  function updateCap(c) {
    c.t++;
    if (c.linkCd > 0) c.linkCd--;
    const ex = state.level.exit;
    if (c.mode !== 'fall' && Math.abs(c.x - ex.x) < 6 && Math.abs(c.y - ex.y) < 4) {
      c.saved = true;
      state.saved++;
      burst(c.x, c.y - 8, '#9FF6FA', 10);
      sfx('saved', { x: c.x, n: state.saved });
      return;
    }

    switch (c.mode) {
      case 'fall': {
        if (solid(c.x, c.y + 1)) {
          if (c.fall > FALL_DEATH && !c.parasol) { die(c); return; }
          c.mode = 'walk'; c.fall = 0; c.sub = 0; c.wx = 0;
          return;
        }
        const gliding = c.parasol && c.fall > 12;
        c.sub += gliding ? 0.55 : 1.6;
        while (c.sub >= 1) {
          c.sub -= 1;
          if (solid(c.x, c.y + 1)) break;
          c.y += 1;
          c.fall += 1;
        }
        // il Parasol aperto si fa portare dal vento
        if (gliding) {
          c.wx += windAt(state.level, state.tick) * 0.5;
          while (Math.abs(c.wx) >= 1) {
            const sx = c.wx > 0 ? 1 : -1;
            c.wx -= sx;
            if (!solid(c.x + sx, c.y) && !solid(c.x + sx, c.y - 6)) c.x += sx;
          }
        }
        if (c.y > H + 12) die(c, true);
        return;
      }

      case 'walk': {
        if (!solid(c.x, c.y + 1)) { startFall(c); return; }
        c.sub += 0.5;
        if (c.sub < 1) return;
        c.sub -= 1;
        if (touchSpecial(c)) return;
        if (blockedByStump(c)) { c.dir *= -1; return; }
        const nx = c.x + c.dir;
        let up = 0;
        while (up <= STEP_UP && solid(nx, c.y - up)) up++;
        if (up > STEP_UP) {
          if (c.clinger) { c.mode = 'climb'; c.t = 0; }
          else c.dir *= -1;
          return;
        }
        c.x = nx;
        c.y -= up;
        let down = 0;
        while (down < 3 && !solid(c.x, c.y + 1)) { c.y++; down++; }
        return;
      }

      case 'climb': {
        if (c.t % 2 !== 0) return;
        if (!solid(c.x + c.dir, c.y)) {
          // in cima: sale sul bordo e riprende a camminare
          c.x += c.dir;
          c.mode = 'walk';
          c.sub = 0;
          return;
        }
        if (c.y <= 12 || solid(c.x, c.y - 12)) {
          // sbatte contro un soffitto: si stacca e cade all'indietro
          c.dir *= -1;
          c.x += c.dir;
          startFall(c);
          return;
        }
        c.y -= 1;
        return;
      }

      case 'jump': {
        // volo balistico del trampolino
        const nx = c.jx + c.vx;
        if (solid(Math.round(nx), Math.round(c.jy)) || solid(Math.round(nx), Math.round(c.jy) - 6)) c.vx = 0;
        else c.jx = nx;
        c.vy += GRAVITY;
        if (c.vy < 0) {
          const ny = c.jy + c.vy;
          if (solid(Math.round(c.jx), Math.round(ny) - 10)) c.vy = 0;
          else c.jy = ny;
        } else {
          let left = c.vy;
          let landed = false;
          while (left > 0) {
            if (solid(Math.round(c.jx), Math.floor(c.jy) + 1)) { landed = true; break; }
            const d = Math.min(1, left);
            c.jy += d;
            left -= d;
          }
          if (!landed && solid(Math.round(c.jx), Math.floor(c.jy) + 1)) landed = true;
          if (landed) {
            c.x = Math.round(c.jx);
            c.y = Math.floor(c.jy);
            while (solid(c.x, c.y)) c.y--;
            if (c.y - c.peak > FALL_DEATH && !c.parasol) { die(c); return; }
            c.mode = 'walk'; c.sub = 0;
            return;
          }
          if (c.parasol) {
            // il Parasol si apre in discesa
            c.x = Math.round(c.jx); c.y = Math.floor(c.jy);
            c.mode = 'fall'; c.fall = 13; c.sub = 0;
            return;
          }
        }
        if (c.jy < c.peak) c.peak = c.jy;
        c.x = Math.round(c.jx);
        c.y = Math.round(c.jy);
        if (c.y > H + 12) die(c, true);
        return;
      }

      case 'sprout':
        if (c.t === SPROUT_GROW) sfx('grow', { x: c.x });
        return;
      case 'link':
        return;

      case 'stump': {
        if (!solid(c.x, c.y + 1)) startFall(c);
        return;
      }

      case 'rooter': {
        if (c.t % 5 !== 0) return;
        if (!solid(c.x, c.y + 1) && !solid(c.x - 3, c.y + 1) && !solid(c.x + 3, c.y + 1)) { startFall(c); return; }
        if (c.y >= H - 3) { c.mode = 'walk'; return; }
        carve(c.x - 4, c.y, 9, 2);
        c.y += 1;
        if (c.t % 15 === 0) { dust(c.x, c.y, ROLE_DEFS.rooter.color); sfx('dig', { x: c.x }); }
        return;
      }

      case 'ram': {
        if (!solid(c.x, c.y + 1)) { startFall(c); return; }
        if (c.t % 3 !== 0) return;
        let hit = false;
        for (let k = 1; k <= 6 && !hit; k++) {
          const px = c.x + c.dir * k;
          if (px < 0 || px >= W) continue;
          for (let j = c.y - 10; j <= c.y; j++) if (solid(px, j)) { hit = true; break; }
        }
        if (!hit && c.t > 12) { c.mode = 'walk'; return; }
        if (hit) {
          carve(c.dir > 0 ? c.x + 1 : c.x - 3, c.y - 10, 3, 11);
          if (c.t % 9 === 0) { dust(c.x + c.dir * 4, c.y - 5, ROLE_DEFS.ram.color); sfx('bash', { x: c.x }); }
        }
        const nx = c.x + c.dir;
        if (nx > 0 && nx < W - 1) c.x = nx; else c.mode = 'walk';
        return;
      }

      case 'puff': {
        if (!solid(c.x, c.y + 1)) { c.y++; }
        if (c.t >= PUFF_FUSE) puffExplode(c);
        return;
      }

      case 'stretch': {
        // il gambo si allunga in una rampa: un mattone ogni 5 tick, 3 px avanti e 1 su
        if (!solid(c.x, c.y + 1)) { startFall(c); return; }
        if (c.t % 5 !== 0) return;
        if (solid(c.x + c.dir * 3, c.y - 2) || solid(c.x + c.dir * 3, c.y - 8)) {
          c.dir *= -1;
          c.mode = 'walk';
          return;
        }
        fillBrick(c.dir > 0 ? c.x : c.x - 5, c.y, 6);
        sfx('brick', { x: c.x, n: STRETCH_BRICKS - c.bricks });
        c.y -= 1;
        c.x += 3 * c.dir;
        if (--c.bricks <= 0) c.mode = 'walk';
        return;
      }
    }
  }

  // ---------- Particelle (solo estetiche, fuori dalla simulazione) ----------
  function burst(x, y, color, n) {
    if (state.silent) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 0.4 + Math.random() * 1.2;
      state.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.6, life: 40 + Math.random() * 20, color });
    }
  }
  function dust(x, y, color) {
    if (state.silent) return;
    for (let i = 0; i < 3; i++) {
      state.particles.push({ x, y, vx: (Math.random() - 0.5) * 0.8, vy: -Math.random() * 0.8, life: 20, color });
    }
  }
  function updateParticles() {
    const ps = state.particles;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.x += p.vx; p.y += p.vy; p.vy += 0.04; p.life--;
      if (p.life <= 0) ps.splice(i, 1);
    }
  }

  // ---------- Simulazione ----------
  // ruoli "fermi": non raggiungono mai l'uscita e non tengono aperto il livello
  const STATIONARY = new Set(['stump', 'sprout', 'link']);

  function canAssign(c, role) {
    if (c.mode === 'puff') return false;
    // toccare uno Stump con Stump selezionato lo sradica e restituisce il ruolo
    if (role === 'stump' && c.mode === 'stump') return true;
    if (STATIONARY.has(c.mode)) return false;
    if (role === 'parasol') return !c.parasol;
    if (role === 'clinger') return !c.clinger;
    if (role === 'glow') return !c.glow;
    return c.mode === 'walk';
  }

  function applyRole(c, role) {
    if (!c || c.dead || c.saved || !canAssign(c, role)) return false;
    if (role === 'stump' && c.mode === 'stump') {
      c.mode = 'walk';
      c.t = 0;
      c.sub = 0;
      state.roles.stump++;
      burst(c.x, c.y - 10, ROLE_DEFS.stump.color, 6);
      sfx('unstump', { x: c.x });
      return true;
    }
    if ((state.roles[role] || 0) <= 0) return false;
    if (role === 'parasol') c.parasol = true;
    else if (role === 'clinger') c.clinger = true;
    else if (role === 'glow') c.glow = true;
    else if (role === 'mycelink') {
      // i nodi si collegano a coppie nell'ordine in cui li pianti: 1° con 2°, 3° con 4°
      c.link = state.caps.filter((o) => o.mode === 'link').length;
      c.mode = 'link';
      c.t = 0;
    } else {
      c.mode = role;
      c.t = 0;
      c.sub = 0;
      if (role === 'stretch') c.bricks = STRETCH_BRICKS;
    }
    state.roles[role]--;
    burst(c.x, c.y - 10, ROLE_DEFS[role].color, 6);
    sfx('role', { role, x: c.x });
    if (role === 'puff') sfx('fuse', { x: c.x });
    return true;
  }

  function step() {
    const s = state;
    // azioni registrate per questo istante (rigiocate dopo un riavvolgimento)
    let changed = false;
    while (s.ai < s.log.length && s.log[s.ai].tick === s.tick) {
      const a = s.log[s.ai++];
      if (a.role === 'bloom') startBloom();
      else applyRole(s.caps[a.cap], a.role);
      changed = true;
    }
    if (changed && !s.silent) renderRoles();

    // funghi-lampada: un Glow che passa vicino li accende per 10 s
    for (const b of s.bulbs) {
      if (b.t > 0) b.t--;
      for (const c of s.caps) {
        if (c.dead || c.saved || !c.glow) continue;
        const dx = c.x - b.x, dy = c.y - b.y;
        if (dx * dx + dy * dy <= BULB_IGNITE * BULB_IGNITE) {
          if (b.t === 0) { burst(b.x, b.y - 10, GLOW_COLOR, 10); sfx('bulb', { x: b.x }); }
          b.t = BULB_TIME;
          break;
        }
      }
    }
    updateLights();

    s.tick++;
    if (s.bloomAt && s.tick >= s.bloomAt) bloomNow();
    else if (s.bloomAt && (s.bloomAt - s.tick) % 60 === 0) sfx('beep', { n: (s.bloomAt - s.tick) / 60 });
    if (!s.bloomAt && s.released < s.level.total && s.tick >= s.nextSpawn) {
      spawn();
      s.nextSpawn = s.tick + s.level.rate;
    }
    for (const c of s.caps) if (!c.dead && !c.saved) updateCap(c);
    updateSpores();
    if (!s.silent) updateParticles();
    if (tapFx && --tapFx.t <= 0) tapFx = null;

    if (s.tick % KEYFRAME_EVERY === 0) saveKeyframe();
    if (s.tick > s.maxTick) s.maxTick = s.tick;

    // gli Stump piantati non contano: da fermi non possono più cambiare l'esito
    const alive = s.spores.length > 0 || s.caps.some((c) => !c.dead && !c.saved && !STATIONARY.has(c.mode));
    const timeLeft = s.level.time * 60 - s.tick;
    if ((s.released >= s.level.total && !alive) || timeLeft <= 0) finish();
  }

  function finish() {
    state.over = true;
    if (state.silent) return;
    const ok = state.saved >= state.level.goal;
    const code = state.level.code;
    const improved = ok && (!progress.done[code] || state.saved > (progress.best[code] || 0));
    const mainBefore = allDone(true);
    const allBefore = allDone(false);
    if (improved) {
      progress.done[code] = true;
      progress.best[code] = Math.max(progress.best[code] || 0, state.saved);
      saveProgress();
    }
    // il finale: la prima volta che si completa il percorso principale, e la prima volta che si completa tutto
    state.finale = !allBefore && allDone(false) ? 'all' : !mainBefore && allDone(true) ? 'main' : null;
    sfx(ok ? 'win' : 'lose');
    if (state.finale) sfx('bloom');
    showResult(ok);
  }

  // Nuova azione: da qui in poi la storia cambia, il "futuro" registrato si scarta
  // ---------- Fioritura ----------
  // Il "fine livello" di Nailcap: dopo 5 s tutti i Nailcap rimasti fioriscono in una nuvola di spore
  // che non germogliano. È una mossa registrata come le altre, quindi si può annullare riavvolgendo.
  function startBloom() {
    const s = state;
    if (s.bloomAt) return false;
    s.bloomAt = s.tick + BLOOM_TIME;
    sfx('beep', { n: 5 });
    return true;
  }

  function bloomNow() {
    const s = state;
    for (const c of s.caps) {
      if (c.dead || c.saved) continue;
      c.dead = true;
      burst(c.x, c.y - 8, SPORE_COLOR, 12);
      burst(c.x, c.y - 8, '#9FF6FA', 8);
    }
    for (const p of s.spores) burst(p.x, p.y, SPORE_COLOR, 6);
    s.spores = [];
    sfx('bloom');
    // chi non è ancora uscito dal baccello non uscirà più
    s.released = s.level.total;
  }

  function commitBloom() {
    const s = state;
    if (!s || !s.started || s.over || s.bloomAt) return false;
    s.log.length = s.ai;
    startBloom();
    s.log.push({ tick: s.tick, cap: -1, role: 'bloom' });
    s.ai = s.log.length;
    s.keyframes = s.keyframes.filter((k) => k.tick <= s.tick);
    s.maxTick = s.tick;
    timelineDirty = true;
    return true;
  }

  function commitAction(capIndex, role) {
    const s = state;
    if (!applyRole(s.caps[capIndex], role)) return false;
    s.log.length = s.ai;
    s.log.push({ tick: s.tick, cap: capIndex, role });
    s.ai = s.log.length;
    s.keyframes = s.keyframes.filter((k) => k.tick <= s.tick);
    s.maxTick = s.tick;
    timelineDirty = true;
    return true;
  }

  // ---------- Input ----------
  function onPointer(e) {
    if (!state || !state.started || state.over) return;
    const r = canvas.getBoundingClientRect();
    const wx = ((e.clientX - r.left) * view.dpr - view.ox) / view.scale;
    const wy = ((e.clientY - r.top) * view.dpr - view.oy) / view.scale;
    tapFx = { x: wx, y: wy, t: 18 };
    if (!selectedRole) return;
    const canGive = (state.roles[selectedRole] || 0) > 0;
    let best = -1;
    let bestD = TAP_RADIUS * TAP_RADIUS;
    // prima i Nailcap che possono ricevere il ruolo; uno Stump si sradica solo se non c'è nessun altro vicino
    state.caps.forEach((c, i) => {
      if (c.dead || c.saved || c.mode === 'stump' || !canGive || !canAssign(c, selectedRole)) return;
      const dx = c.x - wx, dy = c.y - 6 - wy;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    });
    if (best < 0 && selectedRole === 'stump') state.caps.forEach((c, i) => {
      if (c.dead || c.saved || c.mode !== 'stump') return;
      const dx = c.x - wx, dy = c.y - 6 - wy;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    });
    if (best < 0) return;
    if (commitAction(best, selectedRole)) renderRoles();
  }
  canvas.addEventListener('pointerdown', onPointer);

  // ---------- Disegno ----------
  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
    view.dpr = dpr;
    view.scale = Math.min(canvas.width / W, canvas.height / H);
    view.ox = (canvas.width - W * view.scale) / 2;
    view.oy = (canvas.height - H * view.scale) / 2;
    buildBackground();
  }
  window.addEventListener('resize', resize);

  // Ingresso: il baccello è appeso al soffitto o, se è libero, al bordo alto dello schermo
  function drawEntrance(e, tick) {
    const cy = e.y - 24;
    let top = cy - 14;
    while (top > 0 && !solid(e.x, top - 1)) top--;
    Art.entrance(ctx, e.x, cy, top > 0 ? top : -view.oy / view.scale, tick);
  }

  function drawSprout(c) {
    const squash = c.bounce !== undefined && state.tick - c.bounce < 10 && state.tick >= c.bounce ? 1 - (state.tick - c.bounce) / 10 : 0;
    Art.sprout(ctx, c.x, c.y + 1, Math.min(1, c.t / SPROUT_GROW), squash);
  }

  function drawLinks(now) {
    const nodes = state.caps.filter((c) => c.mode === 'link');
    // filo di micelio sotto terra tra i nodi collegati
    for (const a of nodes) {
      if (a.link % 2) continue;
      const b = partnerOf(a);
      if (!b) continue;
      const wire = (col, w) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y + 2);
        ctx.bezierCurveTo(a.x, a.y + 40, b.x, b.y + 40, b.x, b.y + 2);
        ctx.stroke();
      };
      wire('rgba(91, 140, 255, 0.28)', 4);
      ctx.setLineDash([4, 3]);
      ctx.lineDashOffset = -now / 40;
      wire('rgba(170, 198, 255, 0.95)', 1.3);
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;
    }
    for (const n of nodes) {
      Art.link(ctx, n.x, n.y + 1, 0.5 + 0.5 * Math.sin(now / 160 + n.link), !!partnerOf(n));
      // numero della coppia, così si capisce chi è collegato a chi
      ctx.font = '700 8px "Exo 2", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#0A0716';
      ctx.lineWidth = 2.4;
      ctx.lineJoin = 'round';
      const label = String((n.link >> 1) + 1);
      ctx.strokeText(label, n.x, n.y - 18);
      ctx.fillStyle = '#E6F1F5';
      ctx.fillText(label, n.x, n.y - 18);
    }
  }

  const capPose = {};
  function drawCap(c, i) {
    const o = capPose;
    o.x = c.x; o.y = c.y + 1; o.dir = c.dir; o.id = i;
    o.t = state.tick + i * 13;
    o.walk = c.x / 9;             // il passo segue la strada fatta: i piedi non scivolano
    o.glow = c.glow; o.parasol = c.parasol; o.clinger = c.clinger;
    o.prog = c.mode === 'puff' ? c.t / PUFF_FUSE : undefined;
    o.kind = c.mode === 'fall' && c.parasol && c.fall > 12 ? 'glide' : c.mode;
    Art.cap(ctx, o);
  }

  function drawSpore(p, now) {
    if (p.root > 0) {
      // germoglio che cresce fino a diventare un Nailcap
      const g = p.root / GERMINATE;
      const x = Math.round(p.x), y = Math.round(p.y);
      ctx.fillStyle = STEM;
      ctx.fillRect(x - 0.9 - 0.6 * g, y + 1 - 7 * g, 1.8 + 1.2 * g, 7 * g);
      ctx.fillStyle = 'rgba(255, 122, 198, 0.25)';
      ctx.beginPath(); ctx.arc(x, y + 1 - 8 * g, 4 + 5 * g, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = SPORE_COLOR;
      ctx.beginPath();
      ctx.ellipse(x, y + 1 - 7 * g, 1.8 + 3.6 * g, 1.8 + 5 * g, 0, Math.PI, 0);
      ctx.fill();
      return;
    }
    const pulse = 0.6 + 0.4 * Math.sin(now / 90 + p.x);
    ctx.fillStyle = `rgba(255, 122, 198, ${0.25 * pulse})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
    ctx.fill();
    // ciuffo da soffione attorno al seme
    ctx.strokeStyle = '#FFD1EA';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    for (let k = 0; k < 7; k++) {
      const a = Math.PI * (1.12 + k * 0.127);
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + Math.cos(a) * 6, p.y + Math.sin(a) * 6);
    }
    ctx.stroke();
    ctx.fillStyle = SPORE_COLOR;
    ctx.beginPath();
    ctx.arc(p.x, p.y + 0.5, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 122, 198, 0.35)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x - p.vx * 10, p.y - p.vy * 10);
    ctx.stroke();
  }

  // Mensole di luce: piene e brillanti se accese, solo un contorno tratteggiato se spente
  function drawShelves(now) {
    const shelves = state.level.shelves || [];
    shelves.forEach((r, i) => {
      const lit = shelfLit[i + 1];
      if (lit) {
        const a = 0.75 + 0.2 * Math.sin(now / 200 + i);
        const g = ctx.createLinearGradient(0, r[1] - 9, 0, r[1] + r[3] + 12);
        g.addColorStop(0, 'rgba(159, 246, 250, 0)');
        g.addColorStop(0.45, 'rgba(159, 246, 250, 0.34)');
        g.addColorStop(1, 'rgba(159, 246, 250, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(r[0], r[1] - 9, r[2], r[3] + 21);
        ctx.fillStyle = `rgba(108, 214, 228, ${a})`;
        ctx.fillRect(r[0], r[1], r[2], r[3]);
        ctx.fillStyle = '#F1FFFF';
        ctx.fillRect(r[0], r[1], r[2], 1.2);
        // sfaccettature di cristallo
        ctx.strokeStyle = 'rgba(14, 74, 96, 0.55)';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        for (let x = r[0] + 7; x < r[0] + r[2]; x += 9) { ctx.moveTo(x, r[1] + 1.2); ctx.lineTo(x - 3, r[1] + r[3]); }
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(159, 246, 250, 0.07)';
        ctx.fillRect(r[0], r[1], r[2], r[3]);
        ctx.strokeStyle = 'rgba(159, 246, 250, 0.42)';
        ctx.lineWidth = 0.8;
        ctx.setLineDash([3, 3]);
        ctx.strokeRect(r[0] + 0.5, r[1] + 0.5, r[2] - 1, r[3] - 1);
        ctx.setLineDash([]);
      }
    });
  }

  // Funghi-lampada: si accendono al passaggio di un Glow e si spengono dopo 10 s
  function drawBulbs(now) {
    for (const b of state.bulbs) {
      const on = b.t > 0;
      const fade = on ? Math.min(1, b.t / 120) : 0;
      const blink = on && b.t < 120 && Math.floor(now / 120) % 2 === 0 ? 0.4 : 1;
      Art.bulb(ctx, b.x, b.y, on, (0.5 + 0.5 * fade) * blink);
      if (on) {
        // anello che si consuma: quanto resta acceso
        ctx.strokeStyle = 'rgba(255, 230, 109, 0.7)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(b.x, b.y - 13, 15, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (b.t / BULB_TIME));
        ctx.stroke();
      }
    }
  }

  // Buio: velo scuro con fori di luce; le zone già viste restano in penombra
  function drawDarkness() {
    const s = state;
    const lights = [];
    const e = s.level.entrance, ex = s.level.exit;
    lights.push([e.x, e.y - 24, 34], [ex.x, ex.y - 16, 40]);
    for (const c of s.caps) {
      if (c.dead || c.saved) continue;
      lights.push([c.x, c.y - 7, c.glow ? GLOW_RADIUS + 6 : 16]);
    }
    for (const b of s.bulbs) if (b.t > 0) lights.push([b.x, b.y - 12, GLOW_RADIUS * Math.min(1, 0.5 + b.t / 240)]);
    for (const p of s.spores) lights.push([p.x, p.y, 12]);

    const cols = Math.ceil(W / REVEAL_CELL);
    for (const [lx, ly, lr] of lights) {
      const rr = lr * 0.75;
      for (let cy = Math.max(0, Math.floor((ly - rr) / REVEAL_CELL)); cy <= Math.min(Math.ceil(H / REVEAL_CELL) - 1, Math.floor((ly + rr) / REVEAL_CELL)); cy++) {
        for (let cx = Math.max(0, Math.floor((lx - rr) / REVEAL_CELL)); cx <= Math.min(cols - 1, Math.floor((lx + rr) / REVEAL_CELL)); cx++) {
          const dx = (cx + 0.5) * REVEAL_CELL - lx, dy = (cy + 0.5) * REVEAL_CELL - ly;
          if (dx * dx + dy * dy <= rr * rr) revealed[cy * cols + cx] = 1;
        }
      }
    }

    dctx.globalCompositeOperation = 'source-over';
    dctx.clearRect(0, 0, W, H);
    dctx.fillStyle = 'rgba(3, 4, 12, 0.97)';
    dctx.fillRect(0, 0, W, H);
    dctx.globalCompositeOperation = 'destination-out';
    // la memoria delle zone viste è una griglia: ingrandita con sfumatura non si vedono i quadretti
    const rows = Math.ceil(H / REVEAL_CELL);
    if (seenCanvas.width !== cols || seenCanvas.height !== rows) { seenCanvas.width = cols; seenCanvas.height = rows; }
    sctx.clearRect(0, 0, cols, rows);
    sctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    for (let i = 0; i < revealed.length; i++) if (revealed[i]) sctx.fillRect(i % cols, Math.floor(i / cols), 1, 1);
    dctx.imageSmoothingEnabled = true;
    dctx.drawImage(seenCanvas, 0, 0, cols * REVEAL_CELL, rows * REVEAL_CELL);
    for (const [lx, ly, lr] of lights) {
      const g = dctx.createRadialGradient(lx, ly, lr * 0.25, lx, ly, lr);
      g.addColorStop(0, 'rgba(0, 0, 0, 1)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      dctx.fillStyle = g;
      dctx.fillRect(lx - lr, ly - lr, lr * 2, lr * 2);
    }
    dctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(darkCanvas, 0, 0);
    // stesso buio anche fuori dal campo
    const mx = view.ox / view.scale, my = view.oy / view.scale;
    ctx.fillStyle = 'rgba(3, 4, 12, 0.97)';
    if (my > 0) { ctx.fillRect(-mx, -my, W + 2 * mx, my + 0.6); ctx.fillRect(-mx, H - 0.6, W + 2 * mx, my + 0.6); }
    if (mx > 0) { ctx.fillRect(-mx, 0, mx + 0.6, H); ctx.fillRect(W - 0.6, 0, mx + 0.6, H); }

    // riflesso caldo attorno a Glow e lampade accese
    ctx.globalCompositeOperation = 'lighter';
    const warm = (x, y, r, a) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(255, 230, 109, ${a})`);
      g.addColorStop(1, 'rgba(255, 230, 109, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    for (const c of s.caps) if (c.glow && !c.dead && !c.saved) warm(c.x, c.y - 8, GLOW_RADIUS, 0.10);
    for (const b of s.bulbs) if (b.t > 0) warm(b.x, b.y - 12, GLOW_RADIUS, 0.14 * Math.min(1, b.t / 120));
    ctx.globalCompositeOperation = 'source-over';
  }

  // raffiche visibili: trattini che scorrono nella direzione e alla velocità del vento
  let windOff = 0;
  let lastDraw = 0;
  function drawWind(w, now) {
    const dt = Math.min(50, now - lastDraw);
    lastDraw = now;
    if (!state.level.wind) return;
    if (!paused) windOff += w * dt * 0.09;
    const a = Math.min(0.45, 0.12 + Math.abs(w) * 0.35);
    ctx.strokeStyle = `rgba(159, 246, 250, ${a})`;
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    const len = 10 + Math.abs(w) * 30;
    for (let i = 0; i < 14; i++) {
      const y = 20 + ((i * 97) % 220);
      const x = ((i * 173 + windOff) % (W + 60) + W + 60) % (W + 60) - 30;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x - Math.sign(w || 1) * len * 0.5, y - 2.5, x - Math.sign(w || 1) * len, y + 1.5);
      ctx.stroke();
    }
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#06090D';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!state) return;
    ctx.drawImage(bgCanvas, 0, 0);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
    const now = performance.now();
    ctx.imageSmoothingEnabled = true;
    drawAmbient(now);
    drawWind(windAt(state.level, state.tick), now);
    drawEntrance(state.level.entrance, now / 16);
    Art.exit(ctx, state.level.exit.x, state.level.exit.y, now / 16, exitScale);
    if (plantsDirty) paintPlants();
    ctx.drawImage(plantCanvas, 0, 0, W, H);
    ctx.drawImage(terrainCanvas, 0, 0, W, H);
    if (state.bulbs.length) drawBulbs(now);
    drawLinks(now);
    for (let i = 0; i < state.caps.length; i++) {
      const c = state.caps[i];
      if (c.dead || c.saved || c.mode === 'link') continue;
      if (c.mode === 'sprout') drawSprout(c);
      else drawCap(c, i);
    }
    for (const p of state.spores) drawSpore(p, now);
    if (state.bloomAt && !state.over) {
      const n = Math.max(1, Math.ceil((state.bloomAt - state.tick) / 60));
      ctx.font = '700 9px "Exo 2", sans-serif';
      ctx.textAlign = 'center';
      for (const c of state.caps) {
        if (c.dead || c.saved) continue;
        const ty = c.y - (c.mode === 'link' ? 28 : 20);
        ctx.fillStyle = '#06090D';
        ctx.fillText(String(n), c.x + 0.6, ty + 0.6);
        ctx.fillStyle = SPORE_COLOR;
        ctx.fillText(String(n), c.x, ty);
      }
    }
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 30));
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, 1.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (state.level.dark) drawDarkness();
    // le mensole sono luce: si vedono anche nel buio
    if (state.level.shelves) drawShelves(now);
    if (tapFx) {
      ctx.strokeStyle = 'rgba(61, 232, 240, 0.8)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 2]);
      ctx.beginPath();
      ctx.arc(tapFx.x, tapFx.y, 8 + (18 - tapFx.t) * 0.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (paused && state.started && !state.over) {
      const mx = view.ox / view.scale, my = view.oy / view.scale;
      ctx.fillStyle = 'rgba(11, 17, 24, 0.35)';
      ctx.fillRect(-mx, -my, W + 2 * mx, H + 2 * my);
      ctx.font = '600 13px "Exo 2", sans-serif';
      ctx.textAlign = 'center';
      const msg = 'In pausa · assegna i ruoli o trascina la timeline';
      const tw = ctx.measureText(msg).width + 22;
      ctx.fillStyle = 'rgba(11, 17, 24, 0.82)';
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(W / 2 - tw / 2, 6, tw, 23, 11) : ctx.rect(W / 2 - tw / 2, 6, tw, 23); ctx.fill();
      ctx.fillStyle = '#E6F1F5';
      ctx.fillText(msg, W / 2, 22);
    }
  }

  // ---------- Interfaccia ----------
  const fmt = (ticks) => {
    const sec = Math.max(0, Math.floor(ticks / 60));
    return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  };

  let hud = {};
  function setText(id, value) {
    if (hud[id] === value) return;
    hud[id] = value;
    $(id).textContent = value;
  }
  function updateHud() {
    if (!state) return;
    const out = state.caps.filter((c) => !c.dead && !c.saved).length + state.spores.length;
    setText('saved', String(state.saved));
    setText('out', String(out));
    const windEl = $('wind');
    if (state.level.wind) {
      const w = windAt(state.level, state.tick);
      const force = Math.round(Math.abs(w) * 5);
      windEl.hidden = false;
      setText('wind-force', String(force));
      const flip = w < 0 ? 'scaleX(-1)' : 'none';
      if (hud.windFlip !== flip) { hud.windFlip = flip; $('wind-arrow').style.transform = flip; }
      const label = 'Vento ' + (force === 0 ? 'calmo' : (w < 0 ? 'verso sinistra' : 'verso destra') + ', forza ' + force);
      if (hud.windLabel !== label) { hud.windLabel = label; windEl.setAttribute('aria-label', label); }
    } else {
      windEl.hidden = true;
    }
    setText('timer', fmt(state.level.time * 60 - state.tick + 59));
    updateTimeline();
  }

  // Timeline: scala che cresce a blocchi di 15 s, così i segni non scivolano
  let timelineDirty = true;
  let timelineScale = 0;
  function updateTimeline() {
    const s = state;
    const scale = Math.max(1800, Math.ceil(s.maxTick / 900) * 900);
    const scrub = $('scrub');
    if (scale !== timelineScale || timelineDirty) {
      timelineScale = scale;
      timelineDirty = false;
      scrub.max = String(scale);
      const marks = $('tl-marks');
      marks.innerHTML = '';
      const seen = new Set();
      for (const a of s.log) {
        if (seen.has(a.tick)) continue;
        seen.add(a.tick);
        const m = document.createElement('span');
        m.className = 'mark';
        m.style.left = (a.tick / scale * 100) + '%';
        m.style.background = a.role === 'bloom' ? SPORE_COLOR : ROLE_DEFS[a.role].color;
        marks.appendChild(m);
      }
    }
    if (!scrubbing) scrub.value = String(s.tick);
    const track = $('tl-track');
    track.style.setProperty('--p', (s.tick / scale * 100) + '%');
    track.style.setProperty('--q', (s.maxTick / scale * 100) + '%');
    setText('tl-time', fmt(s.tick));
  }

  let scrubbing = false;
  $('scrub').addEventListener('pointerdown', () => {
    if (!state || !state.started) return;
    scrubbing = true;
    paused = true;
    updatePauseUi();
  });
  window.addEventListener('pointerup', () => { scrubbing = false; });
  $('scrub').addEventListener('input', (e) => {
    if (!state || !state.started) { e.target.value = '0'; return; }
    paused = true;
    updatePauseUi();
    const v = Number(e.target.value);
    if (v > state.maxTick) e.target.value = String(state.maxTick);
    seek(Math.min(v, state.maxTick));
  });

  function renderRoles() {
    const list = $('role-list');
    list.innerHTML = '';
    for (const id of ROLE_ORDER) {
      if (!(id in state.level.roles)) continue;
      const def = ROLE_DEFS[id];
      const n = state.roles[id];
      const b = document.createElement('button');
      b.className = 'role' + (id === selectedRole ? ' selected' : '') + (n <= 0 ? ' empty' : '');
      b.setAttribute('aria-label', def.name + ', ' + n + ' disponibili. ' + def.desc);
      b.setAttribute('aria-pressed', id === selectedRole ? 'true' : 'false');
      b.innerHTML = '<span class="name">' + def.name + '</span><span class="count">' + n + '</span>';
      b.prepend(Art.icon(id, 40));
      b.style.setProperty('--role', def.color);
      b.addEventListener('click', () => {
        selectedRole = id;
        sfx('select');
        setRolesOpen(false);
        renderRoles();
      });
      list.appendChild(b);
    }
  }

  function setRolesOpen(open) {
    $('roles').classList.toggle('open', open);
    const t = $('roles-toggle');
    t.setAttribute('aria-expanded', open ? 'true' : 'false');
    t.setAttribute('aria-label', open ? 'Chiudi i ruoli' : 'Mostra i nomi dei ruoli');
    $('chevron').setAttribute('d', open ? 'M15 6 L9 12 L15 18' : 'M9 6 L15 12 L9 18');
  }
  $('roles-toggle').addEventListener('click', () => setRolesOpen(!$('roles').classList.contains('open')));

  function updatePauseUi() {
    $('pause-label').textContent = paused ? 'Riprendi' : 'Pausa';
    $('btn-pause').setAttribute('aria-label', paused ? 'Riprendi' : 'Pausa');
    $('btn-pause').classList.toggle('active', paused);
  }
  $('btn-pause').addEventListener('click', () => {
    if (!state || !state.started || state.over) return;
    paused = !paused;
    updatePauseUi();
  });
  $('btn-rewind').addEventListener('click', () => rewindBy(REWIND_STEP));
  let bloomArmed = 0;
  function setBloomUi(armed) {
    const b = $('btn-bloom');
    b.classList.toggle('armed', armed);
    $('bloom-label').textContent = armed ? 'Sicuro?' : 'Fioritura';
    b.setAttribute('aria-label', armed ? 'Tocca di nuovo per far fiorire tutti i Nailcap' : 'Fioritura: termina il livello dopo 5 secondi');
  }
  $('btn-bloom').addEventListener('click', () => {
    if (!state || !state.started || state.over || state.bloomAt) return;
    if (!bloomArmed) {
      setBloomUi(true);
      bloomArmed = setTimeout(() => { bloomArmed = 0; setBloomUi(false); }, 3000);
      return;
    }
    clearTimeout(bloomArmed);
    bloomArmed = 0;
    setBloomUi(false);
    if (commitBloom() && paused) { paused = false; updatePauseUi(); }
  });
  $('btn-speed').addEventListener('click', () => {
    fast = !fast;
    $('speed-label').textContent = fast ? '2×' : '1×';
    $('btn-speed').setAttribute('aria-label', 'Velocità ' + (fast ? '2×' : '1×'));
    $('btn-speed').classList.toggle('active', fast);
  });
  $('btn-menu').addEventListener('click', showLevels);

  // ---------- Finestre ----------
  const overlay = $('overlay');
  const panel = $('overlay-panel');
  let overlayKind = null;
  function openOverlay(html, kind) {
    panel.innerHTML = html;
    overlay.hidden = false;
    overlayKind = kind || 'other';
  }
  function closeOverlay() { overlay.hidden = true; overlayKind = null; }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  }
  function bind(id, fn) { const el = $(id); if (el) el.addEventListener('click', fn); }

  function rolesChips(level) {
    return '<div class="chips">' + ROLE_ORDER.filter((r) => r in level.roles).map((r) =>
      '<span class="chip" style="border-color:' + ROLE_DEFS[r].color + '">' + ROLE_DEFS[r].name + ' ×' + level.roles[r] + '</span>'
    ).join('') + '</div>';
  }

  function backToGame() {
    if (state && !state.started) showIntro();
    else if (state && state.over) showResult(state.saved >= state.level.goal);
    else closeOverlay();
  }

  function showIntro() {
    const l = state.level;
    const fresh = (l.newRoles || []).map((r) =>
      '<p><strong style="color:' + ROLE_DEFS[r].color + '">Nuovo: ' + ROLE_DEFS[r].name + '</strong> · ' + esc(ROLE_DEFS[r].desc) + '</p>'
    ).join('');
    openOverlay(
      '<h2>' + esc(l.code + ' · ' + l.name) + '</h2>' +
      (l.challenge ? '<p><strong style="color:#FF7AC6">Sfida</strong> · livello facoltativo, più difficile: non serve per aprire il mondo successivo.</p>' : '') +
      fresh +
      '<p>' + esc(l.hint) + '</p>' +
      rolesChips(l) +
      '<p>Salva almeno <strong>' + l.goal + '</strong> Nailcap su ' + l.total + '.</p>' +
      '<div class="row"><button class="btn primary" id="ov-play">Gioca</button><button class="btn" id="ov-levels">Livelli</button></div>'
    );
    bind('ov-play', () => { state.started = true; closeOverlay(); });
    bind('ov-levels', showLevels);
  }

  function allDone(mainOnly) {
    return LEVELS.every((l) => (mainOnly && l.challenge) || progress.done[l.code]);
  }

  function finaleHtml() {
    if (state.finale === 'all') {
      return '<div class="finale"><h2>Nailcap completato al 100%!</h2>' +
        '<p>Hai superato tutti i ' + LEVELS.length + ' livelli, sfide comprese. Tutti i Nailcap del sottobosco sono a casa: grazie per aver giocato!</p></div>';
    }
    if (state.finale === 'main') {
      const left = LEVELS.filter((l) => l.challenge && !progress.done[l.code]).length;
      return '<div class="finale"><h2>Hai completato Nailcap!</h2>' +
        '<p>Tutti i mondi sono superati. ' + (left ? 'Restano ' + left + ' sfide da scoprire nel menu Livelli.' : 'Hai già superato anche tutte le sfide.') + '</p></div>';
    }
    return '';
  }

  function showResult(ok) {
    const l = state.level;
    const hasNext = state.index + 1 < LEVELS.length;
    openOverlay(
      (ok ? finaleHtml() : '') +
      '<h2>' + (ok ? 'Livello superato!' : 'Non ce l\'hanno fatta') + '</h2>' +
      '<p>Salvati <strong>' + state.saved + '</strong> su ' + l.total + ' (obiettivo ' + l.goal + ').</p>' +
      (ok ? '' : '<p>Riavvolgi il tempo e cambia solo la mossa sbagliata.</p>') +
      '<div class="row">' +
      (ok && hasNext ? '<button class="btn primary" id="ov-next">Prossimo livello</button>' : '') +
      '<button class="btn' + (ok ? '' : ' primary') + '" id="ov-rewind">Riavvolgi 10 s</button>' +
      '<button class="btn" id="ov-retry">Ricomincia</button>' +
      '<button class="btn" id="ov-levels">Livelli</button>' +
      (ok && !hasNext ? '<button class="btn" id="ov-title">Schermata iniziale</button>' : '') +
      '</div>'
    );
    bind('ov-next', () => loadLevel(state.index + 1));
    bind('ov-title', showTitle);
    bind('ov-rewind', () => rewindBy(600));
    bind('ov-retry', () => loadLevel(state.index));
    bind('ov-levels', showLevels);
  }

  function showLevels() {
    let html = '';
    for (const w of WORLDS) {
      const items = LEVELS.map((l, i) => ({ l, i })).filter((o) => o.l.world === w.id).map(({ l, i }) => {
        const unlocked = isUnlocked(i);
        const done = !!progress.done[l.code];
        const best = progress.best[l.code];
        const status = done ? 'Completato' + (best ? ' · ' + best + '/' + l.total : '') : unlocked ? 'Da giocare' : 'Bloccato';
        const tag = l.challenge ? 'Sfida · ' : '';
        return '<button class="level' + (done ? ' done' : '') + '" data-i="' + i + '"' + (unlocked ? '' : ' disabled') + '>' +
          '<strong>' + esc(l.code) + '</strong> ' + esc(l.name) +
          '<small>' + tag + status + '</small></button>';
      }).join('');
      html += '<h3 class="world">Mondo ' + w.id + ' · ' + esc(w.name) + '</h3><div class="levels">' + items + '</div>';
    }
    openOverlay(
      '<h2>Livelli</h2>' + html +
      '<div class="row">' +
      (state ? '<button class="btn" id="ov-close">Torna al livello</button><button class="btn" id="ov-restart">Ricomincia livello</button>' : '') +
      '<button class="btn" id="ov-title">Schermata iniziale</button>' +
      '</div>' +
      '<div id="sync-slot" class="sync" hidden></div>',
      'levels'
    );
    panel.querySelectorAll('.level').forEach((b) => {
      b.addEventListener('click', () => loadLevel(Number(b.dataset.i)));
    });
    bind('ov-close', backToGame);
    bind('ov-restart', () => loadLevel(state.index));
    bind('ov-title', showTitle);
    try { window.dispatchEvent(new Event('nailcap:levels-open')); } catch (e) { /* ignora */ }
  }

  function showChangelog() {
    const html = window.NAILCAP_CHANGELOG.map((v) =>
      '<h3>' + esc(v.version) + ' <small>' + esc(v.date) + '</small></h3><ul>' +
      v.items.map((it) => '<li>' + esc(it) + '</li>').join('') + '</ul>'
    ).join('');
    openOverlay('<h2>Nailcap ' + esc(VERSION) + '</h2><div class="changelog">' + html + '</div>' +
      '<div class="row"><button class="btn primary" id="ov-close">Chiudi</button></div>');
    bind('ov-close', backToGame);
  }
  $('version-btn').textContent = VERSION;
  $('rotate-ver').textContent = VERSION;
  $('version-btn').addEventListener('click', showChangelog);


  // ---------- Schermata iniziale ----------
  const titleEl = $('title');
  const tCanvas = $('title-canvas');
  const tctx2 = tCanvas.getContext('2d');
  const tScene = { w: 0, h: 0, dpr: 1, bg: null, walkers: [], spores: [], glider: null, seed: 1 };
  let titleRaf = 0;
  let titleLast = 0;

  // prima il percorso principale, poi le sfide rimaste
  function firstOpenLevel() {
    for (let i = 0; i < LEVELS.length; i++) if (!LEVELS[i].challenge && !progress.done[LEVELS[i].code] && isUnlocked(i)) return i;
    for (let i = 0; i < LEVELS.length; i++) if (!progress.done[LEVELS[i].code] && isUnlocked(i)) return i;
    return -1;
  }

  function refreshTitle() {
    const done = LEVELS.filter((l) => progress.done[l.code]).length;
    const started = done > 0 || (progress.last || 0) > 0;
    // Continua: dall'ultimo livello aperto; se è già superato, dal primo ancora da fare
    let next = Math.min(progress.last || 0, LEVELS.length - 1);
    if (progress.done[LEVELS[next].code]) {
      const open = firstOpenLevel();
      if (open >= 0) next = open;
    }
    titleEl.dataset.next = String(next);
    $('t-play-label').textContent = started ? 'Continua' : 'Gioca';
    $('t-play-sub').textContent = LEVELS[next].code + ' · ' + LEVELS[next].name;
    $('t-progress').textContent = done === LEVELS.length
      ? 'Tutti i ' + LEVELS.length + ' livelli superati!'
      : (done === 1 ? '1 livello superato' : done + ' livelli superati') + ' su ' + LEVELS.length + ' · ' + WORLDS.length + ' mondi';
    $('t-ver').textContent = VERSION;
  }

  function showTitle() {
    closeOverlay();
    paused = true;
    updatePauseUi();
    refreshTitle();
    titleEl.hidden = false;
    if (window.NailcapAudio) window.NailcapAudio.setTheme('title');
    try { window.dispatchEvent(new Event('nailcap:title-open')); } catch (e) { /* ignora */ }
    resizeTitle();
    if (!titleRaf) { titleLast = performance.now(); titleRaf = requestAnimationFrame(titleFrame); }
  }

  function hideTitle() {
    titleEl.hidden = true;
    if (titleRaf) cancelAnimationFrame(titleRaf);
    titleRaf = 0;
    paused = false;
    updatePauseUi();
  }

  $('t-play').addEventListener('click', () => {
    const next = Number(titleEl.dataset.next || 0);
    hideTitle();
    if (!state || state.index !== next || state.started) loadLevel(next);
    else showIntro();
  });
  $('t-levels').addEventListener('click', () => { hideTitle(); showLevels(); });
  $('t-news').addEventListener('click', () => { hideTitle(); showChangelog(); });

  // Scena animata: una parata di Nailcap con qualche ruolo in azione
  function resizeTitle() {
    const r = titleEl.hidden ? { width: window.innerWidth, height: window.innerHeight } : titleEl.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    tScene.w = Math.max(1, r.width);
    tScene.h = Math.max(1, r.height);
    tScene.dpr = dpr;
    tCanvas.width = Math.round(tScene.w * dpr);
    tCanvas.height = Math.round(tScene.h * dpr);
    buildTitleScene();
    if (portraitQuery.matches) drawRotate();
  }

  // Avviso "ruota il telefono": lo stesso sottobosco, con qualche Nailcap in attesa
  function drawRotate() {
    const cv = $('rotate-canvas');
    cv.width = tCanvas.width;
    cv.height = tCanvas.height;
    const c = cv.getContext('2d');
    c.drawImage(tScene.bg, 0, 0);
    c.fillStyle = 'rgba(8, 9, 24, 0.45)';
    c.fillRect(0, 0, cv.width, cv.height);
    c.setTransform(tScene.dpr, 0, 0, tScene.dpr, 0, 0);
    ['walk', 'rooter', 'walk', 'ram', 'stretch', 'clinger'].forEach((kind, i, all) => {
      Art.cap(c, { x: tScene.w * (i + 0.5) / all.length, y: tScene.ground + 1, s: 2.4, dir: i % 2 ? -1 : 1, t: 20 + i * 9, walk: 0.1, glow: i === 2, kind });
    });
  }
  window.addEventListener('resize', () => { if (!titleEl.hidden || portraitQuery.matches) resizeTitle(); });

  function buildTitleScene() {
    const { w, h, dpr } = tScene;
    const rand = Art.rng(4242);
    const bg = document.createElement('canvas');
    bg.width = tCanvas.width;
    bg.height = tCanvas.height;
    const b = bg.getContext('2d');
    // stesso sottobosco del mondo 1, con una striscia di terreno vero in basso
    const ground = h - Math.max(32, h * 0.08);
    const k = Math.max(h / 330, 1);
    const TW = Math.ceil(w / k), TH = Math.ceil((h - ground) / k) + 10;
    b.setTransform(dpr * k, 0, 0, dpr * k, 0, dpr * (ground - H * k));
    Art.scene(b, 1, 0, H - ground / k, TW, H + TH, H, 4242);
    b.translate(0, H);
    const m = new Uint8Array(TW * TH);
    m.fill(1, TW * 10);
    const tc = document.createElement('canvas');
    tc.width = TW * Art.TS;
    tc.height = TH * Art.TS;
    const tcx = tc.getContext('2d');
    Art.terrain(tcx, Art.rockTexture(1, TW, TH, 4242), m, m, 0, 0, TW, TH);
    b.translate(0, -10);
    Art.drawPlants(b, 1, Art.plants(1, m, TW, TH, 4242, []), m, TW);
    b.drawImage(tc, 0, 0, TW, TH);
    const dark = b.createLinearGradient(0, 14, 0, TH);   // le scritte in basso restano leggibili
    dark.addColorStop(0, 'rgba(6, 6, 18, 0)');
    dark.addColorStop(0.5, 'rgba(6, 6, 18, 0.82)');
    b.fillStyle = dark;
    b.fillRect(0, 14, TW, TH);
    tScene.bg = bg;
    tScene.ground = ground;

    // la parata: Nailcap a distanze diverse, qualcuno con un ruolo
    const kinds = ['base', 'stretch', 'glow', 'base', 'clinger', 'base', 'rooter', 'base', 'glow', 'base', 'ram', 'base', 'puff'];
    tScene.walkers = [];
    const count = Math.max(6, Math.round(w / 76));
    for (let i = 0; i < count; i++) {
      tScene.walkers.push({ x: (i / count) * (w + 120) - 60, kind: kinds[i % kinds.length], ph: rand() * 6 });
    }
    tScene.spores = [];
    for (let i = 0; i < 26; i++) tScene.spores.push({ x: rand() * w, y: rand() * h, v: 6 + rand() * 14, r: 0.8 + rand() * 1.6, ph: rand() * 6 });
    tScene.glider = { x: w * 0.2, y: -40, vx: 18 };
  }

  function drawTitleCap(x, y, s, kind, t) {
    Art.cap(tctx2, {
      x, y: y + 1, s, dir: 1, t: t * 60, id: Math.round(t),
      walk: t * 0.9,
      glow: kind === 'glow',
      prog: 0.15,
      kind: kind === 'parasol' ? 'glide' : kind === 'base' || kind === 'glow' ? 'walk' : kind
    });
  }

  function titleFrame(now) {
    titleRaf = requestAnimationFrame(titleFrame);
    const dt = Math.min(0.05, (now - titleLast) / 1000);
    titleLast = now;
    const t = now / 1000;
    const { w, h, dpr, ground } = tScene;
    const c = tctx2;
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (tScene.bg) c.drawImage(tScene.bg, 0, 0);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const s = Math.min(3, Math.max(1.6, h / 220));
    // spore che salgono
    for (const p of tScene.spores) {
      p.y -= p.v * dt;
      if (p.y < -10) { p.y = h + 10; }
      const x = p.x + Math.sin(t * 0.7 + p.ph) * 10;
      c.fillStyle = `rgba(184, 255, 249, ${0.25 + 0.3 * (0.5 + 0.5 * Math.sin(t * 2 + p.ph))})`;
      c.beginPath(); c.arc(x, p.y, p.r, 0, Math.PI * 2); c.fill();
    }
    // la parata
    for (const wk of tScene.walkers) {
      wk.x += 16 * dt * (s / 2);
      if (wk.x > w + 60) wk.x = -60;
      drawTitleCap(wk.x, ground, s, wk.kind, t + wk.ph);
    }
    // un Parasol che plana dall'alto
    const gl = tScene.glider;
    gl.y += 22 * dt;
    gl.x += Math.sin(t * 0.8) * 10 * dt + 6 * dt;
    if (gl.y > ground) { gl.y = -40; gl.x = w * (0.1 + ((Math.floor(t) * 37) % 70) / 100); }
    drawTitleCap(gl.x, gl.y, s, 'parasol', t);
  }

  // ---------- Ciclo principale ----------
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    let dt = now - last;
    last = now;
    if (dt > 250) dt = 250;
    const running = state && state.started && !state.over && !paused && overlay.hidden && titleEl.hidden && !portraitQuery.matches;
    if (running) {
      acc += dt * (fast ? 2 : 1);
      while (acc >= TICK) {
        step();
        acc -= TICK;
        if (state.over) break;
      }
    } else {
      acc = 0;
    }
    draw();
    updateHud();
    const au = window.NailcapAudio;
    if (au && state) {
      // musica più bassa in pausa e con le finestre aperte; vento solo mentre si gioca
      au.setDuck(paused || !overlay.hidden);
      au.setWind(running && state.level.wind ? Math.abs(windAt(state.level, state.tick)) : 0);
      if (!titleEl.hidden) au.setTheme('title');
      else au.setTheme('w' + state.level.world);
    }
    requestAnimationFrame(frame);
  }

  resize();
  loadLevel(Math.min(progress.last || 0, LEVELS.length - 1));
  requestAnimationFrame(frame);
  showTitle();

  // Esposto per i test automatici
  window.__nailcap = {
    get state() { return state; },
    step, loadLevel, solid, seek, commitAction, commitBloom,
    wind: (t) => windAt(state.level, t),
    get mask() { return mask; },
    get shelfLit() { return shelfLit; }
  };
})();
