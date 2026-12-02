// ============================================================
//  게임 엔진 — 디자인/수치는 전부 config/ 폴더에서 읽음
//  (여기는 웬만하면 안 건드려도 됨)
// ============================================================
{
const CFGG = window.CFG, AU = CFGG.audio || {}, IN = CFGG.intro || { enabled: false }, T = CFGG.theme, C = T.character, P = CFGG.play, FX = CFGG.effects, TX = CFGG.text, WEAP = CFGG.weapons, MAPS = CFGG.maps;
const cv = document.getElementById('c'), ctx = cv.getContext('2d'), $ = id => document.getElementById(id);
const INK = T.ink, G = .55, WH = 800, HIP = C.hip, TAU = Math.PI * 2;
const HEAD_OUT = C.headR + C.outline, LIMB_OUT = C.limbWidth + C.outline * 2;
const wrap = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a }, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const R1 = C.upperArm, R2 = C.foreArm, L1 = C.thigh, L2 = C.shin, LEG = L1 + L2;

/* ---------- 설정을 화면(HTML/CSS)에 반영 ---------- */
(function applyConfig() {
  const r = document.documentElement.style;
  r.setProperty('--ink', T.ink); r.setProperty('--accent', T.accent); r.setProperty('--ui', T.uiText);
  r.setProperty('--btn', T.button); r.setProperty('--btn2', T.buttonAlt);
  r.setProperty('--font-title', T.fontTitle); r.setProperty('--font-body', T.fontBody);
  r.setProperty('--bg', MAPS[0].look.sky[1]);
  if (T.fontsUrl) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = T.fontsUrl; document.head.appendChild(l) }
  document.title = TX.pageTitle;
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = TX[el.dataset.t] || '';
})();

let VW = 0, VH = 0, DPR = 1, S = 1, OY = 0, bgCache = null;
function resize() { DPR = Math.min(2, window.devicePixelRatio || 1); VW = innerWidth; VH = innerHeight; cv.width = Math.round(VW * DPR); cv.height = Math.round(VH * DPR); S = Math.min(VH / WH, VW / 1450); OY = (VH - WH * S) / 2; bgCache = null }
addEventListener('resize', resize); resize();

let MAP = MAPS[0], plats = MAP.platforms, LK = MAP.look, mapIdx = -1;
function nextMap() {
  mapIdx = P.mapOrder === 'cycle' ? (mapIdx + 1) % MAPS.length : (Math.random() * MAPS.length | 0);
  MAP = MAPS[mapIdx]; plats = MAP.platforms; LK = MAP.look; bgCache = null;
  document.documentElement.style.setProperty('--bg', LK.sky[1]);
}
const WK = Object.keys(WEAP), pick = () => WK[Math.random() * WK.length | 0];

let state = 'tap', prevState = 'fight', P1, P2, projs = [], parts = [], texts = [], score = [0, 0], round = 0, countT = 0, koT = 0, slowT = 0, hitstop = 0, shake = 0, clashCd = 0, time = 0, banner = null;
const cam = { x: 0, y: 400, z: 1, kx: 0, ky: 0, zp: 0 }; let rings = [], streaks = [], ghosts = [], flashA = 0;

/* ---------- 졸라맨 ---------- */
function pt(x, y, o = {}) { return { x, y, px: x, py: y, m: o.m || 1, cr: o.cr || 0, g: false } }
let BL = 0;
function setP(p, x, y, snap) { if (snap) { p.px = x; p.py = y } else { if (BL) { x = p.x + (x - p.x) * BL; y = p.y + (y - p.y) * BL } p.px = p.x; p.py = p.y } p.x = x; p.y = y }
function ik(ax, ay, bx, by, l1, l2, bend) {
  const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || .001, dd = Math.min(d, l1 + l2 - .01), ux = dx / d, uy = dy / d;
  const a = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  return { jx: ax + ux * a - uy * h * bend, jy: ay + uy * a + ux * h * bend, ex: ax + ux * dd, ey: ay + uy * dd };
}
function restAim(face) { return face > 0 ? P.aim.restAngle : Math.PI - P.aim.restAngle }
function mkF(x, color, wk, face) {
  const gy = plats[0].y;
  const f = {
    x, y: gy - HIP, vx: 0, vy: 0, upHold: 0, canJump: true, parryT: 0, gnd: true, groundY: gy, face, ang: 0, angV: 0, aim: restAim(face), aimV: 0, ph: 0, squash: 0,
    feet: [{ x: x + C.stance[0] * face, y: gy, vx: 0, vy: 0 }, { x: x + C.stance[1] * face, y: gy, vx: 0, vy: 0 }],
    B: {}, color, hp: 100, alive: true, rag: false, stun: 0, inv: 0, flash: 0, noDmg: 0, gauge: 1, skillT: 0, skill: null, dashT: 0, jcd: 0, trail: [],
    joy: { x: 0, y: 0 }, aiS: { t: 0, ph: Math.random() * 6 }
  };
  for (const k of ['head', 'neck', 'pel', 'lel', 'lha', 'rel', 'rha', 'lkn', 'lft', 'rkn', 'rft']) f.B[k] = pt(x, f.y, k === 'head' ? { cr: C.headR } : {});
  f.wk = wk; f.W = WEAP[wk];
  if (f.W.type === 'flail') { const c = f.W.chain.map(() => pt(x, f.y)), ball = pt(x, f.y, { m: f.W.ballMass, cr: f.W.ballR }); f.wp = { chain: c, ball, end: ball } }
  else { const tip = pt(x, f.y, { m: .7 }); f.wp = { tip, L: f.W.length, back: f.W.back, end: tip } }
  pose(f, true);
  if (f.W.type === 'flail') { const h = f.B.rha; f.wp.chain.forEach((p, i) => setP(p, h.x + face * 6 * (i + 1), h.y + 12 * (i + 1), true)); setP(f.wp.ball, h.x + face * 22, h.y + 52, true) }
  return f;
}
function updFeet(f) {
  const fc = f.face;
  if (f.gnd && Math.abs(f.ang) < .7) {
    const gy = f.groundY, sp = Math.abs(f.vx); let Tg;
    if (sp > .7) {
      f.ph += sp * .075; const st = Math.min(1, sp / 6) * 30, sg = Math.sign(f.vx);
      Tg = [0, 1].map(i => { const p = f.ph + i * Math.PI; return { x: f.x + Math.sin(p) * st * sg, y: gy - Math.max(0, Math.cos(p)) * Math.min(1, sp / 4) * 18 } });
    } else Tg = [{ x: f.x + C.stance[0] * fc, y: gy }, { x: f.x + C.stance[1] * fc, y: gy }];
    f.feet.forEach((p, i) => { p.x += (Tg[i].x - p.x) * .5; p.y += (Tg[i].y - p.y) * .5; p.vx = p.vy = 0 });
    return;
  }
  const c = Math.cos(f.ang), s = Math.sin(f.ang), tuck = f.stun > 0 ? 0 : (f.vy < 0 ? 18 : 2);
  const loc = f.stun > 0 ? [[-20, 50], [22, 46]] : [[-12 * fc, 50 - tuck], [17 * fc, 44 - tuck * 1.3]];
  const tx = clamp(-f.vx * 2.2, -34, 34), ty = clamp(-f.vy * 1.1, -20, 14);
  f.feet.forEach((p, i) => {
    const [dx, dy] = loc[i], w = i ? .8 : 1.15, Tx = f.x + dx * c - dy * s + tx * w, Ty = f.y + dx * s + dy * c + ty * w;
    p.vx = p.vx * .86 + (Tx - p.x) * .06; p.vy = p.vy * .86 + (Ty - p.y) * .06 + .25; p.x += p.vx; p.y += p.vy;
    const ex = p.x - f.x, ey = p.y - f.y, d = Math.hypot(ex, ey);
    if (d > LEG - 1) { p.x = f.x + ex / d * (LEG - 1); p.y = f.y + ey / d * (LEG - 1); const vr = (p.vx * ex + p.vy * ey) / d; if (vr > 0) { p.vx -= vr * ex / d; p.vy -= vr * ey / d } }
  });
}
function pose(f, snap) {
  BL = f.blendT > 0 && !snap ? .3 : 0;
  const B = f.B, fc = f.face, c = Math.cos(f.ang), s = Math.sin(f.ang), R = (dx, dy) => [f.x + dx * c - dy * s, f.y + dx * s + dy * c];
  const [nx, ny] = R(0, -C.neck), [hx, hy] = R(fc * 2, -C.head);
  setP(B.pel, f.x, f.y, snap); setP(B.neck, nx, ny, snap); setP(B.head, hx, hy, snap);
  const [cx, cy] = R(0, -C.chest), hr = Math.cos(f.aim), hs = Math.sin(f.aim), gx = cx + hr * C.grip, gy = cy + hs * C.grip, bd = hr >= 0 ? 1 : -1;
  const ea = ik(nx, ny, gx, gy, R1, R2, bd); setP(B.rel, ea.jx, ea.jy, snap); setP(B.rha, ea.ex, ea.ey, snap);
  const oa = ik(nx, ny, gx - hr * C.gripGap, gy - hs * C.gripGap, R1, R2, bd); setP(B.lel, oa.jx, oa.jy, snap); setP(B.lha, oa.ex, oa.ey, snap);
  if (snap) {
    const legs = [[B.lkn, B.lft], [B.rkn, B.rft]];
    f.feet.forEach((p, i) => { const r = ik(f.x, f.y, p.x, p.y, L1, L2, -fc); setP(legs[i][0], r.jx, r.jy, true); setP(legs[i][1], r.ex, r.ey, true) });
  } else floppy(f);
  if (f.wp.tip) placeTip(f, snap);
  BL = 0;
}
// 살아있는 관절: 몸통·머리·팔 / 다리는 항상 흐물흐물한 물리
function floppy(f) {
  const B = f.B, fc = f.face, pl = B.pel, L = [B.lkn, B.lft, B.rkn, B.rft];
  for (const p of L) { const vx = (p.x - p.px) * .95, vy = (p.y - p.py) * .95; p.px = p.x; p.py = p.y; p.x += vx; p.y += vy + .5; p.g = false }
  const kf = f.gnd ? P.legMuscle.ground : P.legMuscle.air;
  [B.lft, B.rft].forEach((p, i) => { p.x += (f.feet[i].x - p.x) * kf; p.y += (f.feet[i].y - p.y) * kf });
  B.lkn.x += fc * .35; B.rkn.x += fc * .35;
  const SS = [[pl, B.lkn, L1], [B.lkn, B.lft, L2], [pl, B.rkn, L1], [B.rkn, B.rft, L2]];
  for (let it = 0; it < 5; it++) {
    for (const [a, b, l] of SS) {
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || .001, df = (d - l) / d;
      if (a === pl) { b.x -= dx * df; b.y -= dy * df } else { a.x += dx * df * .5; a.y += dy * df * .5; b.x -= dx * df * .5; b.y -= dy * df * .5 }
    }
    for (const p of L) collide(p);
  }
}
function placeTip(f, snap) { const h = f.B.rha; setP(f.wp.tip, h.x + Math.cos(f.aim) * f.wp.L, h.y + Math.sin(f.aim) * f.wp.L, snap) }

