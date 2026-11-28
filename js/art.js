'use strict';
// ───────── 그림 (모두 캔버스로 직접 그린다) ─────────
const OUTLINE = '#2b2320';
const TEXT_FONT = '"Segoe UI","Malgun Gothic",sans-serif';

function blob(ctx, x, y, rx, ry, wob, seed) {
  // 울퉁불퉁한 바위 덩어리
  const n = 9;
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2, k = 1 + wob * Math.sin(seed * 12.9 + i * 2.3) * 0.5 + wob * Math.cos(seed * 7.1 + i * 1.7) * 0.5;
    const px = x + Math.cos(a) * rx * k, py = y + Math.sin(a) * ry * k;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}
function rockFill(ctx, x, y, r, light, dark) {
  const g = ctx.createLinearGradient(x - r, y - r, x + r * 0.6, y + r);
  g.addColorStop(0, light); g.addColorStop(1, dark);
  return g;
}

// 홀드 하나. (x, y)가 손이 닿는 지점.
function drawHold(ctx, type, x, y, wet, seed) {
  seed = seed || 1;
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineWidth = 2; ctx.strokeStyle = OUTLINE;
  // 그림자
  ctx.fillStyle = 'rgba(30,20,10,.28)';
  ctx.beginPath(); ctx.ellipse(x + 3, y + (type === 'edge' ? 7 : 12), type === 'ledge' ? 25 : type === 'horn' ? 18 : type === 'sloper' ? 22 : type === 'round' ? 9 : 14, type === 'round' ? 3 : 5, 0, 0, 7); ctx.fill();

  if (type === 'ledge') {
    // 저그: 손이 통째로 들어가는 깊은 홈이 있는 큼직한 바위
    ctx.beginPath();
    ctx.moveTo(x - 25, y - 10); ctx.quadraticCurveTo(x - 28, y + 13, x - 15, y + 16); ctx.lineTo(x + 15, y + 16);
    ctx.quadraticCurveTo(x + 28, y + 13, x + 25, y - 10); ctx.quadraticCurveTo(x + 19, y - 16, x + 14, y - 8);
    ctx.quadraticCurveTo(x, y + 1, x - 14, y - 8); ctx.quadraticCurveTo(x - 19, y - 16, x - 25, y - 10); ctx.closePath();
    ctx.fillStyle = rockFill(ctx, x, y, 26, '#f0e4cb', '#a8946f'); ctx.fill(); ctx.lineWidth = 2.4; ctx.stroke();
    // 깊은 홈
    ctx.beginPath(); ctx.moveTo(x - 14, y - 8); ctx.quadraticCurveTo(x, y + 1, x + 14, y - 8); ctx.quadraticCurveTo(x, y + 13, x - 14, y - 8); ctx.closePath();
    ctx.fillStyle = '#33271f'; ctx.fill();
    // 두툼한 입술
    ctx.beginPath(); ctx.moveTo(x - 15, y + 3); ctx.quadraticCurveTo(x, y + 13, x + 15, y + 3);
    ctx.strokeStyle = 'rgba(255,250,235,.85)'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x - 20, y - 7, 3.2, 2.2, -0.6, 0, 7); ctx.ellipse(x + 20, y - 7, 3.2, 2.2, 0.6, 0, 7); ctx.fillStyle = 'rgba(255,250,235,.7)'; ctx.fill();
  } else if (type === 'knob' || type === 'crack') {
    // 핀치: 양옆을 집어 쥐는, 허리가 잘록한 세로 바위
    ctx.beginPath();
    ctx.moveTo(x - 9, y - 14); ctx.quadraticCurveTo(x, y - 21, x + 9, y - 14);
    ctx.quadraticCurveTo(x + 3, y - 1, x + 11, y + 11); ctx.quadraticCurveTo(x, y + 19, x - 11, y + 11);
    ctx.quadraticCurveTo(x - 3, y - 1, x - 9, y - 14); ctx.closePath();
    ctx.fillStyle = rockFill(ctx, x, y, 15, '#dccdb3', '#857460'); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x - 3, y - 11, 4, 2.4, -0.3, 0, 7); ctx.fillStyle = 'rgba(255,250,235,.6)'; ctx.fill();
    ctx.strokeStyle = 'rgba(50,36,24,.5)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 4.5, y - 5); ctx.quadraticCurveTo(x - 2.5, y - 1, x - 4.5, y + 4); ctx.moveTo(x + 4.5, y - 5); ctx.quadraticCurveTo(x + 2.5, y - 1, x + 4.5, y + 4); ctx.stroke();
    ctx.strokeStyle = OUTLINE;
    if (type === 'crack') {
      ctx.strokeStyle = '#1e1612'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(x - 3, y - 12); ctx.lineTo(x + 2, y - 5); ctx.lineTo(x - 3, y + 1); ctx.lineTo(x + 3, y + 6); ctx.lineTo(x, y + 11); ctx.stroke();
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(x + 2, y - 5); ctx.lineTo(x + 9, y - 7); ctx.moveTo(x - 3, y + 1); ctx.lineTo(x - 10, y + 3); ctx.stroke();
      ctx.fillStyle = '#6d5f50';
      ctx.beginPath(); ctx.arc(x - 12, y + 15, 1.8, 0, 7); ctx.arc(x + 8, y + 17, 1.4, 0, 7); ctx.fill();
    }
  } else if (type === 'horn') {
    // 혼: 뿔처럼 솟아 손으로 감아 쥐는 큼직한 바위
    ctx.beginPath();
    // 밑동은 굵고 위로 갈수록 가늘어지며 한쪽으로 휘는 뾰족한 뿔
    ctx.beginPath();
    ctx.moveTo(x - 17, y + 15); ctx.bezierCurveTo(x - 20, y - 4, x - 8, y - 20, x + 13, y - 31);
    ctx.bezierCurveTo(x + 4, y - 16, x + 12, y - 2, x + 15, y + 15);
    ctx.quadraticCurveTo(x - 1, y + 20, x - 17, y + 15); ctx.closePath();
    ctx.fillStyle = rockFill(ctx, x, y - 6, 26, '#f6ecd6', '#a8946f'); ctx.fill(); ctx.lineWidth = 2.4; ctx.stroke();
    // 뿔의 마디
    ctx.strokeStyle = 'rgba(70,50,30,.5)'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 16, y + 6); ctx.quadraticCurveTo(x - 1, y + 11, x + 13, y + 6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 13, y - 4); ctx.quadraticCurveTo(x - 1, y, x + 10, y - 5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 7, y - 14); ctx.quadraticCurveTo(x, y - 11, x + 6, y - 15); ctx.stroke();
    // 빛
    ctx.beginPath(); ctx.moveTo(x - 12, y + 9); ctx.bezierCurveTo(x - 14, y - 4, x - 6, y - 16, x + 5, y - 24);
    ctx.strokeStyle = 'rgba(255,252,240,.8)'; ctx.lineWidth = 2.6; ctx.stroke();
  } else if (type === 'sloper') {
    // 슬로퍼: 잡을 데 없이 매끈하고 납작한 둥근 바위
    ctx.beginPath(); ctx.moveTo(x - 23, y + 8); ctx.quadraticCurveTo(x - 20, y - 9, x, y - 9); ctx.quadraticCurveTo(x + 20, y - 9, x + 23, y + 8); ctx.closePath();
    const sg = ctx.createLinearGradient(0, y - 9, 0, y + 8);
    sg.addColorStop(0, '#ece6dc'); sg.addColorStop(1, '#a39a8d');
    ctx.fillStyle = sg; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x - 7, y - 4, 8, 2.2, -0.15, 0, 7); ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fill();
    ctx.strokeStyle = 'rgba(60,45,30,.35)'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';   // 미끄러진 자국
    for (const dx of [-9, 2, 12]) { ctx.beginPath(); ctx.moveTo(x + dx, y + 11); ctx.lineTo(x + dx, y + 16); ctx.stroke(); }
  } else if (type === 'edge') {
    ctx.beginPath();
    ctx.moveTo(x - 17, y - 1); ctx.quadraticCurveTo(x, y - 6, x + 17, y - 1); ctx.lineTo(x + 13, y + 4); ctx.lineTo(x - 13, y + 4); ctx.closePath();
    ctx.fillStyle = rockFill(ctx, x, y, 14, '#cfc0a8', '#7b6a57'); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 13, y - 1.5); ctx.quadraticCurveTo(x, y - 5, x + 13, y - 1.5); ctx.strokeStyle = 'rgba(255,250,235,.7)'; ctx.lineWidth = 1.6; ctx.stroke();
  } else if (type === 'round') {
    // 포켓: 손가락 두 개만 들어가는 작은 구멍
    ctx.beginPath(); ctx.ellipse(x, y + 1, 10, 8, 0, 0, 7);
    ctx.fillStyle = rockFill(ctx, x, y, 10, '#bfb09a', '#8a7a67'); ctx.fill(); ctx.lineWidth = 1.6; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x, y + 1, 5.5, 4.2, 0, 0, 7); ctx.fillStyle = '#17110e'; ctx.fill();
    ctx.beginPath(); ctx.arc(x, y + 1, 7.5, 0.25 * Math.PI, 0.75 * Math.PI); ctx.strokeStyle = 'rgba(255,250,235,.55)'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  if (wet && type !== 'summit') {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(40,110,170,.38)';
    ctx.beginPath(); ctx.ellipse(x, y + 2, type === 'ledge' ? 27 : type === 'round' ? 12 : 20, type === 'round' ? 10 : 17, 0, 0, 7); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(190,230,255,.9)';
    ctx.beginPath(); ctx.ellipse(x + 4, y - 3, 4, 1.6, -0.3, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 8, y + 13); ctx.quadraticCurveTo(x - 11, y + 19, x - 8, y + 21); ctx.quadraticCurveTo(x - 5, y + 19, x - 8, y + 13); ctx.fill();
  }
  ctx.restore();
}

