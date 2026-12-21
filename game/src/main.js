// Saffron Skyline — Lantern Ring Run
// A sunset archipelago flight game: thread 14 glowing lantern rings over islands,
// harbours and a lighthouse coast before the light fades, then land on the home strip.
// Chase view, keyboard + mouse, deterministic seeded world, no network, no assets:
// every pixel is drawn with canvas paths at runtime.
'use strict';

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const statusEl = document.getElementById('status');
let W = 1280, H = 720, DPR = 1;
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
window.addEventListener('resize', resize); resize();

const qs = new URLSearchParams(location.search);
const SHOT = qs.get('shot') || '';
const SEED = (parseInt(qs.get('seed') || '7', 10) || 7) >>> 0;

// ---- deterministic RNG ------------------------------------------------------
function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry(SEED * 2654435761);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;

// ---- world generation -------------------------------------------------------
const COURSE = 6200;               // metres to the home strip
const RING_COUNT = 14;
const rings = [];
{
  let x = 0, y = 62;
  for (let i = 0; i < RING_COUNT; i++) {
    x = clamp(x + (rng() - 0.5) * 95, -72, 72);
    y = clamp(y + (rng() - 0.5) * 52, 30, 118);
    rings.push({ d: 520 + i * 395, x, y, r: 17 - Math.min(4, i * 0.3), hit: 0, passed: false });
  }
}
const islands = [], mountains = [], clouds = [], balloons = [], mills = [], boats = [], stars = [];
for (let i = 0; i < 46; i++) islands.push({ d: rng() * (COURSE + 2600) - 500, x: (rng() - 0.5) * 620, r: 55 + rng() * 165, hue: rng(), town: rng() < 0.42, seed: rng() * 100 });
for (let i = 0; i < 26; i++) mountains.push({ d: rng() * (COURSE + 3200) - 600, x: (rng() < 0.5 ? -1 : 1) * (150 + rng() * 330), h: 70 + rng() * 150, w: 90 + rng() * 170 });
for (let i = 0; i < 34; i++) clouds.push({ d: rng() * (COURSE + 2400) - 400, x: (rng() - 0.5) * 760, y: 118 + rng() * 150, s: 44 + rng() * 85, warm: rng() });
for (let i = 0; i < 7; i++) balloons.push({ d: 500 + rng() * COURSE, x: (rng() - 0.5) * 380, y: 80 + rng() * 90, hue: rng() * 360, bob: rng() * TAU });
for (let i = 0; i < 9; i++) mills.push({ d: 300 + rng() * COURSE, x: (rng() < 0.5 ? -1 : 1) * (60 + rng() * 150), ph: rng() * TAU });
for (let i = 0; i < 22; i++) boats.push({ d: rng() * (COURSE + 1800) - 300, x: (rng() - 0.5) * 520, ph: rng() * TAU });
for (let i = 0; i < 130; i++) stars.push({ x: rng(), y: rng() * 0.34, s: rng() * 1.6 + 0.4, tw: rng() * TAU });
const lighthouse = { d: 3350, x: -118 };

// ---- game state -------------------------------------------------------------
const G = {
  mode: 'title', t: 0, dist: 0, px: 0, py: 62, vx: 0, vy: 0,
  speed: 74, throttle: 0.62, bank: 0, pitch: 0, heading: 352,
  score: 0, combo: 0, bestCombo: 0, ringsHit: 0, time: 0, timeLeft: 105,
  boost: 1, shake: 0, flash: 0, msg: '', msgT: 0, wind: 0, landed: false,
  particles: [], trail: [], grade: '', finished: false,
};
function reset() {
  G.dist = 0; G.px = 0; G.py = 62; G.vx = 0; G.vy = 0; G.speed = 74;
  G.throttle = 0.62; G.bank = 0; G.pitch = 0; G.score = 0; G.combo = 0;
  G.bestCombo = 0; G.ringsHit = 0; G.time = 0; G.timeLeft = 105; G.boost = 1;
  G.finished = false; G.landed = false; G.particles.length = 0; G.trail.length = 0;
  for (const r of rings) { r.hit = 0; r.passed = false; }
}
function say(s) { if (statusEl) statusEl.textContent = s; }