function move(f, dt) {
  const j = f.joy, jm = Math.hypot(j.x, j.y), W = f.W;
  f.jcd -= dt; f.stun -= dt; f.parryT -= dt; f.inv -= dt; f.flash -= dt; f.skillT -= dt; f.noDmg -= dt;
  if (f.alive && f.gauge < 1) f.gauge = Math.min(1, f.gauge + dt / W.cooldown);
  const ctrl = f.alive && f.stun <= 0;
  if (f.dashT > 0) { f.dashT -= dt; if (f.dashT <= 0) { f.vx *= .45; f.vy *= .45 } }
  else {
    if (ctrl) {
      const acc = f.gnd ? P.walkAccel : P.airAccel, tv = j.x * P.walkSpeed;
      if (Math.abs(j.x) > .12) { if (Math.abs(f.vx) < Math.abs(tv) || Math.sign(f.vx) !== Math.sign(tv)) f.vx += clamp(tv - f.vx, -acc, acc); else f.vx *= f.gnd ? .96 : .99 }
      else f.vx *= f.gnd ? .72 : .985;
      // 무기 힘으로 이동
      let dx, dy, sp;
      if (f.wp.tip) { dx = Math.cos(f.aim); dy = Math.sin(f.aim); sp = Math.abs(f.aimV) * 66 }
      else { const b = f.wp.ball, h = f.B.rha, ex = b.x - h.x, ey = b.y - h.y, l = Math.hypot(ex, ey) || 1; dx = ex / l; dy = ey / l; sp = Math.hypot(b.x - b.px - (h.x - h.px), b.y - b.py - (h.y - h.py)) * .8 }
      const jm2 = Math.min(1, jm), push = (Math.max(0, sp - 3) * P.weaponPush.bySwing + jm2 * P.weaponPush.byHold) * (f.gnd ? .85 : 1);
      if (jm2 > .15) { f.vx += dx * push; f.vy += dy * push * (dy < 0 ? 1.3 : .55); if (f.gnd && dy * push * 1.3 < -.6) { f.gnd = false; f.vy = Math.min(f.vy, -2) } }
      f.vx = clamp(f.vx, -9.5, 9.5); if (f.vy < -12.5) f.vy = -12.5;
      // 점프
      if ((f.gnd || f.canJump) && j.y < -.5 && f.jcd <= 0) {
        f.upHold += dt;
        if (f.upHold >= P.jump.holdTime) {
          f.upHold = 0; f.jcd = P.jump.cooldown; f.canJump = false;
          if (f.gnd) { burst(f.x, f.groundY, LK.dust, 10, 4); ring(f.x, f.groundY, 8, 5, .3, '#ffffff', 5, .3) }
          else { burst(f.x, f.y + 45, '#fff', 10, 3); ring(f.x, f.y + 45, 6, 4, .3, '#ffffff', 4, 1) }
          f.vy = f.gnd ? -P.jump.power : -P.jump.airPower; f.gnd = false; sfx('jump'); for (const p of f.feet) { p.vx = 0; p.vy = 4 }
        }
      } else f.upHold = 0;
      if (!f.gnd && j.y > .5) f.vy += .5;
    } else if (f.gnd) f.vx *= .86; else f.vx *= .975;
    if (!f.gnd) {
      const gr = P.gravity, glide = ctrl && j.y < -P.glideThreshold; f.glide = glide && f.vy > 0;
      f.vy += f.vy < 0 ? (ctrl && j.y < -.3 ? gr.upHolding : gr.up) : (glide ? gr.glide : gr.down);
      const maxF = glide ? gr.maxGlide : gr.maxFall; if (f.vy > maxF) f.vy += (maxF - f.vy) * .2;
    } else f.glide = false;
  }
  f.vx = clamp(f.vx, -26, 26); f.vy = clamp(f.vy, -26, 26);
  const hh = Math.max(16, HIP * Math.cos(f.ang)), prevY = f.y, prevB = f.y + (f.lastHH || hh); f.lastHH = hh;
  f.x += f.vx; f.y += f.vy; if (f.y < -60) { f.y = -60; if (f.vy < 0) f.vy = 0 }
  const hold = f.upHold > 0 ? 20 * Math.min(1, f.upHold / P.jump.holdTime) : 0; f.squash += ((hold || (ctrl && f.gnd && j.y > .5 ? 14 : 0)) - f.squash) * (hold ? .35 : .2);
  if (f.gnd) {
    const pl = plats.find(p => f.x >= p.x1 - 8 && f.x <= p.x2 + 8 && p.y === f.groundY);
    if (!pl || f.vy < 0) f.gnd = false; else { f.y = pl.y - hh + f.squash; f.vy = 0 }
  } else if (f.vy >= 0) {
    for (const p of plats) if (!(f.glowFall && p !== plats[0])) if (f.x >= p.x1 - 8 && f.x <= p.x2 + 8 && (prevB <= p.y + 2 || prevY < p.y - 10) && f.y + hh >= p.y && prevY < p.y) {
      f.gnd = true; f.canJump = true; f.groundY = p.y; f.squash = Math.min(18, f.vy * .9); f.y = p.y - hh + f.squash;
      if (f.vy > 6) {
        const k = Math.min(1, f.vy / 16); ring(f.x, p.y, 10, 4 + 6 * k, .32, '#ffffff', 3 + 5 * k, .28);
        for (let i = 0; i < 8; i++) { const sg = i % 2 ? 1 : -1; parts.push({ x: f.x + sg * 10, y: p.y - 3, vx: sg * (2 + Math.random() * 4 * k + 1), vy: -Math.random() * 2, l: .3 + Math.random() * .25, c: LK.dust, s: 2.5 + Math.random() * 3 }) }
        if (f.vy > 11) addShake(4);
      }
      f.vy = 0; break;
    }
  }
  const tgt = clamp(f.vx * .022, -.28, .28) * (f.gnd ? 1 : .5);
  if (f.stun > 0) f.angV *= f.gnd ? .8 : .99;
  else if (f.gnd) { f.angV += wrap(tgt - f.ang) * .1; f.angV *= .76 }
  else { f.angV += wrap(tgt - f.ang) * .012; f.angV *= .97 }
  f.ang = wrap(f.ang + f.angV);
  const act = ctrl && jm > .18, at = act ? Math.atan2(j.y, j.x) : restAim(f.face);
  if (!(f.skill === 'spin' && f.skillT > 0)) { const pr = f.parryT > 0, st = pr ? .008 : ctrl ? W.stiffness || .05 : .015; f.aimV += wrap(at - f.aim) * st - f.aimV * (pr ? .06 : ctrl ? P.aim.damping : .08); if (!ctrl) f.aimV += .003 * f.face }
  f.aimV = clamp(f.aimV, -P.aim.maxSpeed, P.aim.maxSpeed); f.aim = wrap(f.aim + f.aimV);
  if (act) f.face = Math.cos(f.aim) >= 0 ? 1 : -1; else if (ctrl && Math.abs(f.vx) > 1.5) f.face = Math.sign(f.vx);
}
function flailSim(f) {
  const h = f.B.rha, c = f.wp.chain, b = f.wp.ball, pts = [...c, b], j = f.joy, W = f.W;
  for (const p of pts) { let vx = (p.x - p.px) * .99, vy = (p.y - p.py) * .99; const sp = Math.hypot(vx, vy); if (sp > 40) { vx *= 40 / sp; vy *= 40 / sp } p.px = p.x; p.py = p.y; p.x += vx; p.y += vy + G; p.g = false }
  if (f.alive && f.stun <= 0 && Math.hypot(j.x, j.y) > .18) { b.x += j.x * 1.5; b.y += j.y * 1.5 }
  const L = [[h, c[0], W.chain[0]]]; for (let i = 1; i < c.length; i++)L.push([c[i - 1], c[i], W.chain[i]]); L.push([c[c.length - 1], b, W.chainEnd]);
  for (let it = 0; it < 6; it++) {
    for (const [a, q, l] of L) {
      const dx = q.x - a.x, dy = q.y - a.y, d = Math.hypot(dx, dy) || .001, df = (d - l) / d;
      if (a === h) { q.x -= dx * df; q.y -= dy * df } else { const wa = 1 / a.m, wb = 1 / q.m, t = wa + wb; a.x += dx * df * wa / t; a.y += dy * df * wa / t; q.x -= dx * df * wb / t; q.y -= dy * df * wb / t }
    }
    for (const p of pts) collide(p, h.y);
  }
}

/* ---------- 쓰러졌을 때 물리 인형 ---------- */
function toRag(f) {
  if (f.rag) return; f.rag = true; const B = f.B; f.pts = Object.values(B); f.sticks = [];
  const st = (a, b, k = 1) => f.sticks.push({ a, b, l: Math.hypot(a.x - b.x, a.y - b.y) || 1, k });
  st(B.head, B.neck); st(B.neck, B.pel); st(B.head, B.pel, .6); st(B.neck, B.lel); st(B.lel, B.lha); st(B.neck, B.rel); st(B.rel, B.rha); st(B.pel, B.lkn); st(B.lkn, B.lft); st(B.pel, B.rkn); st(B.rkn, B.rft);
  f.wpSet = new Set(f.wp.tip ? [f.wp.tip] : [...f.wp.chain, f.wp.ball]);
  if (f.wp.tip) { f.pts.push(f.wp.tip); st(B.rha, f.wp.tip); st(B.rel, f.wp.tip, .5) }
  else { const c = f.wp.chain; f.pts.push(...c, f.wp.ball); st(B.rha, c[0]); for (let i = 1; i < c.length; i++)st(c[i - 1], c[i]); st(c[c.length - 1], f.wp.ball) }
}
function physics(f) {
  for (const p of f.pts) { let vx = (p.x - p.px) * .985, vy = (p.y - p.py) * .985; const sp = Math.hypot(vx, vy); if (sp > 38) { vx *= 38 / sp; vy *= 38 / sp } p.px = p.x; p.py = p.y; p.x += vx; p.y += vy + G; p.g = false }
  for (let it = 0; it < 8; it++) {
    for (const s of f.sticks) { const a = s.a, b = s.b, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || .001, df = (d - s.l) / d * s.k, wa = 1 / a.m, wb = 1 / b.m, t = wa + wb; a.x += dx * df * wa / t; a.y += dy * df * wa / t; b.x -= dx * df * wb / t; b.y -= dy * df * wb / t }
    const W = f.wpSet, hy = f.B.rha.y; for (const p of f.pts) collide(p, W.has(p) ? hy : undefined);
  }
}
function collide(p, hy) {
  for (const pl of plats) {
    if (p.x < pl.x1 || p.x > pl.x2 || (hy !== undefined && hy > pl.y + 15)) continue; const top = pl.y - p.cr;
    if (p.y > top && p.py <= top + 3 && p.y < top + 45) { p.y = top; p.py = top; if (!p.g) { const vx = p.x - p.px; p.px = p.x - vx * .78 } p.g = true }
  }
}

/* ---------- 스킬 ---------- */
function useSkill(f, dir) {
  if (!f.alive || f.rag || f.gauge < 1 || f.stun > 0 || (state !== 'fight' && state !== 'menu')) return false;
  let d = Math.hypot(dir.x, dir.y); if (d < .2) { dir = { x: f.face, y: 0 }; d = 1 }
  const dx = dir.x / d, dy = dir.y / d, W = f.W; f.gauge = 0; f.skill = W.skillType; f.aim = Math.atan2(dy, dx); f.aimV = 0; f.face = dx >= 0 ? 1 : -1;
  if (W.skillType === 'dash') { f.skillT = .36; f.dashT = W.dash.time; f.vx = dx * W.dash.speed; f.vy = dy * W.dash.speed; if (dy < 0) f.gnd = false; sfx('dash') }
  else if (W.skillType === 'throw') { f.skillT = .25; f.aimV = -f.face * .12; const h = f.B.rha; projs.push({ x: h.x + dx * 30, y: h.y + dy * 30, vx: dx * W.throw.speed + f.vx * .5, vy: dy * W.throw.speed - 3, o: f, W, life: 2.2 }); sfx('dash') }
  else { f.skillT = W.spin.time; f.spinA = Math.atan2(dy, dx); f.spinD = dx >= 0 ? 1 : -1; f.vx += dx * 7; f.vy += dy * 7; sfx('dash') }
  burst(f.B.neck.x, f.B.neck.y, f.color, 12, 5); return true;
}
function postSkill(f) {
  if (f.skill === 'spin' && f.skillT > 0 && f.alive && f.wp.ball) {
    f.spinA += f.W.spin.speed * f.spinD; const h = f.B.rha, b = f.wp.ball, ox = b.x, oy = b.y;
    b.x = h.x + Math.cos(f.spinA) * f.W.spin.radius; b.y = h.y + Math.sin(f.spinA) * f.W.spin.radius; b.px = ox; b.py = oy; f.aim = f.spinA;
  }
  const e = f.wp.end, h = f.B.rha; f.trail.push({ x: e.x, y: e.y, ix: h.x + (e.x - h.x) * .45, iy: h.y + (e.y - h.y) * .45, s: Math.hypot(e.x - e.px, e.y - e.py) }); if (f.trail.length > 12) f.trail.shift();
  f.gt = (f.gt || 0) + 1; const sp = Math.hypot(f.B.pel.x - f.B.pel.px, f.B.pel.y - f.B.pel.py);
  if (FX.ghosts && f.gt % 3 === 0 && (sp > 7 || f.dashT > 0)) { const B = f.B; ghosts.push({ c: f.color, life: .22, L: bodyLines(B).map(([a, b]) => [a.x, a.y, b.x, b.y]), hx: B.head.x, hy: B.head.y }) }
  if (FX.speedLines && !f.gnd && sp > 9 && Math.random() < .35) { const a = Math.atan2(f.B.pel.y - f.B.pel.py, f.B.pel.x - f.B.pel.px); streaks.push({ x: f.B.pel.x - Math.cos(a) * 40 + (Math.random() - .5) * 50, y: f.B.pel.y - Math.sin(a) * 40 + (Math.random() - .5) * 50, a, len: 30 + sp * 3, life: .2, c: 'rgba(255,255,255,.8)' }) }
}
function bodyLines(B) { return [[B.neck, B.pel], [B.neck, B.lel], [B.lel, B.lha], [B.pel, B.lkn], [B.lkn, B.lft], [B.pel, B.rkn], [B.rkn, B.rft], [B.neck, B.rel], [B.rel, B.rha]] }