// 클라이머. (x, y)는 손이 잡은 지점이고 몸은 그 아래로 매달린다.
// o.reach = [dx, dy]: 다음 홀드로 뻗는 손, o.crouch = 0~1: 뛰기 전에 웅크린 정도
function drawClimber(ctx, x, y, C, o) {
  o = o || {};
  const t = o.t || 0, pump = o.pump || 0, mood = o.mood || 'idle', s = o.scale || 1, crouch = o.crouch || 0;
  const fall = mood === 'fall', happy = mood === 'happy', fly = mood === 'fly';
  ctx.save();
  ctx.translate(x, y); ctx.scale(s, s);
  ctx.lineJoin = ctx.lineCap = 'round';
  const SKIN = C.skin || '#f0c39c', HAIR = C.hair || '#2a1d16', SHORTS = '#2f3a52', SHADE = 'rgba(120,60,30,.45)';
  const W = C.build, tired = Math.max(0, pump - 0.55) / 0.45;
  const tremble = pump > 0.7 && !fall ? Math.sin(t * 38) * (pump - 0.7) * 4 : 0;
  const bx = tremble + (fall || fly ? 0 : Math.sin(t * 2.1) * 1.3);
  const by = fall || fly ? 0 : crouch * 13 + tired * 7 + Math.sin(t * 2.1 + 1) * 0.8;   // 지치면 팔이 펴지며 몸이 처진다
  const kick = fall ? Math.sin(t * 22) * 7 : 0;
  const joint = (ax, ay, hx, hy, len, dir) => {
    const dx = hx - ax, dy = hy - ay, d = Math.hypot(dx, dy) || 1, h = Math.sqrt(Math.max(0, len * len - d * d / 4));
    return [(ax + hx) / 2 - dy / d * h * dir, (ay + hy) / 2 + dx / d * h * dir];
  };
  // 두 마디로 된 팔다리: 윤곽을 먼저 한 번에 긋고 그 위에 색을 올린다
  const limb = (ax, ay, hx, hy, len, dir, w1, w2, c1, c2, jx) => {
    const j = joint(ax, ay, hx, hy, len, dir); j[0] += jx || 0;
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = Math.max(w1, w2) + 3.2;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(j[0], j[1]); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.strokeStyle = c1; ctx.lineWidth = w1; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(j[0], j[1]); ctx.stroke();
    ctx.strokeStyle = c2; ctx.lineWidth = w2; ctx.beginPath(); ctx.moveTo(j[0], j[1]); ctx.lineTo(hx, hy); ctx.stroke();
  };
  const sy0 = 34 + by, hy0 = 62 + by, wW = W * 0.66;

  // 다리: 무릎을 벌려 벽을 딛는다
  const elvis = pump > 0.85 && !fall && !happy && !fly ? Math.sin(t * 46) * 3.5 : 0;   // 엘비스 레그
  const feet = fall ? [[bx - 10 + kick, 100], [bx + 9 - kick, 96]] : fly ? [[bx - 6, 104], [bx + 7, 100]] : [[-13, 99], [12, 93]];
  feet.forEach(([fx, fy], i) => {
    const hipX = bx + (i ? wW * 0.6 : -wW * 0.6);
    limb(hipX, hy0 + 2, fx, fy, 21, i ? -1 : 1, 9, 6.2, SHORTS, SKIN, i ? elvis : 0);
    ctx.save(); ctx.translate(fx + (i ? 2 : -2), fy + 2); ctx.rotate(i ? 0.35 : -0.35);
    ctx.beginPath(); ctx.ellipse(0, 0, 7, 3.9, 0, 0, 7); ctx.fillStyle = '#e8b72e'; ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-6, 2.2); ctx.lineTo(6, 2.2); ctx.strokeStyle = '#3a2c14'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.restore();
  });
  // 초크백
  ctx.beginPath(); ctx.roundRect(bx - wW - 8, hy0 - 6, 9, 12, 3); ctx.fillStyle = '#d8cfbd'; ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(bx - wW - 3.5, hy0 - 6, 3.4, 1.6, 0, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
  // 목
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 8.2; ctx.beginPath(); ctx.moveTo(bx, 26 + by); ctx.lineTo(bx, sy0); ctx.stroke();
  ctx.strokeStyle = SKIN; ctx.lineWidth = 5; ctx.stroke();
  // 몸통: 어깨가 넓고 허리로 갈수록 좁아지는 민소매
  ctx.beginPath();
  ctx.moveTo(bx - W, sy0 + 2);
  ctx.quadraticCurveTo(bx - W * 0.5, sy0 - 4, bx, sy0 - 2); ctx.quadraticCurveTo(bx + W * 0.5, sy0 - 4, bx + W, sy0 + 2);
  ctx.quadraticCurveTo(bx + W * 0.95, sy0 + 15, bx + wW, hy0 - 3); ctx.lineTo(bx + wW, hy0); ctx.lineTo(bx - wW, hy0); ctx.lineTo(bx - wW, hy0 - 3);
  ctx.quadraticCurveTo(bx - W * 0.95, sy0 + 15, bx - W, sy0 + 2); ctx.closePath();
  ctx.fillStyle = C.color; ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(bx + W * 0.45, sy0 + 4); ctx.quadraticCurveTo(bx + W * 0.62, sy0 + 15, bx + wW * 0.7, hy0 - 2); ctx.strokeStyle = C.dark; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.beginPath(); ctx.arc(bx, sy0 - 2.5, 4.6, 0.1, Math.PI - 0.1); ctx.closePath(); ctx.fillStyle = SKIN; ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.5; ctx.stroke();
  // 반바지
  ctx.beginPath(); ctx.roundRect(bx - wW - 1, hy0 - 3, wW * 2 + 2, 10, 4); ctx.fillStyle = SHORTS; ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.8; ctx.stroke();
  // 팔
  let hands = fall ? [[bx - 21 + kick, by + 6], [bx + 20 - kick, by + 2]] : happy ? [[-8, 0], [bx + W + 11, 12 + Math.sin(t * 9) * 4]] : [[-8, 0], [8, 0]];
  if (o.reach && !fall) { const k = o.reach[0] < 0 ? 0 : 1; hands[k] = [hands[k][0] + o.reach[0], hands[k][1] + o.reach[1]]; }
  hands.forEach(([hx, hy], i) => limb(bx + (i ? W - 1.5 : -W + 1.5), sy0 + 3, hx, hy, 21, i ? 1 : -1, C.arm + 1, C.arm, SKIN, SKIN));

  // 머리
  const hx0 = bx, hy = 18 + by;
  if (C.hairStyle === 'tail') {   // 묶은 머리
    const sw = Math.sin(t * 2.1) * 2 + (fall ? kick : 0);
    ctx.beginPath(); ctx.moveTo(hx0 + 5, hy - 6); ctx.quadraticCurveTo(hx0 + 17 + sw, hy - 2, hx0 + 13 + sw, hy + 12); ctx.quadraticCurveTo(hx0 + 8, hy + 4, hx0 + 5, hy + 1); ctx.closePath();
    ctx.fillStyle = HAIR; ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.8; ctx.stroke();
  }
  ctx.fillStyle = SKIN; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.6;
  for (const e of [-1, 1]) { ctx.beginPath(); ctx.ellipse(hx0 + e * 8.1, hy + 1, 2, 2.8, 0, 0, 7); ctx.fill(); ctx.stroke(); }
  ctx.beginPath(); ctx.ellipse(hx0, hy, 8, 9.3, 0, 0, 7); ctx.fillStyle = SKIN; ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
  if (pump > 0.35) { ctx.globalAlpha = Math.min(0.55, pump - 0.35); ctx.fillStyle = '#ff5a4a'; ctx.beginPath(); ctx.arc(hx0 - 4.6, hy + 3.6, 3, 0, 7); ctx.arc(hx0 + 4.6, hy + 3.6, 3, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
  // 머리카락 / 비니
  const beanie = C.hairStyle === 'beanie';
  ctx.beginPath(); ctx.ellipse(hx0, hy - 0.6, beanie ? 9 : 8.7, beanie ? 10.8 : 10, 0, Math.PI * 1.04, Math.PI * 1.96);
  ctx.quadraticCurveTo(hx0 + (beanie ? 0 : 2.5), hy - (beanie ? 5.5 : 7.5), hx0 - (beanie ? 8.9 : 8.6), hy - 1.9); ctx.closePath();
  ctx.fillStyle = beanie ? C.color : HAIR; ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.stroke();
  if (beanie) {
    ctx.beginPath(); ctx.moveTo(hx0 - 8.6, hy - 2.4); ctx.quadraticCurveTo(hx0, hy - 6, hx0 + 8.6, hy - 2.4); ctx.strokeStyle = C.dark; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.arc(hx0, hy - 11.6, 2.4, 0, 7); ctx.fillStyle = C.dark; ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.5; ctx.stroke();
  } else if (C.hairStyle === 'crop') {   // 머리띠
    ctx.beginPath(); ctx.moveTo(hx0 - 8.4, hy - 3.2); ctx.quadraticCurveTo(hx0, hy - 6.6, hx0 + 8.4, hy - 3.2); ctx.strokeStyle = C.color; ctx.lineWidth = 2.6; ctx.stroke();
  }
  // 얼굴
  const eyeY = hy + 0.8, strain = pump > 0.8 && !fall && !happy;
  ctx.strokeStyle = OUTLINE; ctx.fillStyle = OUTLINE; ctx.lineWidth = 1.5;
  for (const e of [-1, 1]) {
    const ex = hx0 + e * 3.3;
    ctx.beginPath(); ctx.moveTo(ex - e * 1.9, eyeY - (strain ? 2.2 : 3.2)); ctx.lineTo(ex + e * 1.9, eyeY - (strain ? 3.6 : 3.4) + (fall ? -1 : 0)); ctx.stroke();   // 눈썹
    ctx.beginPath();
    if (strain) { ctx.moveTo(ex - e * 1.8, eyeY - 1.2); ctx.lineTo(ex + e * 1.6, eyeY); ctx.lineTo(ex - e * 1.8, eyeY + 1.2); ctx.stroke(); }
    else if (happy) { ctx.arc(ex, eyeY + 0.8, 1.9, Math.PI, 0); ctx.stroke(); }
    else if (fall) { ctx.arc(ex, eyeY, 2.2, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(ex, eyeY, 0.9, 0, 7); ctx.fillStyle = OUTLINE; ctx.fill(); }
    else { ctx.arc(ex, eyeY - 0.3, 1.45, 0, 7); ctx.fill(); }
  }
  ctx.beginPath(); ctx.moveTo(hx0 + 0.3, hy + 1.6); ctx.lineTo(hx0 - 0.7, hy + 3.6); ctx.strokeStyle = SHADE; ctx.lineWidth = 1.3; ctx.stroke();   // 코
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (fall) { ctx.ellipse(hx0, hy + 6, 2, 2.6, 0, 0, 7); ctx.fillStyle = '#7a2a22'; ctx.fill(); }
  else if (happy) ctx.arc(hx0, hy + 4.6, 3, 0.15, Math.PI - 0.15);
  else if (strain) { ctx.moveTo(hx0 - 2.6, hy + 6); ctx.lineTo(hx0 - 0.9, hy + 5.3); ctx.lineTo(hx0 + 0.9, hy + 6); ctx.lineTo(hx0 + 2.6, hy + 5.3); }
  else if (pump > 0.5) { ctx.moveTo(hx0 - 2.2, hy + 5.8); ctx.lineTo(hx0 + 2.2, hy + 5.8); }
  else ctx.arc(hx0, hy + 4.6, 2.2, 0.35, Math.PI - 0.35);
  ctx.stroke();
  if (pump > 0.6 && !happy) { // 땀
    ctx.fillStyle = '#9fdcff';
    const d = (t * 1.6) % 1;
    ctx.beginPath(); ctx.ellipse(hx0 + 11, hy - 2 + d * 13, 1.7, 2.6, 0, 0, 7); ctx.fill();
    if (pump > 0.85) { ctx.beginPath(); ctx.ellipse(hx0 - 12, hy + 2 + ((d + 0.5) % 1) * 13, 1.7, 2.6, 0, 0, 7); ctx.fill(); }
  }
  // 손
  for (const [hx, hyy] of hands) {
    ctx.beginPath(); ctx.ellipse(hx, hyy, 4.2, 3.7, 0, 0, 7); ctx.fillStyle = SKIN; ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.strokeStyle = SHADE; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(hx - 1.4, hyy - 2.8); ctx.lineTo(hx - 1.4, hyy - 0.4); ctx.moveTo(hx + 1.2, hyy - 2.8); ctx.lineTo(hx + 1.2, hyy - 0.4); ctx.stroke();   // 손가락
    if (o.tape) { ctx.fillStyle = '#fff'; ctx.fillRect(hx - 4.2, hyy - 0.6, 8.4, 3.2); ctx.strokeStyle = '#c9c9c9'; ctx.lineWidth = 0.8; ctx.strokeRect(hx - 4.2, hyy - 0.6, 8.4, 3.2); }   // 테이핑
  }
  ctx.restore();
}

// 상어 (옆모습, 코가 오른쪽). 호출 쪽에서 회전시켜 쓴다.
function drawShark(ctx, x, y, rot, scale, open) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot); ctx.scale(scale, scale);
  ctx.lineJoin = 'round'; ctx.strokeStyle = '#1d2a36'; ctx.lineWidth = 2.5;
  // 등지느러미
  ctx.beginPath(); ctx.moveTo(-2, -20); ctx.quadraticCurveTo(-10, -44, -24, -48); ctx.quadraticCurveTo(-20, -30, -30, -16); ctx.closePath();
  ctx.fillStyle = '#5b7186'; ctx.fill(); ctx.stroke();
  // 몸
  ctx.beginPath();
  ctx.moveTo(68, -2); ctx.quadraticCurveTo(34, -30, -30, -15); ctx.lineTo(-56, -5);
  ctx.lineTo(-82, -32); ctx.quadraticCurveTo(-70, -4, -72, 0); ctx.quadraticCurveTo(-70, 8, -80, 24); ctx.lineTo(-56, 7);
  ctx.quadraticCurveTo(-10, 28, 40, 16); ctx.lineTo(50, 12 + open * 10); ctx.lineTo(34, 8 + open * 4); ctx.lineTo(64, 4); ctx.closePath();
  const g = ctx.createLinearGradient(0, -26, 0, 24);
  g.addColorStop(0, '#6f879c'); g.addColorStop(0.55, '#8ea3b5'); g.addColorStop(0.6, '#eef3f6'); g.addColorStop(1, '#dfe7ec');
  ctx.fillStyle = g; ctx.fill(); ctx.stroke();
  // 입
  ctx.beginPath(); ctx.moveTo(64, 4); ctx.lineTo(34, 8 + open * 4); ctx.lineTo(50, 12 + open * 10); ctx.closePath(); ctx.fillStyle = '#8f2430'; ctx.fill();
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 4; i++) { const tx = 60 - i * 6.5; ctx.beginPath(); ctx.moveTo(tx, 4.6 + i * 0.5); ctx.lineTo(tx - 3, 9.5 + i * 0.6); ctx.lineTo(tx - 6, 5.4 + i * 0.5); ctx.closePath(); ctx.fill(); }
  // 가슴지느러미
  ctx.beginPath(); ctx.moveTo(14, 14); ctx.quadraticCurveTo(2, 34, -14, 38); ctx.quadraticCurveTo(-4, 24, -6, 16); ctx.closePath(); ctx.fillStyle = '#5b7186'; ctx.fill(); ctx.stroke();
  // 아가미, 눈
  ctx.lineWidth = 1.5; ctx.strokeStyle = '#3b4d5e';
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(22 - i * 6, -8); ctx.quadraticCurveTo(19 - i * 6, 0, 22 - i * 6, 7); ctx.stroke(); }
  ctx.beginPath(); ctx.arc(45, -7, 3.6, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
  ctx.beginPath(); ctx.arc(46, -7, 2, 0, 7); ctx.fillStyle = '#10161c'; ctx.fill();
  ctx.strokeStyle = '#1d2a36'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(39, -13); ctx.lineTo(50, -10); ctx.stroke();
  ctx.restore();
}
function drawFin(ctx, x, y, dir) {
  ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1);
  ctx.beginPath(); ctx.moveTo(-16, 4); ctx.quadraticCurveTo(-2, -8, 8, -32); ctx.quadraticCurveTo(10, -10, 18, 4); ctx.closePath();
  ctx.fillStyle = '#566b7f'; ctx.fill(); ctx.strokeStyle = '#1d2a36'; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-26, 5); ctx.quadraticCurveTo(-34, 2, -42, 6); ctx.moveTo(22, 5); ctx.quadraticCurveTo(28, 3, 32, 6); ctx.stroke();
  ctx.restore();
}