// ---- input ------------------------------------------------------------------
const keys = {};
let mouseX = 0.5, mouseY = 0.5, mouseActive = false;
window.addEventListener('keydown', e => {
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
  keys[e.code] = true; initAudio();
  if ((e.code === 'Enter' || e.code === 'Space') && G.mode !== 'play') startRun();
  if (e.code === 'KeyR' && G.mode === 'play') { reset(); G.mode = 'play'; }
  if (e.code === 'KeyP') G.paused = !G.paused;
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('pointermove', e => { mouseX = e.clientX / W; mouseY = e.clientY / H; mouseActive = true; });
window.addEventListener('pointerdown', () => { initAudio(); if (G.mode !== 'play') startRun(); });
function startRun() { if (SHOT) return; reset(); G.mode = 'play'; say('Run started. Thread the lantern rings.'); }

// ---- audio (synthesised, gesture-gated) --------------------------------------
let AC = null, engineOsc = null, engineGain = null;
function initAudio() {
  if (AC || SHOT) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = AC.createOscillator(); engineOsc.type = 'sawtooth';
    const filt = AC.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 420;
    engineGain = AC.createGain(); engineGain.gain.value = 0.0;
    engineOsc.connect(filt).connect(engineGain).connect(AC.destination);
    engineOsc.start();
  } catch (e) { AC = null; }
}
function chime(combo) {
  if (!AC) return;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = 'sine'; o.frequency.value = 660 * Math.pow(1.059, Math.min(combo, 12));
  g.gain.setValueAtTime(0.16, AC.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + 0.55);
  o.connect(g).connect(AC.destination); o.start(); o.stop(AC.currentTime + 0.6);
}

// ---- projection ---------------------------------------------------------------
// Camera sits behind/above the plane; world point (x = lateral m, y = altitude m,
// d = along-course m) projects with a pinhole model. Horizon breathes with pitch.
function horizonY() { return H * 0.44 + G.pitch * H * 0.16; }
function project(x, y, d) {
  const z = d - G.dist;
  if (z < 4) return null;
  const f = H * 1.55;
  const s = f / z;
  return { x: W / 2 + (x - G.px * 0.62) * s, y: horizonY() + (G.py - y) * s, s, z };
}

// ---- sky ----------------------------------------------------------------------
function drawSky() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#241447'); g.addColorStop(0.34, '#5b2a6e');
  g.addColorStop(0.52, '#c94f6d'); g.addColorStop(0.64, '#f08a4b');
  g.addColorStop(0.72, '#ffc46b'); g.addColorStop(1, '#2b4a73');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // stars fading in overhead
  for (const st of stars) {
    const a = clamp(0.85 - st.y * 2.2, 0, 0.85) * (0.6 + 0.4 * Math.sin(G.t * 2 + st.tw));
    ctx.fillStyle = `rgba(255,244,214,${a.toFixed(3)})`;
    ctx.fillRect(st.x * W, st.y * H, st.s, st.s);
  }
  // sun low on the horizon, ahead-left
  const sx = W * 0.5 - G.px * 1.1, sy = horizonY() - H * 0.055, sr = H * 0.085;
  const glow = ctx.createRadialGradient(sx, sy, sr * 0.2, sx, sy, sr * 6.5);
  glow.addColorStop(0, 'rgba(255,214,140,0.85)'); glow.addColorStop(0.35, 'rgba(255,150,90,0.32)');
  glow.addColorStop(1, 'rgba(255,120,80,0)');
  ctx.fillStyle = glow; ctx.fillRect(sx - sr * 6.5, sy - sr * 6.5, sr * 13, sr * 13);
  ctx.fillStyle = '#ffe9b8'; ctx.beginPath(); ctx.arc(sx, sy, sr, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fff7dd'; ctx.beginPath(); ctx.arc(sx, sy, sr * 0.78, 0, TAU); ctx.fill();
  // far silhouette ranges (two parallax layers)
  for (let layer = 0; layer < 2; layer++) {
    ctx.fillStyle = layer ? 'rgba(74,38,92,0.75)' : 'rgba(52,28,78,0.55)';
    ctx.beginPath(); ctx.moveTo(0, horizonY() + 2);
    const base = horizonY() - H * (layer ? 0.045 : 0.09);
    const off = (G.dist * (layer ? 0.012 : 0.006) + G.px * (layer ? 0.6 : 0.3)) % 340;
    for (let x = -340; x <= W + 340; x += 85) {
      const n = Math.sin((x + off) * 0.011 + layer * 7.3) * 0.5 + Math.sin((x + off) * 0.004 + layer * 3.1) * 0.5;
      ctx.lineTo(x - off, base - Math.abs(n) * H * (layer ? 0.075 : 0.12));
      ctx.lineTo(x - off + 42, base + H * 0.012);
    }
    ctx.lineTo(W, horizonY() + 2); ctx.closePath(); ctx.fill();
  }
}

// ---- sea + terrain --------------------------------------------------------------
function drawSea() {
  const hy = horizonY();
  const g = ctx.createLinearGradient(0, hy, 0, H);
  g.addColorStop(0, '#e88a5a'); g.addColorStop(0.12, '#9a5f7e');
  g.addColorStop(0.4, '#3d5a8a'); g.addColorStop(1, '#1d3a63');
  ctx.fillStyle = g; ctx.fillRect(0, hy, W, H - hy);
  // sun glitter path
  const sx = W * 0.5 - G.px * 1.1;
  for (let i = 0; i < 90; i++) {
    const yy = hy + Math.pow((i * 37 % 97) / 97, 1.6) * (H - hy);
    const spread = 14 + (yy - hy) * 0.55;
    const xx = sx + Math.sin(i * 12.9898 + Math.floor(G.t * 3) * 0.7) * spread;
    const len = 6 + (yy - hy) * 0.09;
    ctx.strokeStyle = `rgba(255,205,130,${(0.10 + (yy - hy) / (H - hy) * 0.4).toFixed(3)})`;
    ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(xx - len / 2, yy); ctx.lineTo(xx + len / 2, yy); ctx.stroke();
  }
  // moving wave streaks for speed sensation
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 46; i++) {
    const d = ((i * 173 + 400 - (G.dist % 173)) % 3200);
    const p = project(Math.sin(i * 91.7) * 300, 0, G.dist + 60 + d);
    if (!p || p.y > H + 20) continue;
    ctx.strokeStyle = 'rgba(190,220,255,0.20)';
    const len = clamp(p.s * 14, 4, 90);
    ctx.beginPath(); ctx.moveTo(p.x - len / 2, p.y); ctx.lineTo(p.x + len / 2, p.y); ctx.stroke();
  }
}
function islandShape(p, r, seed, squash) {
  ctx.beginPath();
  const pts = 14;
  for (let i = 0; i <= pts; i++) {
    const a = (i / pts) * TAU;
    const wob = 1 + 0.22 * Math.sin(a * 3 + seed) + 0.12 * Math.sin(a * 5 + seed * 2.7);
    const x = p.x + Math.cos(a) * r * wob;
    const y = p.y + Math.sin(a) * r * squash * wob;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath();
}
function drawIsland(isl) {
  const p = project(isl.x, 0, isl.d);
  if (!p || p.z > 3400 || p.z < 175) return;
  const r = isl.r * p.s;
  if (r < 2 || p.x + r < -80 || p.x - r > W + 80 || p.y - r > H + 60) return;
  const squash = 0.34;
  // foam + beach + grass
  ctx.fillStyle = 'rgba(255,240,210,0.5)'; islandShape({ x: p.x, y: p.y + r * 0.05 }, r * 1.09, isl.seed, squash); ctx.fill();
  ctx.fillStyle = '#e8c188'; islandShape(p, r, isl.seed, squash); ctx.fill();
  const g = ctx.createLinearGradient(p.x, p.y - r * squash, p.x, p.y + r * squash);
  g.addColorStop(0, isl.hue < 0.5 ? '#7fae56' : '#5d9c5f'); g.addColorStop(1, '#2f6b4a');
  ctx.fillStyle = g; islandShape(p, r * 0.93, isl.seed + 1.3, squash); ctx.fill();
  if (r > 26) { // field patches + tree speckle + hill shading
    const rr = mulberry((isl.seed * 1000) | 0);
    for (let i = 0; i < 7; i++) {
      const fx = p.x + (rr() - 0.5) * r * 1.25, fy = p.y + (rr() - 0.5) * r * squash * 1.2;
      ctx.fillStyle = ['rgba(240,200,110,0.55)', 'rgba(120,180,90,0.55)', 'rgba(200,150,90,0.5)'][i % 3];
      ctx.beginPath(); ctx.ellipse(fx, fy, r * (0.10 + rr() * 0.13), r * squash * (0.16 + rr() * 0.2), rr(), 0, TAU); ctx.fill();
    }
    ctx.fillStyle = 'rgba(24,70,44,0.8)';
    for (let i = 0; i < Math.min(42, r * 0.5); i++) {
      const a = rr() * TAU, rad = Math.sqrt(rr()) * r * 0.8;
      ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * rad, p.y + Math.sin(a) * rad * squash, clamp(r * 0.022, 1, 4.5), 0, TAU); ctx.fill();
    }
  }
  if (isl.town && r > 34) { // harbour village: lit windows + roofs
    const rr = mulberry(((isl.seed + 9) * 777) | 0);
    for (let i = 0; i < 16; i++) {
      const hx = p.x + (rr() - 0.5) * r * 1.05, hy2 = p.y + (rr() - 0.5) * r * squash * 1.05;
      const s = clamp(r * 0.045, 2, 9);
      ctx.fillStyle = '#f3e2c2'; ctx.fillRect(hx - s / 2, hy2 - s * 0.7, s, s * 0.7);
      ctx.fillStyle = '#b5523c'; ctx.beginPath();
      ctx.moveTo(hx - s * 0.62, hy2 - s * 0.7); ctx.lineTo(hx, hy2 - s * 1.25); ctx.lineTo(hx + s * 0.62, hy2 - s * 0.7); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,214,120,0.95)'; ctx.fillRect(hx - s * 0.16, hy2 - s * 0.5, s * 0.32, s * 0.34);
    }
  }
}
function drawMountain(m) {
  const p = project(m.x, 0, m.d);
  if (!p || p.z > 3600 || p.z < 460) return;
  const w = m.w * p.s, h = m.h * p.s;
  if (w < 3 || p.x + w < -60 || p.x - w > W + 60) return;
  const g = ctx.createLinearGradient(p.x - w, p.y, p.x + w, p.y);
  g.addColorStop(0, '#4a3a72'); g.addColorStop(0.52, '#7a5a8e'); g.addColorStop(1, '#3c2f63');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(p.x - w, p.y); ctx.lineTo(p.x - w * 0.18, p.y - h * 0.72);
  ctx.lineTo(p.x, p.y - h); ctx.lineTo(p.x + w * 0.3, p.y - h * 0.6); ctx.lineTo(p.x + w, p.y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,240,225,0.92)'; // snow cap lit by sunset
  ctx.beginPath(); ctx.moveTo(p.x - w * 0.13, p.y - h * 0.8); ctx.lineTo(p.x, p.y - h);
  ctx.lineTo(p.x + w * 0.15, p.y - h * 0.78); ctx.lineTo(p.x + w * 0.05, p.y - h * 0.72);
  ctx.lineTo(p.x - w * 0.04, p.y - h * 0.76); ctx.closePath(); ctx.fill();
}
function drawRunway(d0, label) {
  const near = project(0, 0, d0), far = project(0, 0, d0 + 340);
  if (!near || !far) return;
  const nw = 15 * near.s, fw = 15 * far.s;
  ctx.fillStyle = '#33383f';
  ctx.beginPath(); ctx.moveTo(near.x - nw, near.y); ctx.lineTo(far.x - fw, far.y);
  ctx.lineTo(far.x + fw, far.y); ctx.lineTo(near.x + nw, near.y); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = Math.max(1, near.s * 0.5);
  ctx.beginPath(); ctx.moveTo(near.x - nw, near.y); ctx.lineTo(far.x - fw, far.y);
  ctx.moveTo(near.x + nw, near.y); ctx.lineTo(far.x + fw, far.y); ctx.stroke();
  for (let i = 0; i < 9; i++) { // centreline dashes + edge lights
    const a = project(0, 0, d0 + i * 40), b = project(0, 0, d0 + i * 40 + 18);
    if (!a || !b) continue;
    ctx.strokeStyle = 'rgba(255,244,200,0.95)'; ctx.lineWidth = Math.max(1, a.s * 1.1);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    for (const side of [-1, 1]) {
      const e = project(side * 16.5, 0, d0 + i * 40);
      if (!e) continue;
      const pulse = 0.65 + 0.35 * Math.sin(G.t * 5 - i * 0.9);
      ctx.fillStyle = `rgba(255,190,90,${pulse.toFixed(2)})`;
      ctx.beginPath(); ctx.arc(e.x, e.y, clamp(e.s * 1.5, 1.2, 6), 0, TAU); ctx.fill();
    }
  }
  if (label && near.z < 1500) {
    ctx.fillStyle = 'rgba(255,240,210,0.9)';
    ctx.font = `700 ${clamp(near.s * 9, 9, 30)}px system-ui,sans-serif`;
    ctx.textAlign = 'center'; ctx.fillText(label, near.x, near.y + clamp(near.s * 12, 12, 40));
  }
}