/* ---------- 컴퓨터 상대 ---------- */
function platUnder(x, y) { return plats.find(p => x >= p.x1 && x <= p.x2 && y > p.y - 130 && y < p.y) }
function ai(f, o, dt) {
  const s = f.aiS, B = f.B; s.t -= dt; s.jh = (s.jh || 0) - dt;
  if (!f.alive) { f.joy.x = f.joy.y = 0; return }
  const dx = o.B.pel.x - B.pel.x, dy = o.B.pel.y - B.pel.y, dist = Math.hypot(dx, dy), R = f.W.reach;
  if (s.t <= 0 || s.base === undefined) {
    s.t = .08 + Math.random() * .1;
    let base = Math.atan2(dy - 30, dx), amp = .75, wantJump = false;
    const safe = plats.some(p => B.pel.x + f.vx * 10 > p.x1 + 15 && B.pel.x + f.vx * 10 < p.x2 - 15 && p.y > B.pel.y);
    if (!f.gnd && !safe) {
      const t = plats.filter(p => p.y > B.pel.y - 80).sort((a, b) => Math.abs((a.x1 + a.x2) / 2 - B.pel.x) - Math.abs((b.x1 + b.x2) / 2 - B.pel.x))[0] || plats[0];
      base = Math.atan2(t.y - 140 - B.pel.y, (t.x1 + t.x2) / 2 - B.pel.x); amp = .6; if (f.vy > -2) wantJump = true;
    } else {
      if (dist < R * .9) amp = P.ai.swing;
      const pl = f.gnd ? platUnder(B.pel.x, B.pel.y) : null;
      if (pl) { const ahead = B.pel.x + Math.cos(base) * 110; if ((ahead < pl.x1 + 30 || ahead > pl.x2 - 30) && !(dy < -60 && Math.abs(dx) < 360)) base = Math.atan2(-.4, Math.sign((pl.x1 + pl.x2) / 2 - B.pel.x) || 1) }
      if (dist > R * 1.1) amp = .55;
      if (dy < -90 && Math.abs(dx) < 260 && f.gnd && Math.random() < .3) wantJump = true;
    }
    s.base = base; s.amp = amp; if (wantJump && !(s.jh > 0)) s.jh = .4;
    const ok = f.W.skillType === 'throw' ? (dist < 650 && Math.abs(dy) < 140) : dist < R * 1.5;
    if (f.gauge >= 1 && ok && Math.random() < P.ai.skillChance) useSkill(f, { x: dx, y: dy - 30 });
  }
  const a = s.base + Math.sin(time * 8 + s.ph) * s.amp;
  f.joy.x = Math.cos(a) * .9; f.joy.y = Math.sin(a) * .9;
  if (s.jh > 0) { f.joy.x *= .3; f.joy.y = -1 }
}

/* ---------- 타격 / 무기 충돌 ---------- */
function samples(f) {
  const h = f.B.rha;
  if (f.W.type === 'flail') { const b = f.wp.ball; return [{ x: b.x, y: b.y, px: b.px, py: b.py, r: f.W.ballR + 2 }] }
  const t = f.wp.tip, o = [];
  for (const a of f.W.hitAt) o.push({ x: h.x + (t.x - h.x) * a, y: h.y + (t.y - h.y) * a, px: h.px + (t.px - h.px) * a, py: h.py + (t.py - h.py) * a, r: f.W.thickness });
  return o;
}
function hits(A, F) {
  if (!F.alive || !A.alive || A.noDmg > 0) return;
  const W = A.W, mult = A.skillT > 0 && A.skill !== 'throw' ? (W.dash || W.spin || {}).damageMult || 1.5 : 1, D = P.damage;
  for (const s of samples(A)) {
    const svx = s.x - s.px, svy = s.y - s.py;
    for (const k in F.B) {
      const q = F.B[k], r = (k === 'head' ? HEAD_OUT : 12) + s.r, dx = q.x - s.x, dy = q.y - s.y;
      if (dx * dx + dy * dy > r * r) continue;
      const rvx = svx - (q.x - q.px), rvy = svy - (q.y - q.py), rel = Math.hypot(rvx, rvy);
      if (rel < D.minSpeed || F.inv > 0) continue;
      const dmg = Math.max(1, Math.min(D.max, Math.round((rel - D.offset) * D.scale * W.damage * mult * (k === 'head' ? D.headMult : 1))));
      applyHit(F, q, rvx, rvy, dmg, A);
      if (A.wp.tip) A.aimV *= -.4; else { const e = A.wp.end; e.px += svx * .45; e.py += svy * .45 }
      return;
    }
  }
}
function applyHit(F, q, vx, vy, dmg, A) {
  F.hp = Math.max(0, F.hp - dmg); F.inv = .35; F.flash = .12;
  const k = Math.min(1, .3 + dmg / 28);
  if (F.hp <= 0) {
    toRag(F); for (const p of F.pts) { p.px -= vx * .3 * k; p.py -= vy * .3 * k + 2 } q.px -= vx * .6; q.py -= vy * .6;
    ko(F, A, dmg >= 20 ? TX.critKo : TX.ko);
  } else if (dmg >= P.ragdollAt || F.rag) {
    if (!F.rag) { toRag(F); F.ragT = P.ragdollTime + dmg / 60 } else F.ragT = Math.max(F.ragT, .35);
    F.stun = .2 + dmg / 80;
    for (const p of F.pts) { p.px -= vx * P.knockLimp * k; p.py -= vy * P.knockLimp * k + 3 * k } q.px -= vx * .5 * k; q.py -= vy * .5 * k;
  } else {
    F.vx += clamp(vx * P.knockSmall * k, -11, 11); F.vy += clamp(vy * P.knockSmall * k, -11, 11) - 2.5 * k; if (F.vy < -1) F.gnd = false;
    F.angV += (Math.sign(vx) || 1) * (q.y < F.y ? 1 : -1) * Math.min(.3, dmg * .012);
    if (dmg >= 10) F.stun = .2 + dmg / 80; F.vx = clamp(F.vx, -11, 11);
  }
  burst(q.x, q.y, '#fff', 8 + (dmg / 2 | 0), 6); burst(q.x, q.y, A.color, 6, 4);
  const a = Math.atan2(vy, vx), n = 4 + Math.min(8, dmg / 3 | 0);
  if (FX.hitStreaks) for (let i = 0; i < n; i++) { const b = a + (Math.random() - .5) * 1.1; streaks.push({ x: q.x, y: q.y, a: b, len: 20 + dmg * 2 + Math.random() * 25, life: .18 + Math.random() * .08, c: i % 2 ? '#fff' : A.color, move: 7 + Math.random() * 6 }) }
  ring(q.x, q.y, 6, 3 + dmg * .25, .25, dmg >= 18 ? T.accent : '#fff', 3 + dmg * .15, 1);
  if (FX.cameraPunch) { const l = Math.hypot(vx, vy) || 1; cam.kx += vx / l * Math.min(14, dmg * .6); cam.ky += vy / l * Math.min(14, dmg * .6); cam.zp += Math.min(.08, dmg * .003) }
  if (FX.damageNumbers) texts.push({ x: q.x, y: q.y - 22, t: String(dmg), life: .9, c: dmg >= 20 ? T.accent : '#fff', big: dmg >= 20 });
  addShake(Math.min(14, 4 + dmg * .35), true); if (dmg >= 18) hitstop = .06; sfx('hit', dmg);
}
function wsegs(f) {
  const h = f.B.rha;
  if (f.W.type === 'flail') { const b = f.wp.ball, c = f.wp.chain[f.wp.chain.length - 1]; return [{ ax: b.x, ay: b.y, bx: b.x, by: b.y, r: f.W.ballR + 2, P: [[b, 1]] }, { ax: c.x, ay: c.y, bx: b.x, by: b.y, r: 4, P: [[c, .5], [b, .5]] }] }
  const t = f.wp.tip, L = f.wp.L, back = f.wp.back, ux = (t.x - h.x) / L, uy = (t.y - h.y) / L;
  return [{ ax: h.x - ux * back, ay: h.y - uy * back, bx: t.x, by: t.y, r: f.W.thickness, h, t, L, back }];
}
function closest(a, b) {
  const d1x = a.bx - a.ax, d1y = a.by - a.ay, d2x = b.bx - b.ax, d2y = b.by - b.ay, rx = a.ax - b.ax, ry = a.ay - b.ay;
  const A = d1x * d1x + d1y * d1y, E = d2x * d2x + d2y * d2y, F = d2x * rx + d2y * ry; let s = 0, t = 0;
  if (A < 1e-6 && E < 1e-6) { } else if (A < 1e-6) { t = clamp(F / E, 0, 1) }
  else { const Cc = d1x * rx + d1y * ry; if (E < 1e-6) { s = clamp(-Cc / A, 0, 1) } else { const Bv = d1x * d2x + d1y * d2y, den = A * E - Bv * Bv; s = den > 1e-6 ? clamp((Bv * F - Cc * E) / den, 0, 1) : 0; t = (Bv * s + F) / E; if (t < 0) { t = 0; s = clamp(-Cc / A, 0, 1) } else if (t > 1) { t = 1; s = clamp((Bv - Cc) / A, 0, 1) } } }
  const px = a.ax + d1x * s, py = a.ay + d1y * s, qx = b.ax + d2x * t, qy = b.ay + d2y * t; return { s, t, px, py, qx, qy, d: Math.hypot(qx - px, qy - py) };
}
function segPts(g, s) { if (g.P) return g.P; const k = clamp((s * (g.L + g.back) - g.back) / g.L, 0, 1); return [[g.h, 1 - k], [g.t, k]] }
function vel(Pp) { let x = 0, y = 0; for (const [p, w] of Pp) { x += (p.x - p.px) * w; y += (p.y - p.py) * w } return { x, y } }
function pushW(f, g, s, nx, ny, pen, J, rc = true) {
  const PP = g.P || (f.rag ? segPts(g, s) : null), PR = P.parry;
  if (PP) { for (const [p, w] of PP) { p.x += nx * pen * w; p.y += ny * pen * w; p.px += nx * (pen - J * 1.1) * w; p.py += ny * (pen - J * 1.1) * w } }
  else {
    const cx = g.ax + (g.bx - g.ax) * s, cy = g.ay + (g.by - g.ay) * s, rx = cx - f.B.rha.x, ry = cy - f.B.rha.y, r2 = Math.max(400, rx * rx + ry * ry), cr = rx * ny - ry * nx;
    f.aim = wrap(f.aim + cr * pen / r2);
    if (J > 0 && rc) { const sg = Math.sign(cr) || 1, kick = clamp(Math.abs(cr) * J / r2 * PR.kick, PR.minKick, PR.maxKick); f.aimV = sg * Math.max(kick, Math.abs(f.aimV) * .5); if (J > 6) f.parryT = .18 + Math.min(.12, J * .008) }
    if (!f.rag) placeTip(f, false);
  }
  if (rc && f.alive && !f.rag && J > 0) { const k = Math.min(1, J / 14); f.vx += clamp(nx * J * PR.bodyPush, -7.5, 7.5); f.angV += clamp(nx * J * .007, -.13, .13); if (J > 8) { f.vy = Math.min(f.vy, -3.5 * k) + clamp(ny * J * .12, -3, 3); f.gnd = false } }
}
function clash(A, B) {
  for (let pass = 0; pass < 2; pass++)for (const a of wsegs(A)) for (const b of wsegs(B)) {
    const c = closest(a, b), R = a.r + b.r + 2; if (c.d >= R) continue;
    let nx = (c.qx - c.px) / (c.d || 1), ny = (c.qy - c.py) / (c.d || 1); if (c.d < .01) { nx = Math.sign(B.B.pel.x - A.B.pel.x) || 1; ny = 0 }
    const va = vel(segPts(a, c.s)), vb = vel(segPts(b, c.t)), appr = (va.x - vb.x) * nx + (va.y - vb.y) * ny, pen = (R - c.d) * .5, J = appr > 0 ? appr * .8 + 3 : 0;
    pushW(A, a, c.s, -nx, -ny, pen, J); pushW(B, b, c.t, nx, ny, pen, J);
    if (appr > 4 && clashCd <= 0) {
      const mx = (c.px + c.qx) / 2, my = (c.py + c.qy) / 2;
      burst(mx, my, T.accent, 10 + Math.min(14, appr | 0), 7 + appr * .2); burst(mx, my, '#fff', 6, 9); ring(mx, my, 4, 4 + appr * .3, .2, T.accent, 4, 1);
      if (FX.hitStreaks) for (let i = 0; i < 4; i++)streaks.push({ x: mx, y: my, a: i * Math.PI / 2 + .4, len: 26 + appr * 2, life: .12, c: '#fff', move: 0, star: 1 });
      A.noDmg = B.noDmg = P.parry.noDamageTime; clashCd = .12; addShake(3 + appr * .25); if (appr > 11) hitstop = .05;
      if (appr > 9 && FX.damageNumbers) texts.push({ x: mx, y: my - 16, t: TX.clash, life: .5, c: T.accent, big: false });
      sfx('clash', appr);
    }
  }
}
function bsegs(F) { const B = F.B; return [[B.head, B.head, C.headR + 1.5], [B.neck, B.pel, 10], [B.neck, B.lel, 7], [B.lel, B.lha, 7], [B.neck, B.rel, 7], [B.rel, B.rha, 7], [B.pel, B.lkn, 8], [B.lkn, B.lft, 7], [B.pel, B.rkn, 8], [B.rkn, B.rft, 7]] }
function bodyBlock(A, F) {
  for (let pass = 0; pass < 2; pass++)for (const a of wsegs(A)) for (const [p, q, r] of bsegs(F)) {
    const c = closest(a, { ax: p.x, ay: p.y, bx: q.x, by: q.y }), R = a.r + r; if (c.d >= R) continue;
    let nx, ny; if (c.d > .01) { nx = (c.qx - c.px) / c.d; ny = (c.qy - c.py) / c.d } else { const dx = F.B.pel.x - A.B.rha.x, dy = F.B.pel.y - A.B.rha.y, l = Math.hypot(dx, dy) || 1; nx = dx / l; ny = dy / l }
    const va = vel(segPts(a, c.s)), appr = va.x * nx + va.y * ny;
    if (a.P) { pushW(A, a, c.s, -nx, -ny, R - c.d, appr > 0 ? appr * .6 : 0, false) }
    else { if (appr > 0) A.aimV *= .5; pushW(A, a, c.s, -nx, -ny, R - c.d, 0, false) }
    if (F.alive && !F.rag) F.vx += clamp(nx * (R - c.d) * .05, -1.2, 1.2);
  }
}
function ko(F, A, label) {
  if (!F.alive) return; F.alive = false; toRag(F);
  if (state === 'menu') { koT = 1.6; return }
  state = 'ko'; koT = 1.8; slowT = .8; if (FX.koFlash) flashA = .55; if (FX.cameraPunch) cam.zp += .12; ring(F.B.pel.x, F.B.pel.y, 10, 9, .45, '#ffffff', 8, 1);
  score[A === P1 ? 0 : 1]++; banner = { t: label, c: A === P1 ? T.accent : '#fff', life: 1.8 }; sfx('ko');
}