// 절벽 전체를 한 번만 그려 두는 큰 그림
function makeCliff(stage, VW, CL, CW, RH) {
  const th = THEMES[stage.cfg.theme] || THEMES.sea;
  const rnd = mulberry32(stage.seed * 31 + 7), R = stage.rows;
  const top = 46, below = 7 * RH, Hc = top + R * RH + below, wall = COLS * CW;
  const cv = document.createElement('canvas');
  cv.width = VW; cv.height = Hc;
  const c = cv.getContext('2d');
  // 윤곽
  const step = 20, n = Math.ceil(Hc / step) + 1, L = [], Rt = [];
  let a = 0, b = 0;
  for (let i = 0; i < n; i++) {
    a = a * 0.7 + (rnd() - 0.5) * 16; b = b * 0.7 + (rnd() - 0.5) * 16;
    const flare = Math.max(0, i * step - (top + R * RH)) * 0.06;   // 아래로 갈수록 살짝 넓어진다
    L.push(CL - 14 + a - flare); Rt.push(CL + wall + 14 + b + flare);
  }
  c.beginPath(); c.moveTo(L[0] + 8, top - 8);
  c.quadraticCurveTo(VW / 2, top - 22, Rt[0] - 8, top - 8);
  for (let i = 0; i < n; i++) c.lineTo(Rt[i], top + i * step);
  for (let i = n - 1; i >= 0; i--) c.lineTo(L[i], top + i * step);
  c.closePath();
  c.save(); c.clip();
  const g = c.createLinearGradient(0, 0, VW, 0);
  g.addColorStop(0, th.rock[0]); g.addColorStop(0.25, th.rock[1]); g.addColorStop(0.8, th.rock[2]); g.addColorStop(1, th.rock[3]);
  c.fillStyle = g; c.fillRect(0, 0, VW, Hc);
  // 얼룩
  for (let i = 0; i < Hc / 9; i++) {
    const x = rnd() * VW, y = rnd() * Hc, r = 18 + rnd() * 46;
    c.fillStyle = rnd() < 0.5 ? `rgba(255,240,215,${0.04 + rnd() * 0.06})` : `rgba(60,40,25,${0.04 + rnd() * 0.07})`;
    c.beginPath(); c.ellipse(x, y, r, r * (0.35 + rnd() * 0.4), rnd() * 0.6 - 0.3, 0, 7); c.fill();
  }
  // 지층
  for (let y = 30 + rnd() * 40; y < Hc; y += 34 + rnd() * 70) {
    c.beginPath(); c.moveTo(0, y);
    for (let x = 0; x <= VW; x += 40) c.lineTo(x, y + Math.sin(x * 0.02 + y) * 6 + (rnd() - 0.5) * 5);
    c.strokeStyle = `rgba(70,50,35,${0.10 + rnd() * 0.12})`; c.lineWidth = 1 + rnd() * 2.5; c.stroke();
    c.translate(0, 2); c.strokeStyle = 'rgba(255,245,225,.10)'; c.lineWidth = 1.5; c.stroke(); c.translate(0, -2);
  }
  // 갈라진 틈
  for (let i = 0; i < Hc / 120; i++) {
    let x = CL + rnd() * wall, y = rnd() * Hc;
    c.beginPath(); c.moveTo(x, y);
    for (let k = 0; k < 5 + rnd() * 5; k++) { x += (rnd() - 0.5) * 26; y += 10 + rnd() * 22; c.lineTo(x, y); }
    c.strokeStyle = 'rgba(45,32,22,.38)'; c.lineWidth = 1.2 + rnd() * 1.6; c.stroke();
  }
  // 아래쪽 이끼와 물때
  const mossTop = top + R * RH - RH;
  const mg = c.createLinearGradient(0, mossTop, 0, Hc);
  mg.addColorStop(0, `rgba(${th.foot},0)`); mg.addColorStop(0.3, `rgba(${th.foot},.28)`); mg.addColorStop(1, `rgba(${th.foot},.6)`);
  c.fillStyle = mg; c.fillRect(0, mossTop, VW, Hc - mossTop);
  // 가장자리 명암
  const eg = c.createLinearGradient(0, 0, VW, 0);
  eg.addColorStop(0, 'rgba(255,245,220,.22)'); eg.addColorStop(0.12, 'rgba(255,245,220,0)'); eg.addColorStop(0.86, 'rgba(30,20,10,0)'); eg.addColorStop(1, 'rgba(30,20,10,.38)');
  c.fillStyle = eg; c.fillRect(0, 0, VW, Hc);
  // 정상의 풀
  c.fillStyle = th.top[0]; c.beginPath(); c.moveTo(0, top + 6);
  for (let x = 0; x <= VW; x += 12) c.lineTo(x, top + 4 + Math.sin(x * 0.3) * 3 + rnd() * 5);
  c.lineTo(VW, 0); c.lineTo(0, 0); c.closePath(); c.fill();
  c.fillStyle = th.top[1]; c.fillRect(0, 0, VW, top - 6);
  c.restore();
  c.lineJoin = 'round'; c.strokeStyle = OUTLINE; c.lineWidth = 3; c.stroke();
  // 풀잎
  c.strokeStyle = th.top[2]; c.lineWidth = 2.4; c.lineCap = 'round';
  for (let x = L[0] + 16; x < Rt[0] - 12; x += 9 + rnd() * 10) { c.beginPath(); c.moveTo(x, top - 12); c.lineTo(x + (rnd() - 0.5) * 8, top - 21 - rnd() * 7); c.stroke(); }
  return { canvas: cv, top };
}