// ---- props ----------------------------------------------------------------------
function drawCloud(c) {
  const p = project(c.x, c.y, c.d);
  if (!p || p.z > 3000) return;
  const s = c.s * p.s;
  if (s < 3 || p.x + s * 2.4 < 0 || p.x - s * 2.4 > W) return;
  const warm = c.warm;
  for (let i = 0; i < 6; i++) {
    const ox = (i - 2.5) * s * 0.36, oy = Math.sin(i * 2.1 + c.d) * s * 0.12;
    const r = s * (0.50 - Math.abs(i - 2.5) * 0.06);
    const g = ctx.createRadialGradient(p.x + ox, p.y + oy - r * 0.35, r * 0.15, p.x + ox, p.y + oy, r);
    g.addColorStop(0, warm > 0.5 ? 'rgba(255,214,190,0.78)' : 'rgba(255,236,220,0.78)');
    g.addColorStop(0.65, warm > 0.5 ? 'rgba(244,150,140,0.38)' : 'rgba(220,170,190,0.38)');
    g.addColorStop(1, 'rgba(200,140,170,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x + ox, p.y + oy, r, 0, TAU); ctx.fill();
  }
}
function drawBalloon(b) {
  const y = b.y + Math.sin(G.t * 0.5 + b.bob) * 3;
  const p = project(b.x, y, b.d);
  if (!p || p.z > 2600) return;
  const r = 11 * p.s;
  if (r < 2) return;
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = `hsl(${(b.hue + i * 26) % 360} 72% ${58 - Math.abs(i - 3) * 5}%)`;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r * Math.sin(Math.PI * (i + 0.5) / 7), r * 1.12, 0, 0, TAU);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(60,40,30,0.8)'; ctx.lineWidth = Math.max(1, r * 0.05);
  ctx.beginPath(); ctx.moveTo(p.x - r * 0.4, p.y + r * 0.95); ctx.lineTo(p.x - r * 0.22, p.y + r * 1.45);
  ctx.moveTo(p.x + r * 0.4, p.y + r * 0.95); ctx.lineTo(p.x + r * 0.22, p.y + r * 1.45); ctx.stroke();
  ctx.fillStyle = '#8a5a34'; ctx.fillRect(p.x - r * 0.26, p.y + r * 1.45, r * 0.52, r * 0.4);
}
function drawMill(m) {
  const base = project(m.x, 0, m.d), top = project(m.x, 34, m.d);
  if (!base || !top || base.z > 2400) return;
  ctx.strokeStyle = 'rgba(240,238,245,0.95)'; ctx.lineWidth = Math.max(1, base.s * 1.6);
  ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
  const bl = 17 * base.s, a0 = G.t * 1.7 + m.ph;
  ctx.lineWidth = Math.max(1, base.s * 1.1);
  for (let i = 0; i < 3; i++) {
    const a = a0 + i * TAU / 3;
    ctx.beginPath(); ctx.moveTo(top.x, top.y);
    ctx.lineTo(top.x + Math.cos(a) * bl, top.y + Math.sin(a) * bl); ctx.stroke();
  }
  ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(top.x, top.y, Math.max(1.2, base.s * 1.6), 0, TAU); ctx.fill();
}
function drawBoat(b) {
  const p = project(b.x, 0, b.d);
  if (!p || p.z > 2200) return;
  const s = p.s;
  if (s < 0.02) return;
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 2 * s, 16 * s, 2.4 * s, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#7a3b2e';
  ctx.beginPath(); ctx.moveTo(p.x - 9 * s, p.y); ctx.lineTo(p.x + 9 * s, p.y);
  ctx.lineTo(p.x + 6 * s, p.y + 3.4 * s); ctx.lineTo(p.x - 6 * s, p.y + 3.4 * s); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,246,230,0.96)';
  ctx.beginPath(); ctx.moveTo(p.x, p.y - 15 * s); ctx.lineTo(p.x, p.y - 1 * s); ctx.lineTo(p.x + 7.5 * s, p.y - 1 * s); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,210,170,0.9)';
  ctx.beginPath(); ctx.moveTo(p.x - 0.8 * s, p.y - 13 * s); ctx.lineTo(p.x - 0.8 * s, p.y - 1 * s); ctx.lineTo(p.x - 6 * s, p.y - 1 * s); ctx.closePath(); ctx.fill();
}
function drawLighthouse() {
  const base = project(lighthouse.x, 0, lighthouse.d), top = project(lighthouse.x, 46, lighthouse.d);
  if (!base || !top || base.z > 3000) return;
  const w = Math.max(2, 5.5 * base.s);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? '#e8e2d4' : '#c94f4f';
    const y0 = lerp(base.y, top.y, i / 5), y1 = lerp(base.y, top.y, (i + 1) / 5);
    const w0 = w * (1 - i * 0.09), w1 = w * (1 - (i + 1) * 0.09);
    ctx.beginPath(); ctx.moveTo(base.x - w0, y0); ctx.lineTo(base.x - w1, y1);
    ctx.lineTo(base.x + w1, y1); ctx.lineTo(base.x + w0, y0); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#2c2c38'; ctx.fillRect(top.x - w * 0.62, top.y - w * 0.5, w * 1.24, w * 0.55);
  const beamA = Math.sin(G.t * 0.7) * 0.5;
  const bg = ctx.createLinearGradient(top.x, top.y, top.x + Math.cos(beamA) * W * 0.4, top.y + Math.sin(beamA) * H * 0.1);
  bg.addColorStop(0, 'rgba(255,240,180,0.5)'); bg.addColorStop(1, 'rgba(255,240,180,0)');
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.moveTo(top.x, top.y);
  ctx.lineTo(top.x + Math.cos(beamA - 0.06) * W * 0.42, top.y + Math.sin(beamA - 0.06) * H * 0.12);
  ctx.lineTo(top.x + Math.cos(beamA + 0.06) * W * 0.42, top.y + Math.sin(beamA + 0.06) * H * 0.12);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffeeb0'; ctx.beginPath(); ctx.arc(top.x, top.y - w * 0.2, w * 0.34, 0, TAU); ctx.fill();
}