/* ---------- 이펙트 / 소리 ---------- */
function burst(x, y, c, n, sp) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = Math.random() * sp + 1; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1, l: .35 + Math.random() * .35, c, s: 2 + Math.random() * 3 }) } }
function ring(x, y, r, vr, life, c, w, flat) { if (FX.rings) rings.push({ x, y, r, vr, life, max: life, c, w, flat }) }
function addShake(v, set) { if (!FX.screenShake) return; shake = set ? v : Math.max(shake, v) }
let AC = null, lastHitS = 0, SFX = null, MUS = { buf: {}, cur: null, ready: null };
function audioInit() {
  if (!AC) makeAC(); if (!AC) return;
  try { AC.resume() } catch (e) { }
  try { const b = AC.createBuffer(1, 1, 22050), s = AC.createBufferSource(); s.buffer = b; s.connect(AC.destination); s.start(0) } catch (e) { }
}
// 폰은 손가락을 뗄 때(탭 완료)만 소리를 허락하므로, 그 순간마다 소리 잠금 해제 시도
for (const ev of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, () => { if (AC && AC.state !== 'running') audioInit() }, { capture: true, passive: true });
function makeAC() {
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); SFX = AC.createGain(); SFX.gain.value = AU.sfxVolume ?? 1; SFX.connect(AC.destination) } catch (e) { AC = null }
}
// 음악 파일은 페이지 열릴 때 미리 받아둠 (재생은 첫 터치 이후)
function loadMusic() {
  if (!AC) makeAC(); if (!AC) return Promise.resolve();
  const jobs = ['opening', 'menu', 'battle'].filter(k => AU[k] && AU[k].file).map(k =>
    fetch(AU[k].file).then(r => r.arrayBuffer()).then(ab => new Promise((ok, no) => AC.decodeAudioData(ab, ok, no))).then(b => { MUS.buf[k] = b }).catch(() => { }));
  return MUS.ready = Promise.all(jobs);
}
function playMusic(k, offset = 0) {
  if (!AC) return; if (MUS.cur && MUS.cur.k === k) return; stopMusic(.35);
  const b = MUS.buf[k]; if (!b) return;
  const src = AC.createBufferSource(), g = AC.createGain(), loop = k !== 'opening';
  src.buffer = b; src.loop = loop; if (loop) { src.loopStart = 0; src.loopEnd = AU[k].loop > 0 ? Math.min(AU[k].loop, b.duration) : b.duration }
  g.gain.value = AU.musicVolume ?? .55; src.connect(g).connect(AC.destination); src.start(0, Math.max(0, offset)); MUS.cur = { k, src, g };
}
function stopMusic(fade = .3) { if (!MUS.cur || !AC) return; const { src, g } = MUS.cur; try { g.gain.setTargetAtTime(0, AC.currentTime, fade / 3); src.stop(AC.currentTime + fade + .05) } catch (e) { } MUS.cur = null }
function duckMusic(on) { if (MUS.cur && AC) MUS.cur.g.gain.setTargetAtTime((AU.musicVolume ?? .55) * (on ? AU.pauseDuck ?? .3 : 1), AC.currentTime, .1) }
function tone(f1, f2, dur, type, vol) { const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime; o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g).connect(SFX); o.start(t); o.stop(t + dur) }
function noise(dur, vol, fc) { const n = AC.sampleRate * dur | 0, b = AC.createBuffer(1, n, AC.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++)d[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = b; f.type = 'lowpass'; f.frequency.value = fc; g.gain.value = vol; s.connect(f).connect(g).connect(SFX); s.start() }
function sfx(n, v) {
  if (!AC || state === 'menu' || state === 'intro' || state === 'tap') return;
  try {
    if (n === 'hit') { const t = performance.now(); if (t - lastHitS < 60) return; lastHitS = t; noise(.12, .3 + Math.min(.3, v / 80), 1800); tone(170, 55, .16, 'triangle', .3) }
    else if (n === 'clash') { const t = performance.now(); if (t - lastHitS < 50) return; lastHitS = t; const v2 = Math.min(1, (v || 8) / 16); tone(2300, 1900, .18, 'square', .05 + .05 * v2); tone(3100, 2700, .12, 'triangle', .05); noise(.06, .15 + .15 * v2, 7000) }
    else if (n === 'jump') tone(300, 520, .09, 'sine', .06);
    else if (n === 'dash') noise(.22, .22, 1100);
    else if (n === 'ko') tone(220, 50, .6, 'sawtooth', .12);
    else if (n === 'go') tone(520, 880, .18, 'square', .07);
  } catch (e) { }
}

/* ---------- 진행 ---------- */
function newRound(changeMap = true) {
  round++; if (changeMap) nextMap();
  P1 = mkF(MAP.spawn[0], T.players[0].color, pick(), 1); P2 = mkF(MAP.spawn[1], T.players[1].color, pick(), -1);
  projs = []; parts = []; texts = []; rings = []; streaks = []; ghosts = []; koT = 0; cam.x = 0; cam.y = 400;
  if (state !== 'menu') { state = 'count'; countT = P.countdown }
}
function startMatch() { score = [0, 0]; round = 0; state = 'count'; mapIdx = -1; newRound(); $('pauseBtn').hidden = false }
function afterKO() {
  if (score[0] >= P.roundsToWin || score[1] >= P.roundsToWin) {
    state = 'end'; $('pauseBtn').hidden = true; const win = score[0] >= P.roundsToWin;
    $('endT').textContent = win ? TX.win : TX.lose; $('endT').style.color = win ? T.accent : T.uiText;
    $('endS').textContent = `${TX.playerNames[0]} ${score[0]} : ${score[1]} ${TX.playerNames[1]}`; $('end').hidden = false; playMusic('menu');
  } else newRound();
}
function recover(f) {
  const B = f.B; f.rag = false; f.x = B.pel.x; f.y = B.pel.y; f.vx = clamp(B.pel.x - B.pel.px, -8, 8); f.vy = clamp(B.pel.y - B.pel.py, -8, 8);
  f.ang = wrap(Math.atan2(B.neck.x - B.pel.x, -(B.neck.y - B.pel.y))); f.angV = 0; f.gnd = false; f.canJump = true; f.lastHH = undefined;
  const pl = plats.find(p => f.x >= p.x1 - 8 && f.x <= p.x2 + 8 && f.y > p.y - 60 && f.y < p.y + 20);
  if (pl) { f.gnd = true; f.groundY = pl.y; f.vy = 0; f.y = pl.y - Math.max(16, HIP * Math.cos(f.ang)) }
  f.feet[0].x = B.lft.x; f.feet[0].y = B.lft.y; f.feet[1].x = B.rft.x; f.feet[1].y = B.rft.y; for (const p of f.feet) p.vx = p.vy = 0;
  if (f.wp.tip) { f.aim = Math.atan2(f.wp.tip.y - B.rha.y, f.wp.tip.x - B.rha.x); f.aimV = 0 }
  f.blendT = .3;
}
function fighterStep(f, dt) {
  f.blendT = (f.blendT || 0) - dt;
  if (f.rag) {
    physics(f); postSkill(f);
    if (f.alive) {
      for (const k of ['stun', 'inv', 'flash', 'noDmg', 'skillT', 'jcd', 'parryT', 'ragT']) f[k] = (f[k] || 0) - dt;
      if (f.gauge < 1) f.gauge = Math.min(1, f.gauge + dt / f.W.cooldown);
      if (f.ragT <= 0 && f.stun <= 0) recover(f);
    }
    return;
  }
  move(f, dt); updFeet(f); pose(f, false); if (f.W.type === 'flail') flailSim(f); postSkill(f);
}
function step(dt) {
  time += dt; clashCd -= dt; shake *= .86;
  if (state === 'intro') { introStep(dt); return }
  if (state === 'count') { countT -= dt; if (countT <= 0) { state = 'fight'; banner = { t: TX.fight, c: T.accent, life: .8 }; sfx('go') } }
  const live = state === 'fight' || state === 'menu';
  if (state === 'fight' || state === 'count') kbStep();
  if (live) { if (state === 'menu') ai(P1, P2, dt); else { P1.joy.x = joy.x; P1.joy.y = joy.y } ai(P2, P1, dt) }
  else { P1.joy.x = P1.joy.y = 0; P2.joy.x = P2.joy.y = 0 }
  fighterStep(P1, dt); fighterStep(P2, dt);
  if (live || state === 'ko') { clash(P1, P2); hits(P1, P2); hits(P2, P1); bodyBlock(P1, P2); bodyBlock(P2, P1) }
  for (const pr of projs) {
    pr.vy += .18; pr.x += pr.vx; pr.y += pr.vy; pr.life -= dt;
    const Tf = pr.o === P1 ? P2 : P1;
    if (Tf.alive && !pr.dfl) for (const g of wsegs(Tf)) {
      const c = closest(g, { ax: pr.x, ay: pr.y, bx: pr.x - pr.vx, by: pr.y - pr.vy });
      if (c.d < g.r + 8) { const sp = Math.hypot(pr.vx, pr.vy), ox = pr.o.B.pel.x - pr.x, oy = pr.o.B.pel.y - 60 - pr.y, ol = Math.hypot(ox, oy) || 1; pr.vx = ox / ol * sp * .9; pr.vy = oy / ol * sp * .9 - 2; pr.o = Tf; pr.dfl = 1; pr.life = 2; burst(pr.x, pr.y, T.accent, 16, 8); texts.push({ x: pr.x, y: pr.y - 18, t: TX.deflect, life: .7, c: T.accent, big: true }); sfx('clash', 14); hitstop = .06; break }
    }
    const T2 = pr.o === P1 ? P2 : P1;
    if (T2.alive && T2.inv <= 0) for (const k in T2.B) { const q = T2.B[k]; if (Math.hypot(q.x - pr.x, q.y - pr.y) < (k === 'head' ? HEAD_OUT + 3.5 : 17)) { applyHit(T2, q, pr.vx * .6, pr.vy * .6, pr.W.throw.damage, pr.o); pr.life = 0; break } }
    for (const pl of plats) if (pr.x > pl.x1 && pr.x < pl.x2 && pr.y > pl.y && pr.y < pl.y + 30) { pr.life = 0; burst(pr.x, pl.y, LK.rock[0], 8, 4) }
  }
  projs = projs.filter(p => p.life > 0 && p.y < 1300 && Math.abs(p.x) < 1500);
  for (const f of [P1, P2]) if (f.alive && f.B.pel.y > MAP.fallY) { f.hp = 0; ko(f, f === P1 ? P2 : P1, TX.ringOut) }
  for (const p of parts) { p.x += p.vx; p.y += p.vy; p.vy += .25; p.l -= dt } parts = parts.filter(p => p.l > 0);
  for (const r of rings) { r.r += r.vr; r.vr *= .9; r.life -= dt } rings = rings.filter(r => r.life > 0);
  for (const s of streaks) { if (s.move) { s.x += Math.cos(s.a) * s.move; s.y += Math.sin(s.a) * s.move } s.life -= dt } streaks = streaks.filter(s => s.life > 0);
  for (const g of ghosts) g.life -= dt; ghosts = ghosts.filter(g => g.life > 0);
  cam.kx *= .82; cam.ky *= .82; cam.zp *= .88; flashA *= .9;
  for (const t of texts) { t.y -= 1.1; t.life -= dt } texts = texts.filter(t => t.life > 0);
  if (banner) { banner.life -= dt; if (banner.life <= 0) banner = null }
  if (state === 'ko') { koT -= dt; if (koT <= 0) afterKO() }
  if (state === 'menu' && koT > 0) { koT -= dt; if (koT <= 0) newRound() }
  updCam();
}
function updCam() {
  const fs = [P1, P2].filter(f => f.B.pel.y < MAP.fallY - 220), a = fs.length ? fs : [P1, P2];
  let x1 = 1e9, x2 = -1e9, y1 = 1e9, y2 = -1e9; for (const f of a) { const p = f.B.pel; x1 = Math.min(x1, p.x); x2 = Math.max(x2, p.x); y1 = Math.min(y1, p.y); y2 = Math.max(y2, p.y) }
  const vw = VW / S, vh = VH / S, z = clamp(Math.min(vw / (x2 - x1 + 520), vh / (y2 - y1 + 460)), .8, 1.28);
  const tx = clamp((x1 + x2) / 2, -420, 420), ty = clamp((y1 + y2) / 2 - 40, 180, 470);
  cam.x += (tx - cam.x) * .07; cam.y += (ty - cam.y) * .07; cam.z += (z - cam.z) * .05;
}

/* ---------- 그리기 ---------- */
function buildBg() {
  bgCache = document.createElement('canvas'); bgCache.width = cv.width; bgCache.height = cv.height;
  const c = bgCache.getContext('2d'), g = c.createLinearGradient(0, 0, 0, cv.height), sky = LK.sky;
  sky.forEach((col, i) => g.addColorStop(sky.length === 1 ? 0 : [0, .6, 1][i] ?? i / (sky.length - 1), col)); c.fillStyle = g; c.fillRect(0, 0, cv.width, cv.height);
  c.setTransform(DPR * S, 0, 0, DPR * S, cv.width / 2, OY * DPR);
  const su = LK.sun; if (su) { const sg = c.createRadialGradient(su.x, su.y, 10, su.x, su.y, su.r); sg.addColorStop(0, `rgba(${su.color},1)`); sg.addColorStop(.25, `rgba(${su.color},.85)`); sg.addColorStop(1, `rgba(${su.color},0)`); c.fillStyle = sg; c.fillRect(su.x - su.r, su.y - su.r, su.r * 2, su.r * 2) }
  for (const [x, y, w] of [[-560, 170, 120], [-300, 90, 70], [250, 190, 90], [660, 250, 130], [-820, 300, 100], [40, 60, 50]]) { c.fillStyle = LK.farIsland; c.beginPath(); c.moveTo(x - w / 2, y); c.lineTo(x + w / 2, y); c.lineTo(x + w * .15, y + w * .55); c.lineTo(x - w * .2, y + w * .4); c.closePath(); c.fill(); c.fillStyle = LK.farGrass; c.fillRect(x - w / 2, y - 5, w, 7) }
  for (let i = 0; i < 7; i++) { c.fillStyle = LK.cloud; cloud(c, -900 + i * 300, 120 + ((i * 97) % 140), 40 + (i % 3) * 14) }
}
function cloud(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, 7); c.arc(x + r * .9, y + r * .15, r * .8, 0, 7); c.arc(x - r * .9, y + r * .2, r * .7, 0, 7); c.arc(x + r * .2, y - r * .45, r * .7, 0, 7); c.fill() }
function cloudSea(front) {
  const yb = front ? 735 : 700; ctx.fillStyle = front ? LK.sea[1] : LK.sea[0];
  for (let i = -12; i <= 12; i++) { const x = i * 95 + ((time * (front ? 14 : 8)) % 95), y = yb + Math.sin(i * 1.7 + time * .6) * 8; ctx.beginPath(); ctx.arc(x, y, front ? 62 : 70, 0, 7); ctx.fill() }
  ctx.fillRect(-1300, yb + 20, 2600, 700);
}
function island(pl) {
  const { x1, x2, y, d } = pl, w = x2 - x1, rg = ctx.createLinearGradient(0, y, 0, y + d);
  rg.addColorStop(0, LK.rock[0]); rg.addColorStop(1, LK.rock[1]);
  ctx.fillStyle = rg; ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.lineTo(x2 - w * .08, y + d * .45); ctx.lineTo(x1 + w * .62, y + d); ctx.lineTo(x1 + w * .34, y + d * .78); ctx.lineTo(x1 + w * .07, y + d * .4); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.globalAlpha = .25; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x1 + w * .3, y + d * .3); ctx.lineTo(x1 + w * .42, y + d * .55); ctx.moveTo(x2 - w * .25, y + d * .25); ctx.lineTo(x2 - w * .32, y + d * .5); ctx.stroke(); ctx.globalAlpha = 1;
  ctx.fillStyle = LK.grass; ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.roundRect(x1 - 6, y - 5, w + 12, 17, 8); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = LK.grassLight; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x1 + 6, y - 1); ctx.lineTo(x2 - 6, y - 1); ctx.stroke();
}
function seg(a, b) { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y) }
function drawWeapon(f) {
  const h = f.B.rha, W = f.W, col = W.colors || {}; ctx.lineCap = 'round';
  if (FX.weaponGlow && f.alive && f.gauge >= 1) { ctx.shadowColor = f.color; ctx.shadowBlur = 14 + Math.sin(time * 8) * 5 }
  if (W.type === 'flail') {
    const c = f.wp.chain, b = f.wp.ball, br = W.ballR;
    ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(h.x, h.y); for (const p of c) ctx.lineTo(p.x, p.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.fillStyle = col.chain || '#c7ccd6'; ctx.lineWidth = 2.5; for (const p of c) { ctx.beginPath(); ctx.arc(p.x, p.y, 3.5, 0, 7); ctx.fill(); ctx.stroke() }
    ctx.lineWidth = 3.5; const n = W.spikes || 8; for (let i = 0; i < n; i++) { const a = i * TAU / n + time * 2; ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x + Math.cos(a) * br * 1.64, b.y + Math.sin(a) * br * 1.64); ctx.stroke() }
    ctx.fillStyle = col.ball || '#4a4f5e'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(b.x, b.y, br, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.arc(b.x - br * .32, b.y - br * .32, br * .27, 0, 7); ctx.fill(); return;
  }
  const t = f.wp.tip, L = Math.hypot(t.x - h.x, t.y - h.y) || 1, ux = (t.x - h.x) / L, uy = (t.y - h.y) / L, bk = f.wp.back;
  if (W.type === 'blade') {
    const th = W.thickness;
    ctx.strokeStyle = INK; ctx.lineWidth = th + 4; ctx.beginPath(); ctx.moveTo(h.x - ux * (bk - 2), h.y - uy * (bk - 2)); ctx.lineTo(t.x, t.y); ctx.stroke();
    ctx.strokeStyle = col.handle || '#5a3a2a'; ctx.lineWidth = th - 1; ctx.beginPath(); ctx.moveTo(h.x - ux * (bk - 2), h.y - uy * (bk - 2)); ctx.lineTo(h.x + ux * 6, h.y + uy * 6); ctx.stroke();
    ctx.strokeStyle = col.blade || '#e9f1f8'; ctx.lineWidth = th - 1; ctx.beginPath(); ctx.moveTo(h.x + ux * 10, h.y + uy * 10); ctx.lineTo(t.x, t.y); ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(h.x + ux * 7 - uy * 10, h.y + uy * 7 + ux * 10); ctx.lineTo(h.x + ux * 7 + uy * 10, h.y + uy * 7 - ux * 10); ctx.stroke();
    ctx.strokeStyle = col.guard || '#f2b632'; ctx.lineWidth = 4; ctx.stroke();
  } else {
    const bx = h.x - ux * bk, by = h.y - uy * bk, sx = t.x - ux * 16, sy = t.y - uy * 16;
    ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(sx, sy); ctx.stroke();
    ctx.strokeStyle = col.shaft || '#b7793f'; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = col.head || '#e9f1f8'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(t.x + ux * 4, t.y + uy * 4); ctx.lineTo(sx - uy * 7, sy + ux * 7); ctx.lineTo(sx + uy * 7, sy - ux * 7); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}
function drawF(f) {
  const B = f.B, c = f.flash > 0 ? '#ffffff' : f.color, fc = f.rag ? 1 : f.face;
  if (FX.weaponTrail) {
    const Tr = f.trail, n = Tr.length;
    for (let i = 1; i < n; i++) {
      const a = Tr[i - 1], b = Tr[i]; if (b.s < 5) continue; const k = i / n, al = Math.min(1, (b.s - 5) / 10) * k;
      ctx.globalAlpha = al * .55; ctx.fillStyle = f.color; ctx.beginPath(); ctx.moveTo(a.ix, a.iy); ctx.lineTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(b.ix, b.iy); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = al * .9; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 + 4 * k; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  const L = bodyLines(B);
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = INK; ctx.lineWidth = LIMB_OUT; ctx.beginPath(); for (const [a, b] of L) seg(a, b); ctx.stroke();
  ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(B.head.x, B.head.y, HEAD_OUT, 0, 7); ctx.fill();
  ctx.strokeStyle = c; ctx.lineWidth = C.limbWidth; ctx.beginPath(); for (const [a, b] of L) seg(a, b); ctx.stroke();
  ctx.fillStyle = c; ctx.beginPath(); ctx.arc(B.head.x, B.head.y, C.headR, 0, 7); ctx.fill();
  if (C.eyes) {
    const ex = B.head.x + fc * C.headR * .39, ey = B.head.y - 2;
    if (f.alive) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex, ey, C.eyeR, 0, 7); ctx.fill(); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(ex + fc * C.pupilR * .7, ey, C.pupilR, 0, 7); ctx.fill() }
    else { ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(ex - 4, ey - 4); ctx.lineTo(ex + 4, ey + 4); ctx.moveTo(ex + 4, ey - 4); ctx.lineTo(ex - 4, ey + 4); ctx.stroke() }
  }
  drawWeapon(f); ctx.shadowBlur = 0;
  if (f.alive) {
    const gw = T.gauge.width, gh = T.gauge.height, gx = B.head.x - gw / 2, gy = B.head.y - T.gauge.gap, full = f.gauge >= 1;
    ctx.fillStyle = 'rgba(27,21,48,.55)'; ctx.beginPath(); ctx.roundRect(gx - 2, gy - 2, gw + 4, gh + 4, (gh + 4) / 2); ctx.fill();
    ctx.fillStyle = full ? (Math.sin(time * 10) > 0 ? '#fff' : f.color) : 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.roundRect(gx, gy, gw * f.gauge, gh, gh / 2); ctx.fill();
  }
}
function drawSpear(p) {
  const a = Math.atan2(p.vy, p.vx), col = p.W.colors || {}; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a);
  ctx.strokeStyle = p.o.color; ctx.globalAlpha = .4; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-90, 0); ctx.lineTo(-20, 0); ctx.stroke(); ctx.globalAlpha = 1;
  ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(-70, 0); ctx.lineTo(10, 0); ctx.stroke(); ctx.strokeStyle = col.shaft || '#b7793f'; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = col.head || '#e9f1f8'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(30, 0); ctx.lineTo(8, -7); ctx.lineTo(8, 7); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
}
function outlined(t, x, y, w, fill) { ctx.lineWidth = w; ctx.strokeStyle = INK; ctx.strokeText(t, x, y); ctx.fillStyle = fill; ctx.fillText(t, x, y) }
function hpBar(x, y, w, f, name, right) {
  ctx.font = `400 15px ${T.fontTitle}`; ctx.textBaseline = 'alphabetic'; ctx.textAlign = right ? 'right' : 'left';
  outlined(`${name} · ${f.W.name}`, right ? x + w : x, y + 14, 4, T.uiText);
  ctx.fillStyle = 'rgba(27,21,48,.7)'; ctx.beginPath(); ctx.roundRect(x, y + 20, w, 16, 8); ctx.fill();
  const hw = Math.max(0, (w - 4) * f.hp / 100); ctx.fillStyle = f.color; ctx.beginPath(); ctx.roundRect(right ? x + w - 2 - hw : x + 2, y + 22, hw, 12, 6); ctx.fill();
  ctx.font = `400 12px ${T.fontBody}`; ctx.fillStyle = '#fff'; ctx.textAlign = right ? 'left' : 'right'; ctx.fillText(Math.ceil(f.hp), right ? x + 6 : x + w - 6, y + 32);
  ctx.textAlign = right ? 'right' : 'left';
  outlined(`${TX.skillLabel}: ${f.W.skill}${f.gauge >= 1 ? ' ' + TX.ready : ''}`, right ? x + w : x, y + 52, 3, f.gauge >= 1 ? T.accent : T.uiText);
}
const joy = { id: null, bx: 0, by: 0, x: 0, y: 0, last: { x: 1, y: 0 } };
const JR = () => Math.max(46, Math.min(72, VH * .16));
function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0); if (!bgCache) buildBg(); ctx.drawImage(bgCache, 0, 0);
  const sx = (Math.random() - .5) * shake + cam.kx, sy = (Math.random() - .5) * shake + cam.ky, k = S * (cam.z + cam.zp);
  ctx.setTransform(DPR * k, 0, 0, DPR * k, DPR * (VW / 2 - cam.x * k + sx), DPR * (VH / 2 - cam.y * k + sy));
  if (state === 'intro') drawHeavens();
  cloudSea(false); for (const p of plats) island(p);
  if (P1) {
    if (FX.shadows) for (const f of [P1, P2]) { if (f.hidden) continue; const p = f.B.pel, pl = plats.filter(q => p.x >= q.x1 && p.x <= q.x2 && q.y >= p.y - 10).sort((a, b) => a.y - b.y)[0]; if (!pl) continue; const d = Math.max(0, pl.y - Math.max(f.B.lft.y, f.B.rft.y)), k2 = Math.max(0, 1 - d / 320); if (k2 <= 0) continue; ctx.fillStyle = `rgba(27,21,48,${.22 * k2})`; ctx.beginPath(); ctx.ellipse(p.x, pl.y - 1, 30 * k2 + 8, 5 * k2 + 1.5, 0, 0, 7); ctx.fill() }
    ctx.lineCap = 'round';
    for (const g of ghosts) { ctx.globalAlpha = g.life / .22 * .3; ctx.strokeStyle = g.c; ctx.lineWidth = C.limbWidth; ctx.beginPath(); for (const [a, b, c2, d2] of g.L) { ctx.moveTo(a, b); ctx.lineTo(c2, d2) } ctx.stroke(); ctx.fillStyle = g.c; ctx.beginPath(); ctx.arc(g.hx, g.hy, C.headR, 0, 7); ctx.fill() } ctx.globalAlpha = 1;
    if (!P2.hidden) drawF(P2); if (!P1.hidden) drawF(P1);
  }
  for (const r of rings) { ctx.globalAlpha = Math.max(0, r.life / r.max); ctx.strokeStyle = r.c; ctx.lineWidth = r.w * (r.life / r.max) + 1; ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * r.flat, 0, 0, 7); ctx.stroke() }
  for (const s of streaks) { const al = Math.min(1, s.life * 6); ctx.globalAlpha = al; ctx.strokeStyle = s.c; ctx.lineWidth = s.star ? 5 : 3; ctx.lineCap = 'round'; const L2 = s.len * (s.star ? al : 1); ctx.beginPath(); if (s.star) { ctx.moveTo(s.x - Math.cos(s.a) * L2, s.y - Math.sin(s.a) * L2); ctx.lineTo(s.x + Math.cos(s.a) * L2, s.y + Math.sin(s.a) * L2) } else { ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - Math.cos(s.a) * L2, s.y - Math.sin(s.a) * L2) } ctx.stroke() } ctx.globalAlpha = 1;
  if (state === 'intro') drawIntroFx();
  for (const p of projs) drawSpear(p);
  for (const p of parts) { ctx.globalAlpha = Math.min(1, p.l * 3); ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, 7); ctx.fill() } ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const t of texts) { ctx.globalAlpha = Math.min(1, t.life * 2); ctx.font = `400 ${t.big ? 34 : 24}px ${T.fontTitle}`; outlined(t.t, t.x, t.y, 5, t.c) } ctx.globalAlpha = 1;
  cloudSea(true);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (flashA > .02) { ctx.fillStyle = `rgba(255,255,255,${flashA})`; ctx.fillRect(0, 0, VW, VH) }
  if (state === 'intro') { const k = Math.min(1, introT / .4, Math.max(0, (IN.end - introT) / .5)), h = VH * .11 * k; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, VW, h); ctx.fillRect(0, VH - h, VW, h) }
  if (state === 'menu' || state === 'intro' || state === 'tap') return;
  const w = Math.min(250, VW * .3), pad = Math.max(12, VW * .02);
  hpBar(64 + pad * .3, 10, w, P1, TX.playerNames[0], false); hpBar(VW - pad - w, 10, w, P2, TX.playerNames[1], true);
  ctx.textAlign = 'center'; ctx.font = `400 26px ${T.fontTitle}`; outlined(`${score[0]} : ${score[1]}`, VW / 2, 40, 5, T.uiText);
  ctx.font = `400 12px ${T.fontBody}`; outlined(`${round}${TX.roundLabel} · ${P.roundsToWin}${TX.firstTo}`, VW / 2, 58, 3, T.uiText);
  const R = JR(), act = joy.id !== null || kb.on, bx = act ? joy.bx : VW - R - 34, by = act ? joy.by : VH - R - 24;
  ctx.globalAlpha = act ? .9 : .5; ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(bx, by, R, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = P1.gauge >= 1 ? T.accent : '#fff'; ctx.beginPath(); ctx.arc(bx + joy.x * R, by + joy.y * R, R * .45, 0, 7); ctx.fill(); ctx.stroke(); ctx.globalAlpha = 1;
  if (!act && state === 'fight' && round === 1 && time < 14) { ctx.font = `400 13px ${T.fontBody}`; const ht = touchDev ? TX.hintTouch : TX.hintKeys; ctx.textAlign = 'right'; outlined(ht, VW - 14, by - R - 12, 3, T.uiText); ctx.textAlign = 'center' }
  let bt = null, bc = T.uiText, bs = 1;
  if (state === 'count') { bt = String(Math.ceil(countT / (P.countdown / 3))); bs = 1 + ((countT % .7) / .7) * .4 }
  else if (banner) { bt = banner.t; bc = banner.c; bs = 1 + Math.max(0, banner.life - 1.4) }
  if (bt) { ctx.save(); ctx.translate(VW / 2, VH * .42); ctx.scale(bs, bs); ctx.font = `400 ${Math.round(Math.min(84, VH * .2))}px ${T.fontTitle}`; ctx.textBaseline = 'middle'; outlined(bt, 0, 0, 10, bc); ctx.restore(); ctx.textBaseline = 'alphabetic' }
}