function drawCloud(ctx, x, y, s, alpha) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x, y, 18 * s, 0, 7); ctx.arc(x + 22 * s, y - 8 * s, 22 * s, 0, 7); ctx.arc(x + 48 * s, y, 17 * s, 0, 7); ctx.arc(x + 24 * s, y + 6 * s, 20 * s, 0, 7);
  ctx.fill(); ctx.restore();
}
function drawFlag(ctx, x, y, t) {
  ctx.save(); ctx.lineJoin = 'round';
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 54); ctx.stroke();
  ctx.strokeStyle = '#e9e2d5'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 54); ctx.stroke();
  const w = Math.sin(t * 4) * 4;
  ctx.beginPath(); ctx.moveTo(x + 1, y - 54); ctx.quadraticCurveTo(x + 18, y - 58 + w, x + 34, y - 48 - w); ctx.quadraticCurveTo(x + 18, y - 40 + w, x + 1, y - 34); ctx.closePath();
  ctx.fillStyle = '#ffcf3d'; ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
}
function drawStar(ctx, x, y, r, on) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.closePath();
  ctx.fillStyle = on ? '#ffd23f' : '#3a4152'; ctx.fill();
  ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = on ? '#a86a00' : '#262c3a'; ctx.stroke();
}

// ───────── 세계 (배경, 차오르는 것, 덮치는 것) ─────────
const THEMES = {
  sea:    { name: '바다 절벽', rise: '물', riseI: '물이', foe: '상어', foeGa: '상어가', sink: '물에 잠긴다!', drown: '물에 잠겼다', dead: '상어에게 당했다', gone: '잠김', bar: '#3aa0d8',
            sky: ['#4ea3e0', '#a9dcf5', '#dff3fb'], rock: ['#b3a08a', '#a8957f', '#917f6b', '#74644f'], top: ['#5aa84e', '#7cc56a', '#3f8a3c'], foot: '45,80,65' },
  sky:    { name: '높은 하늘', rise: '폭풍', riseI: '폭풍이', foe: '독수리', foeGa: '독수리가', sink: '폭풍에 휩쓸린다!', drown: '폭풍에 휩쓸렸다', dead: '독수리에게 당했다', gone: '휩쓸림', bar: '#4a5568',
            sky: ['#2a66c0', '#79b2ea', '#cfe6f7'], rock: ['#b4bcc6', '#a2acb8', '#8791a0', '#646e7c'], top: ['#dfeaf2', '#ffffff', '#b9cbd9'], foot: '50,60,80' },
  space:  { name: '우주', rise: '어둠', riseI: '어둠이', foe: '외계인', foeGa: '외계인이', sink: '어둠에 삼켜진다!', drown: '어둠에 삼켜졌다', dead: '외계인에게 당했다', gone: '삼켜짐', bar: '#7a35c9',
            sky: ['#04050d', '#0b0e2a', '#1a1340'], rock: ['#847a9e', '#746a8f', '#5d5478', '#423b5c'], top: ['#9a8fc0', '#b9afd9', '#6f6499'], foot: '50,20,90' },
  heaven: { name: '흰 공간', rise: '빛', riseI: '빛이', foe: null, foeGa: '', sink: '빛에 지워진다!', drown: '빛 속으로 사라졌다', dead: '', gone: '지워짐', bar: '#fff3c4',
            sky: ['#fffdf6', '#f7f1e1', '#efe7d3'], rock: ['#eee8da', '#e5decd', '#d6cebc', '#c2b9a5'], top: ['#f0d98c', '#fff0bd', '#cfb45c'], foot: '255,255,255' },
};