// ---- rings ----------------------------------------------------------------------
function nextRing() { return rings.find(r => !r.passed) || null; }
function drawRing(r, isNext) {
  const p = project(r.x, r.y, r.d);
  if (!p || p.z > 2600 || p.z < 6) return;
  const rad = r.r * p.s;
  if (rad < 2) return;
  const pulse = 1 + Math.sin(G.t * 4 + r.d * 0.01) * 0.035;
  const R = rad * pulse;
  const col = r.hit === 1 ? '120,255,170' : r.hit === -1 ? '150,150,170' : isNext ? '255,196,80' : '255,150,120';
  // outer glow + double torus band + lantern bulbs around the rim
  ctx.strokeStyle = `rgba(${col},${isNext ? 0.30 : 0.16})`;
  ctx.lineWidth = Math.max(2, R * 0.30);
  ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, TAU); ctx.stroke();
  ctx.strokeStyle = `rgba(${col},0.98)`;
  ctx.lineWidth = Math.max(1.6, R * 0.10);
  ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,246,220,0.9)';
  ctx.lineWidth = Math.max(1, R * 0.035);
  ctx.beginPath(); ctx.arc(p.x, p.y, R * 0.93, 0, TAU); ctx.stroke();
  const bulbs = 12;
  for (let i = 0; i < bulbs; i++) {
    const a = (i / bulbs) * TAU + G.t * (isNext ? 0.9 : 0.25);
    const bx = p.x + Math.cos(a) * R, by = p.y + Math.sin(a) * R;
    const br = clamp(R * 0.075, 1.2, 9) * (1 + 0.25 * Math.sin(G.t * 6 + i * 1.7));
    const gg = ctx.createRadialGradient(bx, by, 0, bx, by, br * 2.6);
    gg.addColorStop(0, `rgba(${col},0.95)`); gg.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(bx, by, br * 2.6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff6dc'; ctx.beginPath(); ctx.arc(bx, by, br * 0.55, 0, TAU); ctx.fill();
  }
  if (isNext && p.z < 900) { // distance tag
    ctx.fillStyle = 'rgba(20,16,40,0.72)';
    const label = `${Math.round(p.z)} m`;
    ctx.font = `700 ${clamp(R * 0.22, 11, 22)}px system-ui,sans-serif`;
    const tw = ctx.measureText(label).width + 16;
    ctx.beginPath(); ctx.roundRect(p.x - tw / 2, p.y - R - 34, tw, 24, 8); ctx.fill();
    ctx.fillStyle = '#ffd98a'; ctx.textAlign = 'center';
    ctx.fillText(label, p.x, p.y - R - 17);
  }
}