/* ---------- 입력 ---------- */
cv.addEventListener('pointerdown', e => {
  if (state === 'intro') { if (IN.skippable !== false && introT > .3) endIntro(); return }
  if (joy.id !== null || state === 'menu' || state === 'pause' || state === 'end') return;
  e.preventDefault(); audioInit(); const R = JR();
  joy.id = e.pointerId; try { cv.setPointerCapture(e.pointerId) } catch (_) { }
  joy.bx = Math.min(VW - R - 8, Math.max(R + 8, e.clientX)); joy.by = Math.min(VH - R - 8, Math.max(R + 70, e.clientY)); joy.x = joy.y = 0;
});
cv.addEventListener('pointermove', e => {
  if (e.pointerId !== joy.id) return; const R = JR(); let dx = (e.clientX - joy.bx) / R, dy = (e.clientY - joy.by) / R; const m = Math.hypot(dx, dy);
  if (m > 1) { dx /= m; dy /= m } joy.x = dx; joy.y = dy; if (m > .25) joy.last = { x: dx, y: dy };
});
function release(e) {
  if (e.pointerId !== joy.id) return; joy.id = null;
  const m = Math.hypot(joy.x, joy.y), d = m > .25 ? { x: joy.x, y: joy.y } : joy.last;
  if (state === 'fight') useSkill(P1, d); joy.x = joy.y = 0;
}
const keys = new Set(), KM = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] }, kb = { x: 0, y: 0, on: false };
addEventListener('keydown', e => {
  if (KM[e.code]) { e.preventDefault(); if (state === 'fight' || state === 'count') { keys.add(e.code); audioInit() } }
  else if (e.code === 'Escape' || e.code === 'KeyP') { if (state === 'pause') $('resume').onclick(); else $('pauseBtn').onclick() }
});
addEventListener('keyup', e => {
  if (!KM[e.code]) return; keys.delete(e.code);
  if (keys.size === 0 && kb.on) { kb.on = false; if (state === 'fight') useSkill(P1, joy.last); kb.x = kb.y = 0; if (joy.id === null) joy.x = joy.y = 0 }
});
addEventListener('blur', () => { keys.clear(); kb.on = false; kb.x = kb.y = 0; if (joy.id === null) joy.x = joy.y = 0 });
function kbStep() {
  if (!keys.size) return; let tx = 0, ty = 0; for (const k of keys) { tx += KM[k][0]; ty += KM[k][1] }
  const m = Math.hypot(tx, ty); if (m) { tx /= m; ty /= m }
  kb.on = true; kb.x += (tx - kb.x) * .2; kb.y += (ty - kb.y) * .2; joy.x = kb.x; joy.y = kb.y;
  if (Math.hypot(kb.x, kb.y) > .25) joy.last = { x: kb.x, y: kb.y };
}
cv.addEventListener('pointerup', release); cv.addEventListener('pointercancel', release);
const portrait = () => innerHeight > innerWidth;
const touchDev = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
// 전체화면 + 가로 고정 (터치 순간에만 허락되므로 탭/버튼 처리 안에서 호출)
function goFullscreen() {
  const d = document, el = d.documentElement;
  if (d.fullscreenElement || d.webkitFullscreenElement) return;
  try {
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    const r = req && req.call(el, { navigationUI: 'hide' });
    const lock = () => { try { screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => { }) } catch (_) { } };
    if (r && r.then) r.then(lock).catch(() => { }); else lock();
  } catch (_) { }
}
function go() {
  $('menu').hidden = true; $('desk').hidden = true; $('end').hidden = true; audioInit(); goFullscreen();
  startMatch(); playMusic('battle')
}
$('startBtn').onclick = () => { if (!touchDev) { $('menu').hidden = true; $('desk').hidden = false } else go() };
$('deskGo').onclick = go;
$('pauseBtn').onclick = () => { if (state === 'menu' || state === 'end' || state === 'pause' || state === 'intro' || state === 'tap') return; prevState = state; state = 'pause'; $('pause').hidden = false; duckMusic(true) };
$('resume').onclick = () => { state = prevState; $('pause').hidden = true; duckMusic(false) };
function toMenu() { state = 'menu'; $('pause').hidden = true; $('end').hidden = true; $('menu').hidden = false; $('pauseBtn').hidden = true; newRound(); playMusic('menu') }
$('toMenu').onclick = toMenu; $('endMenu').onclick = toMenu; $('again').onclick = go;
document.addEventListener('visibilitychange', () => { if (document.hidden && (state === 'fight' || state === 'count')) $('pauseBtn').onclick(); if (AC) { try { document.hidden ? AC.suspend() : AC.resume() } catch (e) { } } });