// 독수리 (정면, 날개를 편 모습). flap은 날갯짓 위상.
function drawEagle(ctx, x, y, s, flap) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.lineJoin = 'round'; ctx.strokeStyle = '#1f1710'; ctx.lineWidth = 2.5;
  const w = Math.sin(flap) * 18;
  for (const d of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(d * 9, -6);
    ctx.quadraticCurveTo(d * 46, -36 - w, d * 94, -12 - w * 1.4);
    ctx.lineTo(d * 80, 2 - w); ctx.lineTo(d * 72, 15 - w * 0.8); ctx.lineTo(d * 58, 8 - w * 0.6); ctx.lineTo(d * 48, 21 - w * 0.5); ctx.lineTo(d * 34, 12 - w * 0.3); ctx.lineTo(d * 24, 23); ctx.lineTo(d * 9, 14); ctx.closePath();
    const g = ctx.createLinearGradient(0, -36, 0, 24); g.addColorStop(0, '#7a5534'); g.addColorStop(1, '#3a2717');
    ctx.fillStyle = g; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(d * 20, -8); ctx.quadraticCurveTo(d * 48, -24 - w, d * 80, -8 - w * 1.2); ctx.strokeStyle = 'rgba(255,225,180,.35)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = '#1f1710'; ctx.lineWidth = 2.5;
  }
  ctx.beginPath(); ctx.moveTo(-10, 18); ctx.lineTo(-15, 44); ctx.lineTo(-5, 38); ctx.lineTo(0, 46); ctx.lineTo(5, 38); ctx.lineTo(15, 44); ctx.lineTo(10, 18); ctx.closePath(); ctx.fillStyle = '#f2ede2'; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, 6, 13, 21, 0, 0, 7); ctx.fillStyle = '#4a321f'; ctx.fill(); ctx.stroke();
  for (const d of [-1, 1]) {   // 발톱
    ctx.beginPath(); ctx.moveTo(d * 6, 22); ctx.lineTo(d * 3, 31); ctx.moveTo(d * 6, 22); ctx.lineTo(d * 7, 32); ctx.moveTo(d * 6, 22); ctx.lineTo(d * 11, 30);
    ctx.strokeStyle = '#1f1710'; ctx.lineWidth = 4.5; ctx.lineCap = 'round'; ctx.stroke(); ctx.strokeStyle = '#f2b632'; ctx.lineWidth = 2.2; ctx.stroke();
  }
  ctx.strokeStyle = '#1f1710'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(0, -16, 10.5, 0, 7); ctx.fillStyle = '#f7f3e9'; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-4.5, -15); ctx.lineTo(4.5, -15); ctx.quadraticCurveTo(3, -7, 0, -3); ctx.quadraticCurveTo(-3, -7, -4.5, -15); ctx.closePath(); ctx.fillStyle = '#f2b632'; ctx.fill(); ctx.lineWidth = 1.8; ctx.stroke();
  ctx.fillStyle = '#1f1710';
  for (const d of [-1, 1]) { ctx.beginPath(); ctx.arc(d * 4.6, -19, 1.8, 0, 7); ctx.fill(); ctx.beginPath(); ctx.moveTo(d * 8.5, -24); ctx.lineTo(d * 1.5, -20.5); ctx.lineWidth = 2; ctx.stroke(); }
  ctx.restore();
}
// 외계인. open이 클수록 촉수를 길게 뻗고 입을 벌린다.
function drawAlien(ctx, x, y, s, open, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.lineJoin = ctx.lineCap = 'round';
  for (const [dx, ph] of [[-28, 0], [0, 2], [28, 4]]) {
    const len = 46 + open * 56, a = Math.sin(t * 5 + ph) * 18;
    ctx.beginPath(); ctx.moveTo(dx, -6);
    ctx.bezierCurveTo(dx + a, -len * 0.4, dx - a, -len * 0.7, dx * 0.5 + Math.sin(t * 4 + ph) * 8, -len);
    ctx.strokeStyle = '#12261a'; ctx.lineWidth = 13; ctx.stroke(); ctx.strokeStyle = '#4fc276'; ctx.lineWidth = 9; ctx.stroke();
    ctx.strokeStyle = 'rgba(210,255,225,.5)'; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(-46, 44); ctx.quadraticCurveTo(-52, -24, 0, -26); ctx.quadraticCurveTo(52, -24, 46, 44); ctx.closePath();
  const g = ctx.createLinearGradient(0, -26, 0, 44); g.addColorStop(0, '#86eda4'); g.addColorStop(1, '#2c8450');
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#12261a'; ctx.lineWidth = 2.8; ctx.stroke();
  ctx.fillStyle = 'rgba(20,70,40,.35)'; for (const [sx, sy2, r] of [[-28, 14, 5], [30, 4, 4], [24, 26, 6], [-34, -4, 3]]) { ctx.beginPath(); ctx.arc(sx, sy2, r, 0, 7); ctx.fill(); }
  ctx.beginPath(); ctx.arc(0, -2, 15, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 2.2; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -5, 7.5, 0, 7); ctx.fillStyle = '#7a1fd0'; ctx.fill(); ctx.beginPath(); ctx.arc(0, -5, 3.6, 0, 7); ctx.fillStyle = '#0c0614'; ctx.fill();
  ctx.beginPath(); ctx.arc(-3, -9, 2, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, 27, 17, 3.5 + open * 8, 0, 0, 7); ctx.fillStyle = '#3a0f2a'; ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff';
  for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 6 - 2.5, 24.5 - open * 6); ctx.lineTo(i * 6, 29 - open * 3); ctx.lineTo(i * 6 + 2.5, 24.5 - open * 6); ctx.closePath(); ctx.fill(); }
  ctx.restore();
}
// 아이템 그림 (36×36 칸의 가운데가 x, y)
function drawItem(ctx, key, x, y) {
  ctx.save(); ctx.translate(x, y); ctx.lineJoin = ctx.lineCap = 'round'; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2;
  if (key === 'chalk') {
    // 초크백: 조여 묶는 주머니와 흰 가루
    ctx.beginPath(); ctx.moveTo(-9, -5); ctx.quadraticCurveTo(-13, 12, -6, 13); ctx.lineTo(6, 13); ctx.quadraticCurveTo(13, 12, 9, -5); ctx.closePath();
    ctx.fillStyle = '#4f7fbf'; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, -5, 9, 3.6, 0, 0, 7); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-10, -1); ctx.quadraticCurveTo(0, 3, 10, -1); ctx.strokeStyle = '#2b4770'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    for (const [dx, dy, r] of [[-6, -12, 2.4], [2, -14, 3], [8, -10, 2]]) { ctx.beginPath(); ctx.arc(dx, dy, r, 0, 7); ctx.fill(); }
  } else if (key === 'shoes') {
    // 암벽화: 앞코가 아래로 굽은 신발
    ctx.beginPath(); ctx.moveTo(-13, -7); ctx.quadraticCurveTo(-5, -9, -3, -2); ctx.quadraticCurveTo(6, -1, 13, 6); ctx.quadraticCurveTo(14, 11, 8, 11); ctx.lineTo(-11, 9); ctx.quadraticCurveTo(-15, 2, -13, -7); ctx.closePath();
    ctx.fillStyle = '#e8b72e'; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-12, 8); ctx.lineTo(8, 11); ctx.quadraticCurveTo(14, 11, 13, 6); ctx.strokeStyle = '#2a2018'; ctx.lineWidth = 3.4; ctx.stroke();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.6;
    for (const dx of [-1, 3, 7]) { ctx.beginPath(); ctx.moveTo(dx - 3, 0 + dx * 0.35); ctx.lineTo(dx + 1, 5 + dx * 0.35); ctx.stroke(); }
  } else {
    // 테이프: 감겨 있는 두루마리
    ctx.beginPath(); ctx.arc(0, 0, 12, 0, 7); ctx.fillStyle = '#f7f3ea'; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 5, 0, 7); ctx.fillStyle = '#8a7a67'; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 8.5, 0.3, 2.2); ctx.strokeStyle = 'rgba(120,100,80,.5)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(10.5, 6); ctx.lineTo(15, 12); ctx.lineTo(9, 13); ctx.closePath(); ctx.fillStyle = '#f7f3ea'; ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.8; ctx.stroke();
  }
  ctx.restore();
}