// ---- the plane --------------------------------------------------------------------
function drawPlaneShadow() {
  const p = project(G.px, 0, G.dist + 26);
  if (!p) return;
  const a = clamp(0.42 - G.py * 0.0022, 0.08, 0.42);
  ctx.fillStyle = `rgba(10,18,40,${a.toFixed(3)})`;
  ctx.beginPath(); ctx.ellipse(p.x, p.y, H * 0.16, H * 0.028, -G.bank * 0.4, 0, TAU); ctx.fill();
}
function drawPlane() {
  const cx = W / 2 + G.vx * 1.1, cy = H * 0.74 - G.vy * 0.55 + Math.sin(G.t * 2.2) * 3;
  const S = H / 720; // design units
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(G.bank * 0.85);
  ctx.scale(S, S);
  // lantern contrails from wingtips
  for (const side of [-1, 1]) {
    const g = ctx.createLinearGradient(side * 215, 6, side * 250, 150);
    g.addColorStop(0, 'rgba(255,200,120,0.55)'); g.addColorStop(1, 'rgba(255,170,110,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(side * 208, 2); ctx.lineTo(side * 224, 8);
    ctx.lineTo(side * 268, 158); ctx.lineTo(side * 238, 158); ctx.closePath(); ctx.fill();
  }
  // tail fin + horizontal stabiliser (behind fuselage)
  let g = ctx.createLinearGradient(0, -96, 0, -20);
  g.addColorStop(0, '#ff9a52'); g.addColorStop(1, '#d94f43');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(-7, -34); ctx.quadraticCurveTo(-4, -92, 14, -104);
  ctx.quadraticCurveTo(30, -108, 30, -88); ctx.quadraticCurveTo(28, -52, 16, -30); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe3ae'; ctx.beginPath(); ctx.arc(15, -82, 9, 0, TAU); ctx.fill();
  ctx.fillStyle = '#c94f43'; ctx.font = '900 13px system-ui,sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('S', 15, -77);
  g = ctx.createLinearGradient(-118, 0, 118, 0);
  g.addColorStop(0, '#b8433a'); g.addColorStop(0.5, '#e86a4e'); g.addColorStop(1, '#b8433a');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(-118, -16); ctx.quadraticCurveTo(-60, -30, 0, -28);
  ctx.quadraticCurveTo(60, -30, 118, -16); ctx.quadraticCurveTo(60, -8, 0, -10);
  ctx.quadraticCurveTo(-60, -8, -118, -16); ctx.closePath(); ctx.fill();
  // main wings with sunset gradient, ribs and aileron lines
  for (const side of [-1, 1]) {
    g = ctx.createLinearGradient(0, -14, side * 228, 26);
    g.addColorStop(0, '#f6b25e'); g.addColorStop(0.55, '#ee7f4a'); g.addColorStop(1, '#c94f43');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(side * 26, -18);
    ctx.quadraticCurveTo(side * 140, -26, side * 226, -2);
    ctx.quadraticCurveTo(side * 234, 4, side * 224, 12);
    ctx.quadraticCurveTo(side * 130, 24, side * 30, 22);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(120,40,30,0.35)'; ctx.lineWidth = 1.6;
    for (let i = 1; i <= 5; i++) {
      const x = side * (44 + i * 34);
      ctx.beginPath(); ctx.moveTo(x, -20 + i * 2.4); ctx.quadraticCurveTo(x + side * 4, 0, x, 20 - i * 1.2); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,230,190,0.75)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(side * 30, -17); ctx.quadraticCurveTo(side * 140, -25, side * 224, -3); ctx.stroke();
    // roundel
    ctx.fillStyle = '#fff3da'; ctx.beginPath(); ctx.ellipse(side * 168, 2, 21, 8.5, side * 0.06, 0, TAU); ctx.fill();
    ctx.fillStyle = '#31517d'; ctx.beginPath(); ctx.ellipse(side * 168, 2, 13, 5.2, side * 0.06, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffb84d'; ctx.beginPath(); ctx.ellipse(side * 168, 2, 5.5, 2.4, side * 0.06, 0, TAU); ctx.fill();
    // wingtip lantern
    const lg = ctx.createRadialGradient(side * 226, 6, 0, side * 226, 6, 30);
    lg.addColorStop(0, side < 0 ? 'rgba(255,90,80,0.95)' : 'rgba(110,255,170,0.95)');
    lg.addColorStop(1, 'rgba(255,180,90,0)');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(side * 226, 6, 30, 0, TAU); ctx.fill();
    ctx.fillStyle = side < 0 ? '#ff6a5e' : '#7dffb0';
    ctx.beginPath(); ctx.arc(side * 226, 6, 5, 0, TAU); ctx.fill();
  }
  // fuselage (chase view: rounded body tapering to the tail cone toward viewer)
  g = ctx.createLinearGradient(-46, 0, 46, 0);
  g.addColorStop(0, '#a83e36'); g.addColorStop(0.28, '#e86a4e');
  g.addColorStop(0.5, '#ffb066'); g.addColorStop(0.72, '#e86a4e'); g.addColorStop(1, '#a83e36');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-40, 58);
  ctx.quadraticCurveTo(-52, -6, -30, -44);
  ctx.quadraticCurveTo(-14, -66, 0, -66);
  ctx.quadraticCurveTo(14, -66, 30, -44);
  ctx.quadraticCurveTo(52, -6, 40, 58);
  ctx.quadraticCurveTo(20, 76, 0, 76);
  ctx.quadraticCurveTo(-20, 76, -40, 58);
  ctx.closePath(); ctx.fill();
  // cheatline stripe + belly shade
  ctx.fillStyle = 'rgba(255,227,174,0.9)';
  ctx.beginPath(); ctx.moveTo(-47, 26); ctx.quadraticCurveTo(0, 40, 47, 26);
  ctx.lineTo(44, 40); ctx.quadraticCurveTo(0, 54, -44, 40); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(90,26,24,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 66, 34, 12, 0, 0, Math.PI); ctx.fill();
  // canopy with sky reflection + pilot silhouette + lit instrument glow
  g = ctx.createLinearGradient(-24, -64, 24, -18);
  g.addColorStop(0, '#bfe6ff'); g.addColorStop(0.45, '#5d8fc4'); g.addColorStop(1, '#2c4a78');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(-25, -22);
  ctx.quadraticCurveTo(-27, -58, 0, -64);
  ctx.quadraticCurveTo(27, -58, 25, -22);
  ctx.quadraticCurveTo(0, -12, -25, -22); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(38,30,52,0.92)';
  ctx.beginPath(); ctx.arc(0, -40, 10.5, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -22, 15, 9, 0, Math.PI, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(-11, -50, 7, 13, 0.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,140,0.95)'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(-25, -22); ctx.quadraticCurveTo(0, -12, 25, -22); ctx.stroke();
  // exhaust shimmer + tail lantern
  const tg = ctx.createRadialGradient(0, 74, 0, 0, 74, 26);
  tg.addColorStop(0, 'rgba(255,220,150,0.95)'); tg.addColorStop(1, 'rgba(255,180,90,0)');
  ctx.fillStyle = tg; ctx.beginPath(); ctx.arc(0, 74, 26, 0, TAU); ctx.fill();
  ctx.restore();
}

// ---- particles --------------------------------------------------------------------
function burst(x, y, n, col) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, sp = 40 + Math.random() * 190;
    G.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, life: 0.9, col, r: 2 + Math.random() * 3.4 });
  }
}
function drawParticles(dt) {
  for (let i = G.particles.length - 1; i >= 0; i--) {
    const p = G.particles[i];
    p.life -= dt; if (p.life <= 0) { G.particles.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 130 * dt; p.vx *= 0.985;
    ctx.fillStyle = `rgba(${p.col},${clamp(p.life, 0, 1).toFixed(2)})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r * p.life + 0.6, 0, TAU); ctx.fill();
  }
}

// ---- HUD ----------------------------------------------------------------------------
function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(16,14,38,0.62)';
  ctx.strokeStyle = 'rgba(255,205,140,0.5)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill(); ctx.stroke();
}
function gauge(cx, cy, r, frac, label, value, col) {
  ctx.fillStyle = 'rgba(10,12,30,0.78)';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,170,0.75)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = i % 5 === 0 ? '#ffe3ae' : 'rgba(255,227,174,0.45)';
    ctx.lineWidth = i % 5 === 0 ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82);
    ctx.lineTo(cx + Math.cos(a) * r * 0.95, cy + Math.sin(a) * r * 0.95); ctx.stroke();
  }
  const na = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(na) * r * 0.78, cy + Math.sin(na) * r * 0.78); ctx.stroke();
  ctx.fillStyle = '#fff3da'; ctx.beginPath(); ctx.arc(cx, cy, 3.6, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffd98a'; ctx.font = '800 10px system-ui,sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + r * 0.52);
  ctx.fillStyle = '#ffffff'; ctx.font = '800 13px system-ui,sans-serif';
  ctx.fillText(value, cx, cy + r * 0.52 + 15);
}
function drawHUD() {
  const alt = Math.round(G.py * 3.28), spd = Math.round(G.speed * 1.94);
  const hdg = ((Math.round(G.heading) % 360) + 360) % 360;
  // score block
  panel(18, 16, 252, 96);
  ctx.textAlign = 'left'; ctx.fillStyle = '#ffd98a';
  ctx.font = '800 12px system-ui,sans-serif'; ctx.fillText('SAFFRON SKYLINE', 34, 40);
  ctx.fillStyle = '#ffffff'; ctx.font = '900 30px system-ui,sans-serif';
  ctx.fillText(G.score.toLocaleString('en-US'), 34, 72);
  ctx.font = '700 13px system-ui,sans-serif'; ctx.fillStyle = '#ffe3ae';
  ctx.fillText(`Rings ${G.ringsHit}/${RING_COUNT}`, 150, 72);
  ctx.fillStyle = G.combo > 1 ? '#8dffb0' : 'rgba(255,227,174,0.65)';
  ctx.fillText(G.combo > 1 ? `COMBO x${G.combo}` : 'Thread rings to build combo', 34, 96);
  // timer + course progress
  panel(W / 2 - 190, 16, 380, 62);
  ctx.textAlign = 'center';
  ctx.fillStyle = G.timeLeft < 15 ? '#ff8a7a' : '#ffffff';
  ctx.font = '900 26px system-ui,sans-serif';
  ctx.fillText(`${Math.max(0, G.timeLeft).toFixed(1)}s`, W / 2, 48);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath(); ctx.roundRect(W / 2 - 168, 58, 336, 8, 4); ctx.fill();
  ctx.fillStyle = '#ffb84d';
  ctx.beginPath(); ctx.roundRect(W / 2 - 168, 58, 336 * clamp(G.dist / COURSE, 0, 1), 8, 4); ctx.fill();
  for (const r of rings) {
    const x = W / 2 - 168 + 336 * (r.d / COURSE);
    ctx.fillStyle = r.hit === 1 ? '#8dffb0' : r.hit === -1 ? '#8a8aa0' : '#ffe3ae';
    ctx.beginPath(); ctx.arc(x, 62, 3.4, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = '#ffd98a'; ctx.font = '700 10px system-ui,sans-serif';
  ctx.fillText('HOME STRIP', W / 2 + 150, 48);
  // wind
  panel(W - 178, 16, 160, 62);
  ctx.fillStyle = '#ffd98a'; ctx.font = '800 11px system-ui,sans-serif';
  ctx.fillText('CROSSWIND', W - 98, 38);
  ctx.fillStyle = '#ffffff'; ctx.font = '900 20px system-ui,sans-serif';
  ctx.fillText(`${G.wind >= 0 ? '→' : '←'} ${Math.abs(G.wind).toFixed(0)} kt`, W - 98, 64);
  // gauges bottom-left: SPD / horizon / ALT
  const gy = H - 74;
  gauge(74, gy, 52, G.speed / 150, 'SPEED kt', String(spd), '#ffb84d');
  gauge(196, gy, 52, G.py / 150, 'ALT ft', String(alt), '#8fd0ff');
  // artificial horizon
  const hx = 318, hy = gy, hr = 52;
  ctx.save(); ctx.beginPath(); ctx.arc(hx, hy, hr, 0, TAU); ctx.clip();
  ctx.translate(hx, hy); ctx.rotate(-G.bank * 0.9); ctx.translate(0, G.pitch * 46);
  ctx.fillStyle = '#4d84c4'; ctx.fillRect(-hr, -hr * 2, hr * 2, hr * 2);
  ctx.fillStyle = '#8a5a34'; ctx.fillRect(-hr, 0, hr * 2, hr * 2);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-hr, 0); ctx.lineTo(hr, 0); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,220,170,0.85)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, TAU); ctx.stroke();
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(hx - 26, hy); ctx.lineTo(hx - 8, hy); ctx.lineTo(hx, hy + 7);
  ctx.lineTo(hx + 8, hy); ctx.lineTo(hx + 26, hy); ctx.stroke();
  ctx.fillStyle = '#ffd98a'; ctx.font = '800 10px system-ui,sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`HDG ${String(hdg).padStart(3, '0')}°`, hx, hy + hr + 16);
  // throttle + boost bottom-right
  panel(W - 218, H - 128, 200, 112);
  ctx.textAlign = 'left'; ctx.fillStyle = '#ffd98a'; ctx.font = '800 11px system-ui,sans-serif';
  ctx.fillText('THROTTLE  Shift / Ctrl', W - 200, H - 104);
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.beginPath(); ctx.roundRect(W - 200, H - 96, 164, 14, 7); ctx.fill();
  ctx.fillStyle = '#ffb84d';
  ctx.beginPath(); ctx.roundRect(W - 200, H - 96, 164 * G.throttle, 14, 7); ctx.fill();
  ctx.fillStyle = '#ffd98a'; ctx.fillText('BOOST  Space', W - 200, H - 62);
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.beginPath(); ctx.roundRect(W - 200, H - 54, 164, 14, 7); ctx.fill();
  ctx.fillStyle = '#8dffb0';
  ctx.beginPath(); ctx.roundRect(W - 200, H - 54, 164 * G.boost, 14, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,243,218,0.85)'; ctx.font = '700 11px system-ui,sans-serif';
  ctx.fillText('Arrows / WASD / mouse steer', W - 200, H - 26);
  // centre reticle + next-ring guide
  const nr = nextRing();
  ctx.strokeStyle = 'rgba(255,243,218,0.85)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(W / 2, H * 0.47, 15, 0, TAU); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(W / 2 - 26, H * 0.47); ctx.lineTo(W / 2 - 18, H * 0.47);
  ctx.moveTo(W / 2 + 18, H * 0.47); ctx.lineTo(W / 2 + 26, H * 0.47); ctx.stroke();
  if (nr) {
    const p = project(nr.x, nr.y, nr.d);
    if (p) {
      const dx = p.x - W / 2, dy = p.y - H * 0.47;
      const dist2 = Math.hypot(dx, dy);
      if (dist2 > 90) {
        const a = Math.atan2(dy, dx);
        const ax = W / 2 + Math.cos(a) * 64, ay = H * 0.47 + Math.sin(a) * 64;
        ctx.save(); ctx.translate(ax, ay); ctx.rotate(a);
        ctx.fillStyle = '#ffc450';
        ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -9); ctx.lineTo(-3, 0); ctx.lineTo(-8, 9); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }
  }
  if (G.speed < 52 && G.mode === 'play') {
    ctx.fillStyle = `rgba(255,90,80,${0.65 + 0.35 * Math.sin(G.t * 9)})`;
    ctx.font = '900 24px system-ui,sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('⚠ STALL — nose down, add throttle', W / 2, H * 0.30);
  }
  if (G.msgT > 0) {
    ctx.fillStyle = `rgba(255,240,205,${clamp(G.msgT, 0, 1).toFixed(2)})`;
    ctx.font = '900 34px system-ui,sans-serif'; ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(60,20,60,0.8)'; ctx.shadowBlur = 12;
    ctx.fillText(G.msg, W / 2, H * 0.24); ctx.shadowBlur = 0;
  }
}
function drawTitle() {
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(40,10,50,0.85)'; ctx.shadowBlur = 18;
  ctx.fillStyle = '#ffe9b8'; ctx.font = `900 ${Math.round(H * 0.105)}px Georgia,serif`;
  ctx.fillText('SAFFRON SKYLINE', W / 2, H * 0.20);
  ctx.fillStyle = '#ffd98a'; ctx.font = `italic 700 ${Math.round(H * 0.034)}px Georgia,serif`;
  ctx.fillText('— Lantern Ring Run —', W / 2, H * 0.265);
  ctx.shadowBlur = 0;
  panel(W / 2 - 330, H * 0.315, 660, 118);
  ctx.fillStyle = '#fff3da'; ctx.font = '600 17px system-ui,sans-serif';
  ctx.fillText('Thread 14 lantern rings over the sunset archipelago,', W / 2, H * 0.315 + 36);
  ctx.fillText('beat the fading light, and land on the home strip.', W / 2, H * 0.315 + 60);
  ctx.fillStyle = '#ffd98a'; ctx.font = '700 15px system-ui,sans-serif';
  ctx.fillText('Steer Arrows / WASD / mouse · Throttle Shift/Ctrl · Boost Space', W / 2, H * 0.315 + 92);
  const pulse = 0.72 + 0.28 * Math.sin(G.t * 3.2);
  ctx.fillStyle = `rgba(255,220,150,${pulse.toFixed(2)})`;
  ctx.font = '900 24px system-ui,sans-serif';
  ctx.fillText('PRESS ENTER OR CLICK TO FLY', W / 2, H * 0.925);
}
function drawEnd() {
  ctx.fillStyle = 'rgba(14,10,34,0.45)'; ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 300, H * 0.16, 600, 400);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9b8'; ctx.font = '900 44px Georgia,serif';
  ctx.fillText(G.landed ? 'HOME BEFORE DARK' : 'THE LIGHT FADED', W / 2, H * 0.16 + 66);
  ctx.fillStyle = '#ffc450'; ctx.font = '900 96px Georgia,serif';
  ctx.fillText(G.grade, W / 2, H * 0.16 + 176);
  ctx.fillStyle = '#fff3da'; ctx.font = '700 20px system-ui,sans-serif';
  ctx.fillText(`Score ${G.score.toLocaleString('en-US')}   ·   Rings ${G.ringsHit}/${RING_COUNT}   ·   Best combo x${G.bestCombo}`, W / 2, H * 0.16 + 228);
  ctx.font = '600 17px system-ui,sans-serif'; ctx.fillStyle = '#ffe3ae';
  ctx.fillText(G.landed ? `Landed with ${Math.max(0, G.timeLeft).toFixed(1)}s of light to spare.` : 'The strip lights guided you in through the dusk.', W / 2, H * 0.16 + 264);
  ctx.fillText(`Flight time ${G.time.toFixed(1)}s · Top speed ${Math.round(G.topSpeed * 1.94)} kt`, W / 2, H * 0.16 + 294);
  const pulse = 0.72 + 0.28 * Math.sin(G.t * 3.2);
  ctx.fillStyle = `rgba(255,220,150,${pulse.toFixed(2)})`;
  ctx.font = '900 22px system-ui,sans-serif';
  ctx.fillText('PRESS ENTER TO FLY AGAIN', W / 2, H * 0.16 + 356);
}

// ---- simulation ---------------------------------------------------------------------
G.topSpeed = 74;
function update(dt) {
  G.t += dt;
  if (G.msgT > 0) G.msgT -= dt;
  if (G.flash > 0) G.flash -= dt * 2.2;
  if (G.mode === 'title') { // scenic autopilot for the title backdrop
    G.dist += 62 * dt; if (G.dist > COURSE - 900) G.dist = 200;
    G.px = Math.sin(G.t * 0.24) * 26; G.py = 66 + Math.sin(G.t * 0.4) * 9;
    G.bank = Math.cos(G.t * 0.24) * 0.32; G.pitch = Math.cos(G.t * 0.4) * 0.08;
    G.speed = 78; G.heading = 352 + Math.sin(G.t * 0.24) * 14;
    return;
  }
  if (G.mode !== 'play' || G.paused) return;
  G.time += dt; G.timeLeft -= dt;
  G.wind = Math.sin(G.dist * 0.0011) * 14 + Math.sin(G.t * 0.6) * 4;
  // steering: keys, else mouse offset from centre
  let ax = 0, ay = 0;
  if (keys.ArrowLeft || keys.KeyA) ax -= 1;
  if (keys.ArrowRight || keys.KeyD) ax += 1;
  if (keys.ArrowUp || keys.KeyW) ay += 1;
  if (keys.ArrowDown || keys.KeyS) ay -= 1;
  if (!ax && !ay && mouseActive) { ax = clamp((mouseX - 0.5) * 2.4, -1, 1); ay = clamp((0.5 - mouseY) * 2.2, -1, 1); }
  if (keys.ShiftLeft || keys.ShiftRight) G.throttle = clamp(G.throttle + dt * 0.55, 0, 1);
  if (keys.ControlLeft || keys.ControlRight) G.throttle = clamp(G.throttle - dt * 0.55, 0, 1);
  const boosting = (keys.Space) && G.boost > 0.02;
  if (boosting) G.boost = clamp(G.boost - dt * 0.34, 0, 1); else G.boost = clamp(G.boost + dt * 0.10, 0, 1);
  // flight model: throttle vs drag vs climb bleed; stall drops the nose
  const target = 38 + G.throttle * 92 + (boosting ? 34 : 0) - Math.max(0, G.vy) * 0.55;
  G.speed += (target - G.speed) * Math.min(1, dt * 0.75);
  G.topSpeed = Math.max(G.topSpeed, G.speed);
  const authority = clamp(G.speed / 78, 0.32, 1.25);
  G.vx += (ax * 46 * authority - G.vx) * Math.min(1, dt * 3.2);
  G.vy += (ay * 30 * authority - G.vy) * Math.min(1, dt * 3.0);
  if (G.speed < 52) G.vy -= (52 - G.speed) * dt * 1.5;
  G.px = clamp(G.px + (G.vx + G.wind * 0.16) * dt, -105, 105);
  G.py = clamp(G.py + G.vy * dt, 9, 148);
  if (G.py <= 9.5 && G.vy < -16) { G.shake = 0.55; G.msg = 'ROUGH! Watch the water'; G.msgT = 1.4; G.vy = 6; }
  G.bank += (clamp(ax, -1, 1) * 0.78 - G.bank) * Math.min(1, dt * 4.2);
  G.pitch += (clamp(ay, -1, 1) * 0.34 - G.pitch) * Math.min(1, dt * 3.6);
  G.heading = 352 + G.bank * 26 + Math.sin(G.dist * 0.0006) * 5;
  const prev = G.dist;
  G.dist += G.speed * dt;
  // ring threading
  for (const r of rings) {
    if (r.passed || prev >= r.d || G.dist < r.d) continue;
    r.passed = true;
    const off = Math.hypot(G.px - r.x, G.py - r.y);
    if (off <= r.r) {
      r.hit = 1; G.ringsHit++; G.combo++; G.bestCombo = Math.max(G.bestCombo, G.combo);
      const centre = 1 - off / r.r;
      const pts = Math.round((300 + centre * 500) * (1 + (G.combo - 1) * 0.5));
      G.score += pts; G.timeLeft += 2.5; G.flash = 0.55;
      G.msg = centre > 0.72 ? `DEAD CENTRE +${pts}` : `RING +${pts}`; G.msgT = 1.5;
      const p = project(r.x, r.y, r.d + 30);
      if (p) burst(p.x, p.y, 46, '255,205,110');
      chime(G.combo); say(`Ring ${G.ringsHit} of ${RING_COUNT}. Score ${G.score}.`);
    } else {
      r.hit = -1; G.combo = 0; G.msg = 'MISSED THE LANTERN'; G.msgT = 1.3;
    }
  }
  // finish: cross the home strip, or dusk ends the run
  if (G.dist >= COURSE + 120 || G.timeLeft <= 0) {
    G.landed = G.dist >= COURSE + 120 && G.timeLeft > 0;
    if (G.landed) G.score += Math.round(G.timeLeft * 40) + G.ringsHit * 120;
    const ratio = G.ringsHit / RING_COUNT;
    G.grade = G.landed && ratio >= 0.92 ? 'S' : ratio >= 0.78 ? 'A' : ratio >= 0.55 ? 'B' : ratio >= 0.32 ? 'C' : 'D';
    G.mode = 'end'; G.finished = true;
    say(`Run finished. Grade ${G.grade}, score ${G.score}.`);
  }
  if (AC && engineGain) {
    engineOsc.frequency.value = 52 + G.throttle * 66 + (boosting ? 22 : 0);
    engineGain.gain.value = 0.028 + G.throttle * 0.03;
  }
}

// ---- render ---------------------------------------------------------------------------
function render(dt) {
  ctx.save();
  if (G.shake > 0) { G.shake -= dt; ctx.translate((Math.random() - 0.5) * 14 * G.shake, (Math.random() - 0.5) * 10 * G.shake); }
  drawSky(); drawSea();
  // painter order: far to near across all world props
  const drawables = [];
  for (const m of mountains) drawables.push([m.d, () => drawMountain(m)]);
  for (const i of islands) drawables.push([i.d, () => drawIsland(i)]);
  for (const b of boats) drawables.push([b.d, () => drawBoat(b)]);
  for (const m of mills) drawables.push([m.d, () => drawMill(m)]);
  drawables.push([lighthouse.d, drawLighthouse]);
  drawables.push([120, () => drawRunway(-160, 'SAFFRON FIELD')]);
  drawables.push([COURSE, () => drawRunway(COURSE, 'HOME STRIP')]);
  const nr = nextRing();
  for (const r of rings) if (!r.passed || r.d > G.dist) drawables.push([r.d, () => drawRing(r, r === nr)]);
  for (const b of balloons) drawables.push([b.d, () => drawBalloon(b)]);
  for (const c of clouds) drawables.push([c.d, () => drawCloud(c)]);
  drawables.filter(([d]) => d > G.dist - 260 && d < G.dist + 3600)
    .sort((a, b) => b[0] - a[0]).forEach(([, fn]) => fn());
  // birds crossing the sunset
  ctx.strokeStyle = 'rgba(46,30,60,0.85)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const bx = ((i * 197 + G.t * (26 + i * 3)) % (W + 240)) - 120;
    const by = H * 0.30 + Math.sin(i * 2.4 + G.t * 0.8) * 26 + (i % 3) * 17;
    const flap = Math.sin(G.t * 7 + i * 1.9) * 6;
    ctx.beginPath(); ctx.moveTo(bx - 11, by + flap); ctx.quadraticCurveTo(bx - 4, by - 4, bx, by);
    ctx.quadraticCurveTo(bx + 4, by - 4, bx + 11, by + flap); ctx.stroke();
  }
  drawPlaneShadow(); drawPlane(); drawParticles(dt);
  if (G.flash > 0) { ctx.fillStyle = `rgba(255,214,140,${(G.flash * 0.20).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
  // vignette
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(10,6,26,0)'); vg.addColorStop(1, 'rgba(10,6,26,0.42)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  ctx.restore();
  if (G.mode === 'play') drawHUD();
  else if (G.mode === 'title') { drawHUDLite(); drawTitle(); }
  else { drawHUD(); drawEnd(); }
  if (G.paused && G.mode === 'play') {
    ctx.fillStyle = 'rgba(14,10,34,0.55)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffe9b8'; ctx.font = '900 40px Georgia,serif'; ctx.textAlign = 'center';
    ctx.fillText('PAUSED — P to resume', W / 2, H / 2);
  }
}
function drawHUDLite() { /* title keeps the scene clean; instruments appear in play */ }

// ---- screenshot staging (deterministic, real renders of this code) ---------------------
function stageShot() {
  if (!SHOT) return;
  G.t = 12.4;
  if (SHOT === 'start') {
    G.mode = 'title'; G.dist = 1450; G.px = -8; G.py = 70; G.bank = 0.18; G.pitch = 0.04;
    G.speed = 82; G.heading = 358; G.score = 0;
  } else if (SHOT === 'play') {
    G.mode = 'play'; const r = rings[4];
    G.dist = r.d - 430; G.px = r.x - 14; G.py = r.y + 6; G.bank = 0.30; G.pitch = 0.10;
    G.speed = 96; G.throttle = 0.72; G.heading = 6; G.score = 4850; G.combo = 4; G.bestCombo = 4;
    G.ringsHit = 4; G.timeLeft = 71.4; G.wind = 9; G.boost = 0.78;
    rings.forEach((rr, i) => { if (i < 4) { rr.passed = true; rr.hit = 1; } });
    G.msg = 'DEAD CENTRE +920'; G.msgT = 1.2;
  } else if (SHOT === 'ring') {
    G.mode = 'play'; const r = rings[7];
    G.dist = r.d - 150; G.px = r.x - 3; G.py = r.y + 2; G.bank = -0.22; G.pitch = 0.06;
    G.speed = 108; G.throttle = 0.84; G.heading = 344; G.score = 11240; G.combo = 7; G.bestCombo = 7;
    G.ringsHit = 7; G.timeLeft = 48.2; G.wind = -12; G.boost = 0.55; G.flash = 0.4;
    rings.forEach((rr, i) => { if (i < 7) { rr.passed = true; rr.hit = 1; } });
    G.msg = 'COMBO x7 — KEEP THREADING'; G.msgT = 1.2;
  } else if (SHOT === 'end') {
    G.mode = 'end'; G.dist = COURSE - 260; G.px = 0; G.py = 34; G.bank = 0.05; G.pitch = -0.06;
    G.speed = 68; G.throttle = 0.4; G.heading = 352; G.score = 18960; G.combo = 9; G.bestCombo = 11;
    G.ringsHit = 13; G.timeLeft = 18.6; G.time = 86.4; G.topSpeed = 141; G.landed = true; G.grade = 'S';
    rings.forEach(rr => { rr.passed = true; rr.hit = 1; }); rings[9].hit = -1;
  }
  render(0.016);
}
stageShot();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!SHOT) { update(dt); render(dt); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