/* ---------- 첫 화면 → 오프닝 → 메뉴 ---------- */
const GODS = CFGG.gods || [];
let introT = 0, introFx = {}, godSt = [], bolts = [], dust = [], hand = { y: -400, open: 0, a: 0 };
loadMusic();
nextMap(); mapIdx = 0; MAP = MAPS[0]; plats = MAP.platforms; LK = MAP.look; bgCache = null;
let tapping = false;
$('tap').addEventListener('click', async e => {
  e.preventDefault(); if (tapping) return; tapping = true; audioInit(); goFullscreen();
  $('tapMsg').textContent = TX.loading;
  try { await Promise.race([MUS.ready, new Promise(r => setTimeout(r, 4000))]) } catch (_) { }
  $('tap').hidden = true; if (IN.enabled) startIntro(); else toMenuFirst();
});
function toMenuFirst() { state = 'menu'; $('menu').hidden = false; newRound(); playMusic('menu') }
function startIntro() {
  state = 'intro'; introT = 0; introFx = {}; mapIdx = 0; MAP = MAPS[0]; plats = MAP.platforms; LK = MAP.look; bgCache = null;
  const w = IN.weapons || ['sword', 'sword'];
  P1 = mkF(MAP.spawn[0], T.players[0].color, WEAP[w[0]] ? w[0] : WK[0], 1); P2 = mkF(MAP.spawn[1], T.players[1].color, WEAP[w[1]] ? w[1] : WK[0], -1);
  for (const f of [P1, P2]) { f.hidden = true; f.y = -900; pose(f, true) }
  projs = []; parts = []; texts = []; rings = []; streaks = []; ghosts = []; bolts = []; dust = [];
  godSt = GODS.map(() => ({ open: 0, openT: 0, glow: 0, laugh: 0 })); hand = { y: -160, open: 0, a: 0 };
  cam.x = 0; cam.y = -200; cam.z = .95; cam.zp = 0; $('skipHint').hidden = IN.skippable === false;
  playMusic('opening');
}
function endIntro() {
  if (state !== 'intro') return;
  $('introTitle').hidden = true; $('introTitle').classList.remove('out'); $('skipHint').hidden = true;
  for (const f of [P1, P2]) { f.hidden = false; f.glowFall = false }
  bolts = []; dust = []; flashA = 0; toMenuFirst();
}
const lerp = (a, b, k) => a + (b - a) * k, ease = k => k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k);
function boltPath(x1, y1, x2, y2) {
  let pts = [[x1, y1], [x2, y2]];
  for (let g = 0; g < 5; g++) { const n = [pts[0]]; for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i], l = Math.hypot(bx - ax, by - ay); n.push([(ax + bx) / 2 + (Math.random() - .5) * l * .35, (ay + by) / 2 + (Math.random() - .5) * l * .12]); n.push(pts[i]) } pts = n }
  return pts;
}
// 오프닝 각본 (실제 시간 기준이라 음악 박자와 맞음)
function introTimeline() {
  const t = introT, gy = plats[0].y;
  if (!MUS.cur && MUS.buf.opening && t < IN.end - 1) playMusic('opening', t);
  (IN.eyes || []).forEach((et, i) => {
    if (t >= et && !introFx['e' + i] && godSt[i]) {
      introFx['e' + i] = 1; godSt[i].openT = 1; const g = GODS[i];
      for (const d of [-1, 1]) burst(g.x + d * 44 * g.size, g.y - 18 * g.size, g.eye, 14, 6);
      flashA = Math.max(flashA, .18); addShake(4);
    }
  });
  // 태양신의 손: 내려와서 → 펼쳐서 떨어뜨리고 → 올라감
  hand.y = t < IN.drop - .45 ? -160 : t < IN.drop + .5 ? lerp(-160, 40, ease((t - (IN.drop - .45)) / .4)) : lerp(40, -160, ease((t - IN.drop - .5) / .6));
  hand.open = ease((t - IN.drop) / .2);
  if (t >= IN.drop && !introFx.drop) {
    introFx.drop = 1;
    [[P1, IN.land1, 0], [P2, IN.land2, 1]].forEach(([f, landT, i]) => {
      const sx = i ? 34 : -34, sy = 95, tx = MAP.spawn[i], ty = gy - HIP, n = Math.max(10, (landT - IN.drop) * 60);
      f.hidden = false; f.glowFall = true; f.x = sx; f.y = sy; f.vx = (tx - sx) / n; f.vy = (ty - sy) / n; f.gnd = false; f.dashT = 99; f.ang = i ? .5 : -.5; f.angV = (i ? -1 : 1) * .02; pose(f, true);
    });
    burst(0, 90, '#fff4c2', 30, 9); flashA = .35;
  }
  if (t >= IN.clash && !introFx.clash) {
    introFx.clash = 1; const mx = 0, my = gy - HIP - 58;
    P1.x = -52; P2.x = 52; P1.aim = -.55; P2.aim = Math.PI + .55; P1.aimV = P2.aimV = 0;
    burst(mx, my, T.accent, 50, 14); burst(mx, my, '#fff', 30, 18);
    for (let i = 0; i < 12; i++) streaks.push({ x: mx, y: my, a: i * Math.PI / 6 + .2, len: 90, life: .35, c: i % 2 ? '#fff' : T.accent, move: 0, star: 1 });
    rings.push({ x: mx, y: my, r: 8, vr: 18, life: .6, max: .6, c: T.accent, w: 10, flat: 1 }, { x: mx, y: gy, r: 10, vr: 16, life: .5, max: .5, c: '#fff', w: 8, flat: .25 });
    texts.push({ x: mx, y: my - 50, t: TX.clash, life: 1, c: T.accent, big: true });
    const sg = GODS.findIndex(g => g.type === 'storm'), tg = GODS.findIndex(g => g.type === 'trick');
    if (sg >= 0) bolts.push({ x1: GODS[sg].x + 40, y1: GODS[sg].y + 60, x2: -150, y2: gy, life: .5, c: GODS[sg].eye });
    if (tg >= 0) bolts.push({ x1: GODS[tg].x - 40, y1: GODS[tg].y + 60, x2: 160, y2: gy, life: .5, c: GODS[tg].eye });
    bolts.push({ x1: 0, y1: -520, x2: mx, y2: my - 10, life: .45, c: '#fff6c8' });
    for (const b of bolts) { burst(b.x2, b.y2, b.c, 18, 9); rings.push({ x: b.x2, y: b.y2, r: 6, vr: 10, life: .4, max: .4, c: b.c, w: 6, flat: .3 }) }
    godSt.forEach(s => s.glow = 1);
    flashA = .9; shake = 16; hitstop = .3; cam.zp = .2;
    for (const [f, d] of [[P1, -1], [P2, 1]]) { f.vx = d * 9; f.vy = -7; f.gnd = false; f.angV = d * .12; f.parryT = .4; f.aimV = d * .3 }
  }
  if (t >= IN.title && !introFx.title) {
    introFx.title = 1; $('introTitle').hidden = false; flashA = .6; shake = 10; cam.zp = .06;
    godSt.forEach(s => s.laugh = 1);
    for (let i = 0; i < 80; i++) dust.push({ x: (Math.random() - .5) * 1600, y: -500 + Math.random() * 900, vx: (Math.random() - .5) * 2, vy: .4 + Math.random() * 1.2, l: 2 + Math.random() * 3, s: 2 + Math.random() * 3.5, ph: Math.random() * 6 });
  }
  if (t >= IN.end - .5 && !introFx.out) { introFx.out = 1; $('introTitle').classList.add('out') }
  if (t >= IN.end) endIntro();
}
function introStep(dt) {
  const t = introT;
  godSt.forEach(s => { s.open = lerp(s.open, s.openT, .25); s.glow = Math.max(t > IN.title ? .55 : .2 * s.open, s.glow * .985) });
  for (const f of [P1, P2]) {
    if (f.hidden) continue;
    const i = f === P1 ? 0 : 1, dir = i ? -1 : 1;
    if (f.glowFall) {
      if (Math.random() < .6) streaks.push({ x: f.B.pel.x + (Math.random() - .5) * 20, y: f.B.pel.y - 30 + (Math.random() - .5) * 30, a: Math.atan2(f.vy, f.vx), len: 40 + Math.random() * 40, life: .25, c: f.color });
      if (f.gnd) {
        f.glowFall = false; f.dashT = 0; f.vx = 0;
        rings.push({ x: f.x, y: f.groundY, r: 12, vr: 14, life: .45, max: .45, c: '#fff', w: 9, flat: .28 }, { x: f.x, y: f.groundY - 40, r: 10, vr: 9, life: .35, max: .35, c: f.color, w: 6, flat: 1 });
        burst(f.x, f.groundY, LK.dust, 26, 7); burst(f.x, f.groundY - 30, f.color, 14, 5); shake = 11; flashA = Math.max(flashA, .25); cam.zp = .05;
      }
    }
    if (t > IN.land2 + .1 && t < IN.clash) {
      const run = t > IN.clash - 1.05, k = Math.min(1, (t - (IN.clash - .3)) / .3);
      f.joy.x = run ? dir : dir * .15; f.joy.y = run ? -.25 : -.2;
      if (k > 0) { const target = i ? Math.PI + .55 : -.55; f.aim = lerp(f.aim, target, .25); f.x = lerp(f.x, dir * -52, .12 * k) }
    } else { f.joy.x = 0; f.joy.y = 0 }
    fighterStep(f, dt);
  }
  // 금빛 가루
  if (Math.random() < .5) dust.push({ x: cam.x + (Math.random() - .5) * 1500, y: cam.y - 450, vx: (Math.random() - .5) * .6, vy: .5 + Math.random(), l: 3 + Math.random() * 2, s: 1.5 + Math.random() * 2.5, ph: Math.random() * 6 });
  for (const d of dust) { d.x += d.vx + Math.sin(time * 2 + d.ph) * .3; d.y += d.vy; d.l -= dt } dust = dust.filter(d => d.l > 0);
  for (const b of bolts) b.life -= dt; bolts = bolts.filter(b => b.life > 0);
  for (const p of parts) { p.x += p.vx; p.y += p.vy; p.vy += .25; p.l -= dt } parts = parts.filter(p => p.l > 0);
  for (const r of rings) { r.r += r.vr; r.vr *= .9; r.life -= dt } rings = rings.filter(r => r.life > 0);
  for (const s of streaks) { if (s.move) { s.x += Math.cos(s.a) * s.move; s.y += Math.sin(s.a) * s.move } s.life -= dt } streaks = streaks.filter(s => s.life > 0);
  for (const g of ghosts) g.life -= dt; ghosts = ghosts.filter(g => g.life > 0);
  for (const tx of texts) { tx.y -= 1.1; tx.life -= dt } texts = texts.filter(tx => tx.life > 0);
  cam.kx *= .82; cam.ky *= .82; cam.zp *= .9; flashA *= .9; shake *= .9;
  // 카메라: 신들 → 떨어지는 졸라맨 따라 내려옴 → 결투 → 제목 때 다시 신들까지 보이게
  let ty, tz;
  if (t < IN.drop) { ty = -200; tz = .95 }
  else if (t < IN.land2) { const k = ease((t - IN.drop) / (IN.land2 - IN.drop)); ty = lerp(-200, 300, k); tz = lerp(.95, .74, k) }
  else if (t < IN.title) { ty = lerp(300, 185, ease((t - IN.land2) / .6)); tz = lerp(.74, .7, ease((t - IN.land2) / .6)) }
  else { ty = 70; tz = .66 }
  cam.x = 0; cam.y = lerp(cam.y, ty, t < IN.land2 && t > IN.drop ? .2 : .05); cam.z = lerp(cam.z, tz, .05);
}

/* ---------- 오프닝 그리기: 하늘 · 빛줄기 · 신 · 손 · 번개 ---------- */
function drawHeavens() {
  const h = IN.heaven || ['#1a0f3d', '#4b2a7a'], g = ctx.createLinearGradient(0, -1300, 0, 260);
  g.addColorStop(0, h[0]); g.addColorStop(.55, h[1]); g.addColorStop(1, 'rgba(75,42,122,0)');
  ctx.fillStyle = g; ctx.fillRect(-2500, -1300, 5000, 1560);
  const sun = GODS.find(x => x.type === 'sun') || { x: 0, y: -300 }, k = introT > IN.title ? 1 : .55 + .1 * Math.sin(time * 3);
  ctx.save(); ctx.translate(sun.x, sun.y); ctx.rotate(time * .12);
  for (let i = 0; i < 18; i++) {
    ctx.rotate(TAU / 18); const rg = ctx.createLinearGradient(0, 0, 0, -1500);
    rg.addColorStop(0, `rgba(255,232,160,${.32 * k})`); rg.addColorStop(1, 'rgba(255,232,160,0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-70, -1500); ctx.lineTo(70, -1500); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // 별
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 70; i++) { const x = ((i * 397) % 2600) - 1300, y = -1250 + ((i * 173) % 900), tw = .4 + .6 * Math.abs(Math.sin(time * 2 + i)); ctx.globalAlpha = tw * .8; ctx.fillRect(x, y, 3, 3) }
  ctx.globalAlpha = 1;
  GODS.forEach((g, i) => drawGod(g, godSt[i] || { open: 1, glow: 0, laugh: 0 }));
  drawHand();
  // 신들 앞을 가리는 구름 띠
  for (let i = -16; i <= 16; i++) {
    const x = i * 85 + Math.sin(time * .4 + i) * 6, y = -70 + Math.sin(i * 1.3) * 16;
    ctx.fillStyle = 'rgba(205,190,240,.92)'; ctx.beginPath(); ctx.arc(x, y + 22, 66, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,250,242,.97)'; ctx.beginPath(); ctx.arc(x, y, 62, 0, TAU); ctx.fill();
  }
}
function drawGod(g, st) {
  ctx.save(); ctx.translate(g.x, g.y + Math.sin(time * .9 + g.x) * 6); ctx.scale(g.size, g.size);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const au = ctx.createRadialGradient(0, 0, 60, 0, 0, 300); au.addColorStop(0, `rgba(255,245,220,${.18 + .4 * st.glow})`); au.addColorStop(1, 'rgba(255,245,220,0)');
  ctx.fillStyle = au; ctx.fillRect(-300, -300, 600, 600);
  ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.fillStyle = g.hair;
  if (g.type === 'sun') {
    ctx.save(); ctx.rotate(time * .25);
    for (let i = 0; i < 16; i++) { ctx.rotate(TAU / 16); ctx.beginPath(); ctx.moveTo(-20, -112); ctx.lineTo(0, -190 - (i % 2) * 34); ctx.lineTo(20, -112); ctx.closePath(); ctx.fill(); ctx.stroke() }
    ctx.restore();
  } else if (g.type === 'storm') {
    for (const [x, y, r] of [[-98, -60, 46], [-66, -112, 50], [0, -132, 56], [66, -112, 50], [98, -60, 46], [-118, 0, 38], [118, 0, 38]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.stroke() }
    if (st.glow > .3) { ctx.strokeStyle = g.eye; ctx.lineWidth = 3; for (let i = 0; i < 3; i++) { const p = boltPath(-120 + i * 110, -150, -100 + i * 110 + (Math.random() - .5) * 60, -60); ctx.beginPath(); p.forEach(([x, y], j) => j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke() } ctx.strokeStyle = INK; ctx.lineWidth = 6 }
  } else {
    for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(d * 50, -96); ctx.quadraticCurveTo(d * 160, -140, d * 125, -238); ctx.quadraticCurveTo(d * 118, -150, d * 22, -114); ctx.closePath(); ctx.fill(); ctx.stroke() }
  }
  const hg = ctx.createLinearGradient(0, -122, 0, 122); hg.addColorStop(0, g.skin[0]); hg.addColorStop(1, g.skin[1]);
  ctx.fillStyle = hg; ctx.beginPath(); ctx.ellipse(0, 0, 105, 122, 0, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.ellipse(-30, -60, 45, 28, -.4, 0, TAU); ctx.fill();
  if (g.type === 'storm') { ctx.fillStyle = g.hair; ctx.beginPath(); ctx.moveTo(-92, 36); ctx.quadraticCurveTo(-86, 150, -24, 178); ctx.quadraticCurveTo(0, 158, 24, 182); ctx.quadraticCurveTo(86, 150, 92, 36); ctx.quadraticCurveTo(0, 92, -92, 36); ctx.fill(); ctx.stroke() }
  // 눈썹
  ctx.lineWidth = 11; const tr = g.type === 'trick';
  for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(d * 72, tr && d > 0 ? -60 : -40); ctx.lineTo(d * 18, tr && d > 0 ? -44 : -54); ctx.stroke() }
  // 눈 (빛남)
  const op = st.open;
  for (const d of [-1, 1]) {
    const ex = d * 44, ey = -16;
    if (op < .06) { ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(ex - 24, ey); ctx.quadraticCurveTo(ex, ey + 9, ex + 24, ey); ctx.stroke(); continue }
    ctx.save(); ctx.shadowColor = g.eye; ctx.shadowBlur = 25 + 45 * st.glow; ctx.fillStyle = g.eye;
    ctx.beginPath(); ctx.ellipse(ex, ey, 27, 14 * op + 1, 0, 0, TAU); ctx.fill(); ctx.restore();
    ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(ex, ey, 27, 14 * op + 1, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(ex - Math.sign(g.x) * 7, ey + 4 * op, 6.5 * op, 0, TAU); ctx.fill();
  }
  ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(2, -4); ctx.lineTo(-10, 30); ctx.lineTo(7, 33); ctx.stroke();
  // 입: 평소 비웃는 미소, 제목 때 껄껄 웃음
  const mo = st.laugh * (.55 + .45 * Math.abs(Math.sin(time * 13 + g.x)));
  ctx.lineWidth = 6;
  if (mo < .05) { ctx.beginPath(); ctx.moveTo(-46, 58); ctx.quadraticCurveTo(0, tr ? 86 : 76, 46, tr ? 46 : 56); ctx.stroke() }
  else {
    ctx.save(); ctx.beginPath(); ctx.moveTo(-48, 56); ctx.quadraticCurveTo(0, 66, 48, 52); ctx.quadraticCurveTo(0, 66 + 70 * mo, -48, 56); ctx.closePath();
    ctx.fillStyle = '#2a0f22'; ctx.fill(); ctx.clip(); ctx.fillStyle = '#fff'; ctx.fillRect(-50, 50, 100, 14); ctx.fillStyle = '#e0566e'; ctx.beginPath(); ctx.ellipse(0, 70 + 52 * mo, 26, 16, 0, 0, TAU); ctx.fill(); ctx.restore();
    ctx.beginPath(); ctx.moveTo(-48, 56); ctx.quadraticCurveTo(0, 66, 48, 52); ctx.quadraticCurveTo(0, 66 + 70 * mo, -48, 56); ctx.closePath(); ctx.stroke();
  }
  ctx.restore();
}
function drawHand() {
  if (hand.y < -140) return;
  const sun = GODS.find(x => x.type === 'sun'), sk = sun ? sun.skin : ['#ffd76a', '#e39a2d'], y = hand.y, o = hand.open;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 6;
  const gr = ctx.createLinearGradient(0, y - 300, 0, y + 60); gr.addColorStop(0, sk[1]); gr.addColorStop(1, sk[0]); ctx.fillStyle = gr;
  ctx.beginPath(); ctx.moveTo(-40, y - 170); ctx.lineTo(-48, y - 20); ctx.lineTo(48, y - 20); ctx.lineTo(40, y - 170); ctx.fill(); ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const fx = -42 + i * 28, ang = (i - 1.5) * (.12 + .5 * o), len = 54 - Math.abs(i - 1.5) * 6;
    ctx.save(); ctx.translate(fx, y + 18); ctx.rotate(ang + (1 - o) * (i < 2 ? .5 : -.5)); ctx.beginPath(); ctx.roundRect(-12, -6, 24, len, 12); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  ctx.beginPath(); ctx.ellipse(0, y, 62, 42, 0, 0, TAU); ctx.fill(); ctx.stroke();
  if (introT < IN.drop) for (const [d, c] of [[-1, T.players[0].color], [1, T.players[1].color]]) { const gx = d * 30, gyy = y + 52; const rg = ctx.createRadialGradient(gx, gyy, 2, gx, gyy, 34); rg.addColorStop(0, '#fff'); rg.addColorStop(.35, c); rg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(gx, gyy, 34, 0, TAU); ctx.fill() }
  ctx.restore();
}
function drawIntroFx() {
  for (const f of [P1, P2]) if (f && f.glowFall) { const p = f.B.pel, rg = ctx.createRadialGradient(p.x, p.y - 30, 5, p.x, p.y - 30, 90); rg.addColorStop(0, 'rgba(255,255,255,.75)'); rg.addColorStop(.4, f.color); rg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.globalAlpha = .55; ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(p.x, p.y - 30, 90, 0, TAU); ctx.fill(); ctx.globalAlpha = 1 }
  for (const b of bolts) {
    const p = boltPath(b.x1, b.y1, b.x2, b.y2), a = Math.min(1, b.life * 4) * (Math.random() < .25 ? .4 : 1);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const [w, c, al] of [[22, b.c, .25], [9, b.c, .7], [4, '#fff', 1]]) { ctx.globalAlpha = a * al; ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); p.forEach(([x, y], j) => j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke() }
  }
  for (const d of dust) { ctx.globalAlpha = Math.min(1, d.l) * (.5 + .5 * Math.abs(Math.sin(time * 5 + d.ph))); ctx.fillStyle = '#ffe9a3'; ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(Math.PI / 4); ctx.fillRect(-d.s / 2, -d.s / 2, d.s, d.s); ctx.restore() }
  ctx.globalAlpha = 1;
}
let last = 0, acc = 0;
function frame(ts) {
  const dt = Math.min(.05, (ts - last) / 1000 || 0); last = ts;
  if (state === 'intro' && !portrait()) { introT += dt; introTimeline() }
  if (state !== 'pause' && state !== 'end' && state !== 'tap' && !portrait() && P1) {
    let sc = slowT > 0 ? .35 : 1; slowT -= dt; if (hitstop > 0) { hitstop -= dt; sc = .05 }
    acc += dt * sc; let n = 0; while (acc >= 1 / 60 && n < 6) { step(1 / 60); acc -= 1 / 60; n++ } if (n >= 6) acc = 0;
  }
  draw(); requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__g = { get P1() { return P1 }, get P2() { return P2 }, get state() { return state }, get music() { return Object.keys(MUS.buf).join(',') + ' | ' + (MUS.cur ? MUS.cur.k : '-') + ' | ' + (AC ? AC.state : 'noAC') }, step };
}
