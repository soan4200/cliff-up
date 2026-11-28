'use strict';
// ───────── 화면 / 조작 / 연출 ─────────
(function () {
  const params = new URLSearchParams(location.search);
  window.addEventListener('error', e => { document.title = 'ERR ' + e.message + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno; });

  // ?selftest=1 → 자동 플레이로 단계가 깨지는지, 숫자가 적당한지 확인
  if (params.get('selftest')) {
    const out = {};
    const f = r => `clear ${r.clear} / 3star ${r.three} / turns ${r.turns} / falls ${r.falls} / ${r.ends}`;
    for (let n = 1; n <= 10; n++) {
      const st = findStage(n), key = `stage ${n} (${st.cfg.flavor}) rows ${st.rows} holds ${st.holds.length - COLS} tried ${st.seed - n * 1000}${st.unsolved ? ' UNSOLVED' : ''}`;
      out[key] = {};
      for (const k of Object.keys(CHARS)) {
        const o = { best: st.best[k], careful: f(simulate(k, st, 60)), naive: f(simulate(k, st, 60, 'naive')) };
        for (const q of [1, 2, 3]) o['naive+items' + q] = f(simulate(k, st, 60, 'items', null, { chalk: q, shoes: q }));
        // 가장 빠른 길의 중간 홀드를 다 막아도 다른 깨끗한 길이 남는가
        const g0 = newGame(k, st), s0 = solve(g0);
        const mid = s0.steps.filter(s => !s.rest).map(s => st.holds[s.hold]).filter(h => !['ledge', 'horn', 'summit'].includes(h.type));
        mid.forEach(h => { h.broken = true; }); const s1 = solve(g0); mid.forEach(h => { h.broken = false; });
        o.second = s1 ? s1.turns : 'none';
        if (k === 'power') { o.jumper = f(simulate(k, st, 100, 'jump')); JUMP_MIN = 0.55; o.gambler = f(simulate(k, st, 100, 'jump')); JUMP_MIN = 0.75; }
        out[key][k] = o;
      }
    }
    document.body.innerHTML = '<pre>' + JSON.stringify(out, null, 1) + '</pre>';
    document.title = 'SELFTEST DONE';
    return;
  }

  const $ = id => document.getElementById(id);
  const VW = 560, CW = 64, RH = 64, CL = (VW - COLS * CW) / 2;
  let VH = 760;   // 화면 높이에 맞춰 바뀐다 (가로는 항상 560 기준)
  const view = $('view'), ctx = view.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  function resize() {
    const r = $('stageWrap').getBoundingClientRect();
    if (!r.width) return;
    VH = Math.max(480, Math.min(1500, Math.round(VW * r.height / r.width)));
    view.width = VW * dpr; view.height = VH * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);

  let level = 1, G = null, stage = null, cliff = null, T = 0, hover = -1, opts = [], playing = false;
  const V = { x: 0, y: 0, water: 0, pump: 0, skin: 0, mood: 'idle', hidden: new Set(), cam: 0, shake: 0, bite: null, finX: VW / 2, finDir: 1, flash: 0 };
  let parts = [], texts = [], logs = [];
  const clouds = Array.from({ length: 7 }, (_, i) => ({ x: (i * 173) % 640 - 40, y: i * 210 - 300, s: 0.7 + (i % 3) * 0.3, v: 4 + (i % 4) * 2 }));

  const hx = h => CL + (h.x + 0.5) * CW;
  const hy = h => -h.y * RH;
  const sy = wy => wy - V.cam + VH * 0.62;   // 위쪽 길을 더 멀리 읽을 수 있게 캐릭터를 조금 아래에 둔다
  const PM = () => pumpMax(G.char);
  const TH = () => THEMES[stage.cfg.theme];
  const PAR = () => stage.par[G.char.key];
  const lerp = (a, b, p) => a + (b - a) * p;
  const ease = p => p * p * (3 - 2 * p);
  const log = (msg, cls) => { logs.unshift({ msg, cls: cls || '' }); logs.length = Math.min(logs.length, 5); };
  const float = (x, y, text, color, size) => texts.push({ x, y, text, color: color || '#fff', size: size || 15, life: 1.1 });
  function burst(x, y, n, color, speed, grav, size) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.4 + Math.random());
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.5, life: 0.5 + Math.random() * 0.5, color, size: size * (0.6 + Math.random() * 0.8), grav });
    }
  }

  // ───────── 연출 대기열 ─────────
  const Q = []; let cur = null;
  const idle = () => !cur && !Q.length;
  function updateAnims(dt) {
    for (;;) {
      if (!cur) {
        if (!Q.length) return;
        cur = Q.shift(); cur.t = 0;
        if (cur.start) cur.start();
      }
      cur.t += dt;
      const p = cur.dur > 0 ? Math.min(1, cur.t / cur.dur) : 1;
      if (cur.update) cur.update(p);
      if (p < 1) return;
      if (cur.end) cur.end();
      cur = null; dt = 0;
      if (!Q.length) refresh();
    }
  }
  function refresh() { opts = G && !G.over ? options(G) : []; }


  let hintList = [], hintsLeft = 3;
  function playEvents(E) {
    hintList = [];
    opts = [];
    for (const e of E) {
      const stats = () => { V.pump = e.pump; };
      const fallTo = (land, after) => {
        const s = { dur: 0.5 };
        s.start = () => { s.x0 = V.x; s.y0 = V.y; V.mood = 'fall'; V.reach = null; V.crouch = 0; };
        s.update = p => { V.x = lerp(s.x0, hx(land), p); V.y = lerp(s.y0, hy(land), p * p); };
        s.end = () => { V.mood = 'idle'; V.shake = 9; burst(hx(land), hy(land) + 10, 8, '#d9cdb8', 90, 300, 4); after(); };
        Q.push(s);
      };
      if (e.t === 'move') {
        const h = stage.holds[e.to];
        const landed = () => {
          V.reach = null; V.mood = 'idle';
          stats(); burst(hx(h), hy(h) + 8, e.dyno ? 12 : 5, '#efe6d6', e.dyno ? 130 : 60, 200, 3);
          if (h.type !== 'summit') float(hx(h) + 24, hy(h) - 14, '+' + e.cost, e.cost ? '#fff' : '#86e39e');
          if (e.dyno) { V.shake = 7; float(hx(h), hy(h) - 40, '다이노!', '#ffd65a', 22); }
          else if (h.type !== 'summit' && e.pump >= PM() * 0.9 && e.pump < PM()) float(hx(h), hy(h) - 40, '버텼다!', '#ff9a8a', 19);
          else if (h.type !== 'summit' && e.d >= 2) float(hx(h), hy(h) - 40, '데드포인트!', '#9fd0ff', 18);
        };
        if (e.dyno) {
          // 다이노: 숨을 고르며 웅크렸다가 순식간에 튀어 오른다
          Q.push({ dur: 0.5, update: p => { V.crouch = ease(Math.min(1, p * 1.3)); } });
          const s = { dur: 0.15 };
          s.start = () => { s.x0 = V.x; s.y0 = V.y; V.crouch = 0; V.mood = 'fly'; burst(V.x, V.y + 96, 8, '#efe6d6', 140, 300, 3); };
          s.update = p => { const q = 1 - (1 - p) * (1 - p); V.x = lerp(s.x0, hx(h), q); V.y = lerp(s.y0, hy(h), q); parts.push({ x: V.x, y: V.y + 50, vx: 0, vy: 0, life: 0.25, color: 'rgba(255,255,255,.7)', size: 5, grav: 0 }); };
          s.end = landed;
          Q.push(s);
        } else {
          // 그냥 잡기: 손을 먼저 뻗어 홀드를 잡고, 몸을 천천히 끌어 올린다. 가까울수록 느긋하다.
          const s = { dur: e.d >= 2 ? 0.52 : 0.68 }, k = 0.42;
          s.start = () => { s.x0 = V.x; s.y0 = V.y; };
          s.update = p => {
            const tx = hx(h), ty = hy(h), q = p < k ? 0 : ease((p - k) / (1 - k)), r = p < k ? ease(p / k) : 1;
            V.x = lerp(s.x0, tx, q); V.y = lerp(s.y0, ty, q);
            let dx = (tx - V.x) * r, dy = (ty - V.y) * r;
            const len = Math.hypot(dx, dy);
            if (len > 50) { dx *= 50 / len; dy *= 50 / len; }
            V.reach = len > 1 ? [dx, dy] : null;
          };
          s.end = landed;
          Q.push(s);
        }
      } else if (e.t === 'dynoFail') {
        const tg = stage.holds[e.target], s = { dur: 0.14 };
        Q.push({ dur: 0.5, update: p => { V.crouch = ease(Math.min(1, p * 1.3)); } });
        s.start = () => { s.x0 = V.x; s.y0 = V.y; V.crouch = 0; V.mood = 'fly'; burst(V.x, V.y + 96, 8, '#efe6d6', 140, 300, 3); };
        s.update = p => { V.x = lerp(s.x0, hx(tg), p * 0.85); V.y = lerp(s.y0, hy(tg), p * 0.85); };
        s.end = () => float(V.x, V.y - 30, '놓쳤다!', '#ff9a8a', 20);
        Q.push(s);
        Q.push({ dur: 0.16 });
        fallTo(stage.holds[e.land], () => { stats(); log(`다이노 실패. ${RULES.fallRows}칸 추락`, 'bad'); });
      } else if (e.t === 'break') {
        const h = stage.holds[e.hold];
        Q.push({ dur: 0.28, start: () => { V.hidden.add(h.i); V.shake = 7; burst(hx(h), hy(h), 14, '#8a7a67', 150, 420, 5); float(hx(h), hy(h) - 30, '바위가 부서졌다!', '#ff9a8a', 18); } });
        fallTo(stage.holds[e.land], () => { stats(); log('잡은 바위가 부서져 떨어졌다', 'bad'); });
      } else if (e.t === 'pumpFall') {
        Q.push({ dur: 0.32, start: () => { V.mood = 'fall'; float(V.x, V.y - 30, '펌핑이 터졌다!', '#ff9a8a', 20); } });
        fallTo(stage.holds[e.land], () => { stats(); log(`팔이 풀려 ${RULES.fallRows}칸 추락`, 'bad'); });
      } else if (e.t === 'rest') {
        Q.push({ dur: 0.35, start: () => { stats(); float(V.x, V.y - 26, '휴식 -' + e.amount, '#86e39e', 18); log(`쉬면서 팔을 털었다 (펌핑 -${e.amount})`, 'good'); } });
      } else if (e.t === 'water') {
        const s = { dur: 0.3 };
        s.start = () => { s.w0 = V.water; };
        s.update = p => { V.water = lerp(s.w0, e.level, ease(p)); };
        Q.push(s);
      } else if (e.t === 'bite') {
        const s = { dur: 0.95, hit: false };
        s.start = () => { V.bite = { t: 0 }; };
        s.update = p => {
          V.bite.t = p;
          if (p > 0.45 && !s.hit) {
            s.hit = true; stats(); V.flash = 1; V.shake = 14;
            float(V.x, V.y - 34, '물렸다! 펌핑 +' + e.amount, '#ff6a5a', 22);
            burst(V.x, V.y + 80, 16, '#bfe6ff', 170, 500, 5);
            log(`${TH().foe}에게 물렸다! 펌핑 +${e.amount}`, 'bad');
          }
        };
        s.end = () => { V.bite = null; };
        Q.push(s);
      } else if (e.t === 'over') {
        const s = { dur: e.why === 'drown' ? 1.0 : 0.6 };
        s.start = () => { s.w0 = V.water; if (e.why === 'drown') V.mood = 'fall'; };
        s.update = p => { if (e.why === 'drown') V.water = lerp(s.w0, -V.y / RH + 1.8, ease(p)); };
        s.end = showOver;
        Q.push(s);
      } else if (e.t === 'clear') {
        Q.push({ dur: 1.0, start: () => { V.mood = 'happy'; for (const c of ['#ffd23f', '#ff7a66', '#7be08a', '#6cb6ff']) burst(V.x, V.y - 10, 12, c, 220, 380, 5); log('정상에 닿았다!', 'good'); }, end: showOver });
      }
    }
  }

  // ───────── 시작 / 상태 맞추기 ─────────
  function syncVisual() {
    const h = stage.holds[G.pos];
    Object.assign(V, { x: hx(h), y: hy(h), water: G.water, pump: G.pump, mood: 'idle', bite: null, shake: 0, flash: 0, reach: null, crouch: 0 });
    hintList = [];
    V.hidden = new Set(stage.holds.filter(o => o.broken).map(o => o.i));
    Q.length = 0; cur = null; parts = []; texts = [];
    refresh();
  }
  function start(key) {
    if (!stage || stage.level !== level) { stage = findStage(level); cliff = makeCliff(stage, VW, CL, CW, RH); }
    G = newGame(key, stage, null, save.items);
    logs = [];
    syncVisual(); V.cam = V.y;
    $('select').hidden = true; $('play').hidden = false; $('overlay').classList.remove('show');
    $('sheet').classList.remove('show');
    $('charName').innerHTML = `<span style="color:${G.char.color}">${G.char.name}</span><small>${stage.cfg.label} · ${TH().name}</small>`;
    $('skillName').textContent = G.char.skill.name;
    hover = -1; hintFor(-1); hintsLeft = 3;
    resize();
    playing = true;
  }

  // ───────── 그리기 ─────────
  const stars = Array.from({ length: 110 }, (_, i) => ({ x: (i * 197) % VW, y: (i * 331) % 1200, r: 0.6 + (i % 5) * 0.35, p: i * 1.7 }));
  function drawSky() {
    const th = TH(), kind = stage.cfg.theme;
    const g = ctx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, th.sky[0]); g.addColorStop(0.7, th.sky[1]); g.addColorStop(1, th.sky[2]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    if (kind === 'space') {
      // 별, 성운, 고리 달린 행성
      const ng = ctx.createRadialGradient(120, VH * 0.35, 10, 120, VH * 0.35, 320);
      ng.addColorStop(0, 'rgba(150,70,220,.28)'); ng.addColorStop(1, 'rgba(150,70,220,0)');
      ctx.fillStyle = ng; ctx.fillRect(0, 0, VW, VH);
      ctx.fillStyle = '#fff';
      for (const st of stars) { const y = (((st.y - V.cam * 0.08) % 1200 + 1200) % 1200) * VH / 1200; ctx.globalAlpha = 0.55 + Math.sin(T * 2 + st.p) * 0.4; ctx.beginPath(); ctx.arc(st.x, y, st.r, 0, 7); ctx.fill(); }
      ctx.globalAlpha = 1;
      const px = 452, py = 150 - V.cam * 0.03;
      const pg = ctx.createRadialGradient(px - 16, py - 16, 6, px, py, 50); pg.addColorStop(0, '#f3b877'); pg.addColorStop(1, '#7d3524');
      ctx.save(); ctx.translate(px, py); ctx.rotate(-0.35);
      ctx.strokeStyle = 'rgba(245,215,175,.75)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(0, 0, 78, 16, 0, Math.PI, Math.PI * 2); ctx.stroke();
      ctx.rotate(0.35); ctx.beginPath(); ctx.arc(0, 0, 46, 0, 7); ctx.fillStyle = pg; ctx.translate(-px, -py); ctx.fill(); ctx.translate(px, py); ctx.rotate(-0.35);
      ctx.beginPath(); ctx.ellipse(0, 0, 78, 16, 0, 0, Math.PI); ctx.stroke();
      ctx.restore();
      return;
    }
    if (kind === 'heaven') {
      const hg = ctx.createRadialGradient(VW / 2, 40, 20, VW / 2, 40, 460);
      hg.addColorStop(0, 'rgba(255,255,255,1)'); hg.addColorStop(0.4, 'rgba(255,246,214,.6)'); hg.addColorStop(1, 'rgba(255,246,214,0)');
      ctx.fillStyle = hg; ctx.fillRect(0, 0, VW, VH);
      for (let i = 0; i < 14; i++) { const x = (i * 97 + T * 6) % VW, y = ((i * 173 - T * 10 - V.cam * 0.1) % VH + VH) % VH; ctx.globalAlpha = 0.5; ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(x, y, 2 + (i % 3), 0, 7); ctx.fill(); }
      ctx.globalAlpha = 1;
      return;
    }
    if (kind === 'sky') for (const c of clouds) drawCloud(ctx, ((c.x * 1.7 + T * c.v * 0.5) % 760) - 120, ((c.y * 1.3 - V.cam * 0.12) % 1100 + 1100) % 1100 - 150, c.s * 1.9, 0.45);
    const sunY = 110 - V.cam * 0.04;
    const sg = ctx.createRadialGradient(470, sunY, 8, 470, sunY, 120);
    sg.addColorStop(0, 'rgba(255,250,210,1)'); sg.addColorStop(0.25, 'rgba(255,244,190,.55)'); sg.addColorStop(1, 'rgba(255,244,190,0)');
    ctx.fillStyle = sg; ctx.fillRect(300, sunY - 140, 280, 280);
    for (const c of clouds) {
      const x = ((c.x + T * c.v) % 700) - 80, y = ((c.y - V.cam * 0.25) % 1100 + 1100) % 1100 - 150;
      drawCloud(ctx, x, y, c.s, 0.85);
    }
  }
  function waveY(x, base, k) { return base + Math.sin(x * 0.028 + T * 1.9 + k) * 4 + Math.sin(x * 0.066 - T * 1.2 + k * 2) * 2.2; }
  function drawWater(surf) {
    if (surf > VH + 20) return;
    for (const [k, off, a] of [[1.7, -6, 0.45], [0, 0, 1]]) {
      ctx.beginPath(); ctx.moveTo(0, VH + 10);
      for (let x = 0; x <= VW; x += 8) ctx.lineTo(x, waveY(x, surf + off, k));
      ctx.lineTo(VW, VH + 10); ctx.closePath();
      const g = ctx.createLinearGradient(0, surf, 0, surf + 420);
      g.addColorStop(0, `rgba(64,170,214,${0.62 * a})`); g.addColorStop(0.25, `rgba(28,110,170,${0.8 * a})`); g.addColorStop(1, `rgba(8,36,84,${0.96 * a})`);
      ctx.fillStyle = g; ctx.fill();
    }
    ctx.beginPath();
    for (let x = 0; x <= VW; x += 8) { const y = waveY(x, surf, 0); if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    for (let i = 0; i < 9; i++) { const x = (i * 71 + T * 14) % VW; ctx.beginPath(); ctx.ellipse(x, waveY(x, surf, 0) + 9 + (i % 3) * 7, 10 + (i % 4) * 4, 1.6, 0, 0, 7); ctx.fill(); }
  }
  function pill(x, y, text, color, big) {
    ctx.font = `800 ${big ? 15 : 13}px ${TEXT_FONT}`;
    const w = ctx.measureText(text).width + 12, h = big ? 22 : 19;
    ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2);
    ctx.fillStyle = 'rgba(12,22,34,.88)'; ctx.fill(); ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y + 1); ctx.textBaseline = 'alphabetic';
  }
  // 차오르는 것: 바다는 물, 하늘은 폭풍 구름, 우주는 어둠, 흰 공간은 빛
  function drawRise(surf) {
    const kind = stage.cfg.theme;
    if (kind === 'sea') return drawWater(surf);
    if (kind === 'heaven') return params.get('glitch') ? drawGlitch(surf) : drawLight(surf);
    if (surf > VH + 110) return;
    if (kind === 'sky') {
      const body = () => { ctx.beginPath(); ctx.moveTo(-40, VH + 10); ctx.lineTo(-40, surf + 14); for (let i = 0; i <= 13; i++) ctx.arc(i * 46 - 20 + Math.sin(T * 0.6 + i) * 6, surf + 14 + Math.sin(T * 1.1 + i * 1.9) * 5, 30 + (i * 7 % 3) * 8, Math.PI, 0); ctx.lineTo(VW + 40, VH + 10); ctx.closePath(); };
      const g = ctx.createLinearGradient(0, surf - 30, 0, surf + 320);
      g.addColorStop(0, '#6b788c'); g.addColorStop(0.25, '#3c4654'); g.addColorStop(1, '#12161d');
      body(); ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = 'rgba(215,228,245,.45)'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = 'rgba(20,24,32,.35)';
      for (let i = 0; i < 9; i++) { const x = (i * 83 + T * 9) % (VW + 80) - 40; ctx.beginPath(); ctx.ellipse(x, surf + 70 + (i % 3) * 46, 60, 16, 0, 0, 7); ctx.fill(); }
      const fl = Math.max(Math.sin(T * 1.7), Math.sin(T * 2.9 + 1));
      if (fl > 0.955) {   // 번개
        const lx = 80 + ((Math.floor(T * 1.7) * 137) % 400);
        body(); ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fill();
        ctx.beginPath(); ctx.moveTo(lx, surf + 20); ctx.lineTo(lx - 12, surf + 62); ctx.lineTo(lx + 6, surf + 66); ctx.lineTo(lx - 10, surf + 118); ctx.lineTo(lx + 3, surf + 124); ctx.lineTo(lx - 6, surf + 170);
        ctx.strokeStyle = '#fff7c2'; ctx.lineWidth = 3.5; ctx.lineJoin = 'round'; ctx.stroke();
      }
    } else if (kind === 'space') {
      const edge = x => surf - 16 + Math.sin(x * 0.02 + T * 1.3) * 12 + Math.sin(x * 0.05 - T * 0.9) * 6;
      const g = ctx.createLinearGradient(0, surf - 50, 0, surf + 130);
      g.addColorStop(0, 'rgba(130,50,210,0)'); g.addColorStop(0.3, 'rgba(70,20,130,.78)'); g.addColorStop(0.6, 'rgba(12,4,28,.97)'); g.addColorStop(1, '#020106');
      ctx.beginPath(); ctx.moveTo(0, VH + 10); for (let x = 0; x <= VW; x += 8) ctx.lineTo(x, edge(x) - 20); ctx.lineTo(VW, VH + 10); ctx.closePath(); ctx.fillStyle = g; ctx.fill();
      ctx.beginPath(); for (let x = 0; x <= VW; x += 8) { const y = edge(x) + 6; if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      ctx.strokeStyle = 'rgba(215,130,255,.85)'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = 'rgba(230,170,255,.8)';
      for (let i = 0; i < 12; i++) { const x = (i * 53 + T * 20) % VW, d = (T * 0.6 + i * 0.37) % 1; ctx.globalAlpha = 1 - d; ctx.beginPath(); ctx.arc(x, edge(x) - 46 + d * 50, 1.8, 0, 7); ctx.fill(); }
      ctx.globalAlpha = 1;
    }
  }
  // 흰 공간: 지나온 세계를 지우는 흰 빛
  function drawLight(surf) {
    if (surf > VH + 130) return;
    const g = ctx.createLinearGradient(0, surf - 110, 0, surf + 30);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.75, 'rgba(255,255,255,.92)'); g.addColorStop(1, '#ffffff');
    ctx.fillStyle = g; ctx.fillRect(0, surf - 110, VW, VH - surf + 130);
    ctx.fillStyle = 'rgba(255,250,225,.55)';
    for (let i = 0; i < 10; i++) { const x = (i * 61 + 20) % VW, hgt = 60 + Math.sin(T * 0.8 + i * 2.1) * 30; ctx.fillRect(x, surf - 60 - hgt, 3, hgt); }
  }
  // 보관: 100단계 엔딩용. 지금은 어디서도 부르지 않는다 (확인하려면 주소에 &glitch=1).
  // 아래에서부터 그림 자체가 깨져 나간다. 낮은 띠의 모자이크 → 찢김 → 빈 캔버스. 색은 검정과 흰색만 쓴다.
  const pxCv = document.createElement('canvas'), pxCtx = pxCv.getContext('2d');
  const stillMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function pixelate(y0, h, block) {
    y0 = Math.max(0, Math.round(y0)); h = Math.min(Math.round(h), VH - y0);
    if (h <= 0) return;
    const w = Math.ceil(VW / block), hh = Math.max(1, Math.ceil(h / block));
    if (pxCv.width !== w || pxCv.height !== hh) { pxCv.width = w; pxCv.height = hh; }
    pxCtx.clearRect(0, 0, w, hh);
    pxCtx.drawImage(view, 0, y0 * dpr, VW * dpr, h * dpr, 0, 0, w, hh);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pxCv, 0, 0, w, hh, 0, y0, VW, h);
    ctx.imageSmoothingEnabled = true;
  }
  function drawGlitch(surf) {
    if (surf > VH + 240) return;
    const B = 20, q = stillMotion ? 1 : Math.floor(T * 9), slow = stillMotion ? 1 : Math.floor(T * 2.5);
    // 1) 모자이크: 경계에 가까울수록 굵게
    pixelate(surf - 76, 40, 8);
    pixelate(surf - 36, 46, 16);
    // 2) 가로로 찢긴 줄. 어긋난 자리는 청록·자홍으로 비친다
    const r1 = mulberry32(q * 7 + 3);
    for (let i = 0; i < 10; i++) {
      const y = Math.round(surf - 80 + r1() * 86), h = Math.round(3 + r1() * 12), off = Math.round((r1() - 0.5) * 60 * (r1() < 0.3 ? 2.2 : 1));
      if (y < 0 || y + h > VH || !off) continue;
      ctx.drawImage(view, 0, y * dpr, VW * dpr, h * dpr, off, y, VW, h);
      ctx.fillStyle = off > 0 ? '#0b0b0f' : '#ffffff';
      ctx.fillRect(off > 0 ? 0 : VW + off, y, Math.abs(off), h);
    }
    // 3) 빠져나간 조각: 경계로 갈수록 촘촘하다
    const r2 = mulberry32(slow * 13 + 5);
    for (let gy = -5; gy < 0; gy++) for (let gx = 0; gx < VW / B; gx++) {
      const depth = (gy + 6) / 6, v = r2(), c = r2();
      if (v > depth * depth * 0.85) continue;
      const x = gx * B, y = surf + gy * B;
      ctx.fillStyle = c < 0.19 ? '#0b0b0f' : '#ffffff';
      ctx.fillRect(x, y, B, B);
      if (c >= 0.19 && c < 0.5) { ctx.fillStyle = '#e4e4ea'; ctx.fillRect(x, y, B / 2, B / 2); ctx.fillRect(x + B / 2, y + B / 2, B / 2, B / 2); }   // 빈 캔버스의 체크무늬
    }
    // 4) 경계 아래는 아무것도 그려지지 않은 빈 캔버스
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, surf, VW, VH - surf + 10);
    for (let y = surf, row = 0; y < VH && row < 14; y += B, row++) {
      ctx.fillStyle = `rgba(214,214,224,${Math.max(0, 0.9 - row * 0.07)})`;
      for (let gx = row % 2; gx < VW / (B / 2) / 2 + 1; gx += 2) ctx.fillRect(gx * B, y, B, B);
    }
    const r3 = mulberry32(slow * 5 + 11);
    for (let i = 0; i < 7; i++) {   // 아직 남아 떠도는 조각
      const x = Math.floor(r3() * VW / B) * B, y = surf + Math.floor(r3() * 8) * B, c = r3();
      ctx.fillStyle = c < 0.5 ? '#0b0b0f' : '#c9c9d2';
      ctx.fillRect(x, y, B * (1 + Math.floor(r3() * 3)), B / 2);
    }
    ctx.fillStyle = '#0b0b0f'; ctx.fillRect(0, surf - 1, VW, 2);
  }
  // 수면 근처를 맴도는 것, 그리고 덮칠 때의 모습
  function drawLurker(surf) {
    const kind = stage.cfg.theme;
    if (kind === 'sea') drawFin(ctx, V.finX, waveY(V.finX, surf, 0) + 3, V.finDir);
    else if (kind === 'sky') drawEagle(ctx, V.finX, surf - 44 + Math.sin(T * 2) * 8, 0.34, T * 9);
    else if (kind === 'space') {
      ctx.save(); ctx.shadowColor = '#9dff7a'; ctx.shadowBlur = 14; ctx.fillStyle = '#c9ff9a';
      const blink = Math.sin(T * 1.3) > 0.94 ? 0.3 : 1;
      for (const d of [-9, 9]) { ctx.beginPath(); ctx.ellipse(V.finX + d, surf + 22, 5, 3.4 * blink, 0, 0, 7); ctx.fill(); }
      ctx.restore();
    }
  }
  function drawFoe(k, surf) {
    const kind = stage.cfg.theme;
    if (kind === 'sea') drawShark(ctx, V.x + 10, lerp(surf + 90, sy(V.y) + 150, k), -Math.PI / 2 + 0.12, 1.05, k);
    else if (kind === 'sky') drawEagle(ctx, V.x, lerp(surf + 40, sy(V.y) + 118, k), 1.15, T * 16);
    else if (kind === 'space') drawAlien(ctx, V.x, lerp(surf + 110, sy(V.y) + 190, k), 1.1, k, T);
  }
  const optColor = o => o.pumpOut ? '#ff5a4a' : o.kind === 'dyno' ? '#ffd23f' : o.cost <= 6 ? '#7be08a' : o.cost <= 12 ? '#ffe066' : '#ffa24a';

  // 오버행 구간: 벽에서 앞으로 튀어나온 짙은 바위 덩어리
  function drawZones() {
    for (const z of stage.zones || []) {
      const x0 = CL + z.x0 * CW - 12, x1 = CL + (z.x1 + 1) * CW + 12, y0 = sy(-(z.to + 0.55) * RH), y1 = sy(-(z.from - 0.55) * RH);
      if (y1 < -60 || y0 > VH + 60) continue;
      const rnd = mulberry32(stage.seed * 13 + z.from * 101 + z.x0 * 7);
      // 울퉁불퉁한 윤곽
      const pts = [];
      for (let x = x0; x < x1; x += 34) pts.push([x, y0 + rnd() * 12 - 4]);
      for (let y = y0; y < y1; y += 38) pts.push([x1 + rnd() * 10 - 3, y]);
      for (let x = x1; x > x0; x -= 30) pts.push([x, y1 + rnd() * 16 - 2]);
      for (let y = y1; y > y0; y -= 38) pts.push([x0 - rnd() * 10 + 3, y]);
      const path = () => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); };
      ctx.save();
      // 아래쪽 벽에 드리우는 그림자 → 튀어나와 보인다
      ctx.shadowColor = 'rgba(20,10,5,.65)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 20;
      path(); ctx.fillStyle = '#6b4a3a'; ctx.fill();
      ctx.shadowColor = 'transparent';
      path(); ctx.clip();
      const g = ctx.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, '#9a6f55'); g.addColorStop(0.35, '#7a5442'); g.addColorStop(1, '#3d2a23');
      ctx.fillStyle = g; ctx.fillRect(x0 - 20, y0 - 20, x1 - x0 + 40, y1 - y0 + 40);
      // 깎인 면
      for (let i = 0; i < (x1 - x0) * (y1 - y0) / 5200; i++) {
        const cx = x0 + rnd() * (x1 - x0), cy = y0 + rnd() * (y1 - y0), s = 26 + rnd() * 42, lit = rnd() < 0.5;
        ctx.beginPath(); ctx.moveTo(cx, cy - s * 0.5); ctx.lineTo(cx + s * 0.7, cy - s * 0.1); ctx.lineTo(cx + s * 0.2, cy + s * 0.55); ctx.lineTo(cx - s * 0.6, cy + s * 0.25); ctx.closePath();
        ctx.fillStyle = lit ? 'rgba(255,225,190,.09)' : 'rgba(20,10,5,.16)'; ctx.fill();
      }
      // 가로 균열
      ctx.strokeStyle = 'rgba(25,14,10,.4)'; ctx.lineWidth = 2;
      for (let y = y0 + 30 + rnd() * 20; y < y1 - 16; y += 44 + rnd() * 40) {
        ctx.beginPath(); ctx.moveTo(x0, y);
        for (let x = x0; x <= x1; x += 30) ctx.lineTo(x, y + rnd() * 10 - 5);
        ctx.stroke();
      }
      // 위쪽은 빛을 받고, 아래쪽 턱은 깊은 그늘
      const top = ctx.createLinearGradient(0, y0, 0, y0 + 26); top.addColorStop(0, 'rgba(255,230,195,.5)'); top.addColorStop(1, 'rgba(255,230,195,0)');
      ctx.fillStyle = top; ctx.fillRect(x0 - 20, y0 - 20, x1 - x0 + 40, 46);
      const bot = ctx.createLinearGradient(0, y1 - 34, 0, y1 + 14); bot.addColorStop(0, 'rgba(10,5,3,0)'); bot.addColorStop(1, 'rgba(10,5,3,.75)');
      ctx.fillStyle = bot; ctx.fillRect(x0 - 20, y1 - 34, x1 - x0 + 40, 60);
      ctx.restore();
      path(); ctx.lineJoin = 'round'; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 3; ctx.stroke();
      ctx.textAlign = 'left';
      pill(x0 + 62, y1 - 16, `오버행 · 펌핑 ×${OVERHANG_MULT}`, '#f0d9bf', false);
    }
  }  function render(dt) {
    const shx = V.shake ? (Math.random() - 0.5) * V.shake : 0, shy = V.shake ? (Math.random() - 0.5) * V.shake : 0;
    V.shake = Math.max(0, V.shake - dt * 40);
    V.cam = lerp(V.cam, V.y, Math.min(1, dt * 5));
    ctx.save(); ctx.translate(shx, shy);
    drawSky();
    const R = stage.rows, surf = sy(-V.water * RH);
    ctx.drawImage(cliff.canvas, 0, sy(-R * RH) - cliff.top);
    drawZones();
    drawFlag(ctx, CL + COLS * CW - 40, sy(-R * RH) - 12, T);
    // 홀드
    for (const h of stage.holds) {
      if (h.type === 'summit' || V.hidden.has(h.i)) continue;
      const y = sy(hy(h));
      if (y < -40 || y > VH + 40) continue;
      drawHold(ctx, h.type, hx(h), y, isWet(h, V.water), h.i + 1);
    }
    // 고를 수 있는 홀드
    if (idle() && !G.over) {
      const pulse = 0.75 + Math.sin(T * 5) * 0.25;
      const ho = opts.find(o => o.hold === hover);
      if (ho) {
        const h = stage.holds[ho.hold];
        ctx.setLineDash([4, 6]); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(V.x, sy(V.y)); ctx.lineTo(hx(h), sy(hy(h))); ctx.stroke(); ctx.setLineDash([]);
      }
      for (const o of opts) {
        const h = stage.holds[o.hold], x = hx(h), y = h.type === 'summit' ? sy(hy(h)) + 4 : sy(hy(h)) + 2, col = optColor(o), on = o.hold === hover;
        const dim = o.kind === 'dyno' && !on;          // 다이노 후보는 고르기 전까지 흐리게
        ctx.globalAlpha = on ? 1 : dim ? 0.3 : pulse;
        ctx.beginPath(); ctx.arc(x, y, on ? 29 : dim ? 22 : 26, 0, 7);
        if (on) { ctx.fillStyle = col + '33'; ctx.fill(); }
        if (o.kind === 'dyno') ctx.setLineDash([7, 5]);
        ctx.strokeStyle = col; ctx.lineWidth = on ? 4.5 : 3; ctx.stroke(); ctx.setLineDash([]);
        ctx.globalAlpha = 1;
        const label = h.type === 'summit' && o.kind !== 'dyno' ? '정상!' : o.kind === 'dyno' ? Math.round(o.chance * 100) + '%' : '+' + o.cost;
        if (!dim) pill(x + 24, y - 24, label + (o.risk ? ' ⚠' : ''), col, on);
      }
    }
    // 힌트
    if (idle() && !G.over) hintList.forEach((hi, n) => {
      const h = stage.holds[hi], x = hx(h), y = sy(hy(h)) + 2;
      ctx.beginPath(); ctx.arc(x, y, 31 + Math.sin(T * 6) * 2, 0, 7); ctx.strokeStyle = '#6cc7ff'; ctx.lineWidth = 4; ctx.stroke();
      pill(x - 24, y - 24, String(n + 1), '#6cc7ff', true);
    });
    // 상어
    const gap = -V.y / RH - V.water, danger = gap <= 2 && !G.over;
    const sea = stage.cfg.theme === 'sea';   // 상어는 물속에서, 나머지는 차오르는 것 위로 솟는다
    if (V.bite) {
      const k = Math.sin(Math.min(1, V.bite.t) * Math.PI);
      if (sea) drawFoe(k, surf);
    } else if (surf < VH + 40) {
      const tx = danger ? V.x + Math.sin(T * 3) * 30 : VW / 2 + Math.sin(T * 0.45) * 200, nx = lerp(V.finX, tx, Math.min(1, dt * 2.5));
      if (Math.abs(nx - V.finX) > 0.05) V.finDir = nx > V.finX ? 1 : -1;
      V.finX = nx;
      if (sea) drawLurker(surf);
    }
    if (G.flow > 0) {   // 몰입: 몸 둘레에 초록빛이 돈다
      const cx = V.x, cy = sy(V.y) + 44, r = 62 + Math.sin(T * 5) * 4, g = ctx.createRadialGradient(cx, cy, 10, cx, cy, r);
      g.addColorStop(0, 'rgba(134,227,158,.45)'); g.addColorStop(1, 'rgba(134,227,158,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
    }
    drawClimber(ctx, V.x, sy(V.y), G.char, { t: T, pump: V.pump / PM(), mood: V.mood, reach: V.reach, crouch: V.crouch });
    drawRise(surf);
    if (!sea) { if (V.bite) drawFoe(Math.sin(Math.min(1, V.bite.t) * Math.PI), surf); else if (surf < VH + 40) drawLurker(surf); }
    // 입자, 글자
    for (const p of parts) { ctx.globalAlpha = Math.min(1, p.life * 2.2); ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, sy(p.y), p.size, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
    for (const t of texts) {
      ctx.globalAlpha = Math.min(1, t.life * 2); ctx.font = `800 ${t.size}px ${TEXT_FONT}`; ctx.textAlign = 'center';
      const y = sy(t.y) - (1.1 - t.life) * 34;
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(15,20,30,.85)'; ctx.lineJoin = 'round'; ctx.strokeText(t.text, t.x, y);
      ctx.fillStyle = t.color; ctx.fillText(t.text, t.x, y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    // 위험 경고
    if (danger || V.flash > 0) {
      const a = Math.max(V.flash * 0.5, danger ? 0.22 + Math.sin(T * 6) * 0.1 : 0);
      const g = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.3, VW / 2, VH / 2, VH * 0.72);
      g.addColorStop(0, 'rgba(255,40,30,0)'); g.addColorStop(1, `rgba(255,40,30,${a})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
      V.flash = Math.max(0, V.flash - dt * 2);
    }
    // 높이 표시
    const mx = VW - 20, my0 = 74, my1 = VH - 96, lo = stage.cfg.waterStart, span = R - lo;
    const my = v => lerp(my1, my0, (v - lo) / span);
    ctx.beginPath(); ctx.roundRect(mx - 6, my0 - 6, 12, my1 - my0 + 12, 6); ctx.fillStyle = 'rgba(10,20,32,.5)'; ctx.fill();
    ctx.beginPath(); ctx.roundRect(mx - 4, my(Math.min(R, V.water)), 8, my1 - my(Math.min(R, V.water)) + 4, 4); ctx.fillStyle = TH().bar; ctx.fill();
    for (const z of stage.zones || []) { ctx.fillStyle = '#c08a5e'; ctx.fillRect(mx - 9, my(z.to + 0.5), 3, my(z.from - 0.5) - my(z.to + 0.5)); }
    ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(mx - 6, my0 - 8); ctx.lineTo(mx + 7, my0 - 14); ctx.lineTo(mx - 6, my0 - 20); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(mx, my(-V.y / RH), 6.5, 0, 7); ctx.fillStyle = G.char.color; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    const over = G.turn > PAR();
    pill(112, 26, `높이 ${Math.max(0, Math.round(-V.y / RH))}/${R} · ${G.turn}턴 (목표 ${PAR()})`, over ? '#ffb3a6' : '#ffffff', true);
  }

  // ───────── 위쪽 상태 표시 ─────────
  function panel() {
    const pm = PM();
    $('pumpTxt').textContent = `${Math.round(V.pump)} / ${pm}`;
    $('pumpFill').style.width = Math.min(100, 100 * V.pump / pm) + '%';

    const vgap = -V.y / RH - V.water, chip = $('gapChip');
    chip.textContent = vgap <= 0 ? TH().gone : `${TH().rise} ${vgap.toFixed(1)}칸` + (TH().foe && idle() && !G.over ? ` · ${TH().foe} ${biteIn(G)}턴` : '');
    chip.classList.toggle('warn', vgap <= 2);
    $('restBtn').disabled = !idle() || !!G.over || !canRest(G);
    $('restTxt').textContent = inOverhang(stage, stage.holds[G.pos]) ? '오버행에서는 못 쉰다' : canRest(G) ? `한 턴 쓰고 펌핑 -${restAmount(G)}` : G.char.restOn.length > 2 ? '저그·혼 -10, 핀치 -5' : '저그·혼에서 -10';
    const sb = $('skillBtn');
    $('hintBtn').textContent = '힌트 ' + hintsLeft;
    $('hintBtn').disabled = hintsLeft <= 0 || !idle() || !!G.over;
    const on = G.sure || G.flow > 0;
    sb.classList.toggle('armed', on);
    sb.classList.toggle('used', G.skillUsed && !on);
    $('skillState').textContent = G.sure ? '준비됨! 뛸 곳을 고르자' : G.flow > 0 ? `몰입 중 · 남은 ${G.flow}턴` : G.skillUsed ? '이미 사용함' : '눌러서 설명 보기';
    for (const b of $('items').children) {
      const k = b.dataset.item, on = k === 'chalk' ? G.chalk > 0 : k === 'shoes' ? G.shoes : false;
      b.classList.toggle('armed', on);
      b.classList.toggle('empty', !G.items[k]);
      b.querySelector('.cnt').textContent = '×' + G.items[k];
      b.querySelector('i').textContent = k === 'chalk' && on ? `남은 ${G.chalk}번` : k === 'shoes' && on ? '준비됨' : ITEMS[k].short;
    }
  }

  // ───────── 아래에서 올라오는 창 ─────────
  function openSheet(html) { $('sheetBox').innerHTML = html; $('sheet').classList.add('show'); }
  function closeSheet() { $('sheet').classList.remove('show'); }
  const sheetOpen = () => $('sheet').classList.contains('show');
  const midRun = () => playing && G && !G.over && G.turn > 0;   // 한 수라도 둔 뒤에 그만두면 실패로 친다
  function openSkill() {
    if (!playing) return;
    const s = G.char.skill, k = G.char.key, ok = canSkill(G) && idle() && !G.over;
    const note = G.sure ? '이미 준비된 상태다. 다이노할 홀드를 고르자.'
      : G.flow > 0 ? `몰입 중이다. 남은 ${G.flow}턴.`
      : G.skillUsed ? '이번 단계에서 이미 썼다.'
      : ok ? (k === 'endure' ? '단계마다 한 번만 쓸 수 있다. 턴을 쓰지 않는다. 쉬어도 한 턴이 지나가니 아껴 쓰자.' : '단계마다 한 번만 쓸 수 있다.')
      : '지금은 쓸 수 없다.';
    openSheet(`<div class="eyebrow">고유 기술</div><h3 style="color:${G.char.color}">${s.name}</h3><p>${s.desc}</p><p class="note">${note}</p>
      <div class="btns"><button data-act="skill" class="skill" ${ok ? '' : 'disabled'}>사용하기</button><button data-act="close">닫기</button></div>`);
  }
  // 아이템 창: 옆에 남은 개수
  const ITEMS = {
    chalk: { name: '초크', short: '펌핑 절반 ×3', desc: `다음 ${RULES.chalkGrabs}번 잡는 홀드의 펌핑이 절반이 된다. 젖은 홀드의 불이익도 없다. 멀리 잡을 때 붙는 펌핑은 그대로다.`, done: '초크!' },
    shoes: { name: '암벽화', short: '한 칸 더 멀리', desc: '다음 한 수, 한 칸 더 멀리 그냥 잡는다. 다이노가 아니라서 실패하지 않는다. 그 거리를 쓸 때까지 유지된다.', done: '암벽화!' },
  };
  $('items').innerHTML = Object.keys(ITEMS).map(k => `<button data-item="${k}"><canvas width="72" height="72"></canvas><span><b>${ITEMS[k].name}</b><i></i></span><span class="cnt"></span></button>`).join('');
  for (const b of $('items').children) { const x = b.querySelector('canvas').getContext('2d'); x.scale(2, 2); drawItem(x, b.dataset.item, 18, 18); }
  function openItem(k) {
    if (!playing) return;
    const it = ITEMS[k], ok = canItem(G, k) && idle();
    const note = !G.items[k] ? '가진 게 없다. 지도의 상점에서 별로 산다.' : ok ? '턴을 쓰지 않는다.' : G.over ? '지금은 쓸 수 없다.' : '이미 쓰는 중이다.';
    openSheet(`<div class="eyebrow">아이템 · 남은 ${G.items[k]}개</div><h3>${it.name}</h3><p>${it.desc}</p><p class="note">${note}</p>
      <div class="btns"><button data-act="item:${k}" class="skill" ${ok ? '' : 'disabled'}>사용하기</button><button data-act="close">닫기</button></div>`);
  }
  function doItem(k) {
    if (!playing || !idle() || !useItem(G, k)) return;
    persist();   // 쓴 아이템은 실패해도 돌아오지 않는다
    hover = -1; hintFor(-1);
    float(V.x, V.y - 30, ITEMS[k].done, '#ffe9a8', 18);
    if (k === 'chalk') burst(V.x, V.y, 14, '#ffffff', 90, 120, 4);
    refresh();
  }
  function openHelp() {
    if (!playing) return;
    const C = G.char;
    const rows = ['ledge', 'horn', 'knob', 'crack', 'edge', 'sloper', 'round'].map(type =>
      `<div><canvas data-hold="${type}" width="92" height="64"></canvas><span>${HOLD[type].name} <small>${HOLD[type].desc}</small></span><b>+${moveCost(C, { type }, 1, false, false, stage.cfg.pumpScale)}</b></div>`).join('');
    const quit = midRun() ? ' (도전 -1)' : '';
    openSheet(`<div class="eyebrow">하는 법</div><h3>정상까지 올라가자</h3>
      <ul>
        <li>테두리가 뜬 홀드를 누르면 설명이 나오고, 한 번 더 누르면 이동한다.</li>
        <li><b>실선</b>은 그냥 잡기. 숫자는 쌓이는 펌핑이다. 2칸 떨어진 홀드는 펌핑이 ${RULES.farPump} 더 붙는다.</li>
        <li><b>점선</b>은 다이노. 숫자는 성공 확률이다. 멀수록 확률이 뚝 떨어지고, 실패하면 ${RULES.fallRows}칸 추락한다.</li>
        <li>펌핑이 ${PM()}에 닿으면 추락한다. <b>쉬기</b>는 한 턴을 쓰고 저그나 혼에서 펌핑을 ${RULES.restLedge} 푼다.</li>
        <li><b>오버행</b>(짙게 튀어나온 바위)에서는 펌핑이 ${OVERHANG_MULT}배로 쌓이고 쉴 수 없다.</li>
        <li>한 턴마다 ${TH().riseI} ${stage.cfg.waterRate}칸 차오른다. ${TH().foe ? `턴이 끝났을 때 ${TH().rise}까지 ${RULES.biteGap}칸 이내면 <b>${TH().foeGa} 반드시 문다</b> (펌핑 +${RULES.bitePump}, 한계를 넘으면 끝).` : '여기에는 덮치는 것이 없다. 빛에 닿으면 끝난다.'}</li>
        ${TH().foe ? `<li>위의 <b>${TH().foe} N턴</b>은 지금 높이에 머물면 N턴째에 물린다는 뜻이다.</li>` : ''}
        <li><b>별 3개</b>: 완등 / 한 번도 떨어지지 않기 / 목표 ${PAR()}턴 이내.</li>
      </ul>
      <div class="eyebrow">홀드 (${C.name} 기준 펌핑)</div><div class="legend">${rows}</div>
      <div class="btns"><button data-act="retry">처음부터 다시${quit}</button><button data-act="map">지도로${quit}</button></div>
      <div class="btns one"><button data-act="close">닫기</button></div>`);
    for (const c of $('sheetBox').querySelectorAll('canvas[data-hold]')) {
      const x = c.getContext('2d'); x.scale(1.25, 1.25);
      drawHold(x, c.dataset.hold, 37, 22, false, 3);
    }
  }
  $('sheet').addEventListener('click', e => {
    const a = e.target.closest('[data-act]');
    if (e.target.id !== 'sheet' && !a) return;
    closeSheet();
    const k = a && a.dataset.act;
    if (!k) return;
    if (k === 'skill') doSkill();
    else if (k.startsWith('item:')) doItem(k.slice(5));
    else if (k === 'gift') { takeGift(); openShop(); }
    else if (k.startsWith('buy:')) { buy(k.slice(4)); openShop(); }
    else if (k.startsWith('pick:')) { level = pickLevel; start(k.slice(5)); }
    else if (k === 'retry') { if (midRun()) loseLife(); retry(); }
    else if (k === 'map') { if (midRun()) loseLife(); toMap(); }
  });

  function showOver() {
    const why = G.over, clear = why === 'clear';
    if (!G.counted) {   // 결과는 한 번만 기록한다
      G.counted = true;
      if (clear) { save.stars[level] = Math.max(save.stars[level] || 0, G.stars); persist(); }
      else loseLife();
    }
    const sc = $('stars').getContext('2d');
    sc.clearRect(0, 0, 240, 80);
    $('stars').style.display = clear ? 'inline' : 'none';
    if (clear) for (let i = 0; i < 3; i++) drawStar(sc, 50 + i * 70, 42 - (i === 1 ? 8 : 0), i === 1 ? 30 : 25, i < G.stars);
    $('overTitle').textContent = clear ? '정상 도착!' : why === 'drown' ? TH().drown : TH().dead;
    $('overText').textContent = clear
      ? `${G.turn}턴 (목표 ${PAR()}턴) · 추락 ${G.falls}번\n별: 완등 / 추락 없이 / 목표 턴 이내`
      : `높이 ${stage.holds[G.pos].y} / ${stage.rows}에서 끝났다.\n도전 횟수 -1 (남은 ${save.lives}개)`;
    const last = level >= STAGE_COUNT;
    $('nextBtn').style.display = clear && !last ? '' : 'none';
    $('nextBtn').textContent = `다음 절벽으로 (${level + 1}단계)`;
    $('retryBtn').textContent = clear ? '다시 도전 (별 더 따기)' : '다시 도전';
    $('retryBtn').disabled = save.lives <= 0;
    $('overlay').classList.add('show');
  }

  // ───────── 입력 ─────────
  // 마우스: 올리면 설명, 누르면 이동. 터치: 한 번 누르면 설명, 같은 홀드를 한 번 더 누르면 이동.
  let touch = false;
  function holdAt(e) {
    const r = view.getBoundingClientRect(), x = (e.clientX - r.left) * VW / r.width, y = (e.clientY - r.top) * VH / r.height;
    let best = -1, bd = 36;
    for (const h of stage.holds) {
      if (V.hidden.has(h.i)) continue;
      const d = Math.hypot(x - hx(h), y - sy(hy(h)));
      if (d < bd) { bd = d; best = h.i; }
    }
    return best;
  }
  function hintFor(i) {
    const el = $('hint');
    if (!G || i < 0 || !idle() || G.over) { el.classList.remove('show'); return; }
    const h = stage.holds[i], o = opts.find(x => x.hold === i);
    const name = HOLD[h.type].name + (o && o.wet ? ' (젖음)' : '') + (inOverhang(stage, h) ? ' (오버행)' : '') + (o && G.flow > 0 && h.type !== 'summit' ? ' (몰입)' : o && G.chalk > 0 && h.type !== 'summit' ? ' (초크)' : '') + (o && o.shoe ? ' (암벽화)' : '');
    let html;
    if (!o) html = `<b>${name}</b> · 여기서는 닿지 않는다`;
    else if (o.kind === 'dyno') html = `<b>다이노!</b> ${name} · 성공 확률 <b>${Math.round(o.chance * 100)}%</b> · 실패하면 ${RULES.fallRows}칸 추락 · 펌핑 +${o.cost}`;
    else if (h.type === 'summit') html = '<b>정상!</b> 여기에 닿으면 끝';
    else html = `<b>${name}</b> · 잡은 뒤 펌핑 <b>${G.pump + o.cost}</b> / ${PM()} (+${o.cost})` + (o.risk ? ` · <span class="bad">부서질 확률 ${Math.round(o.risk * 100)}%</span>` : '');
    if (o && o.pumpOut) html += ' · <span class="bad">펌핑이 터져 추락한다!</span>';
    else if (o && h.type !== 'summit') {
      const ng = h.y - (G.water + stage.cfg.waterRate);
      html += ng <= 0 ? ` · <span class="bad">${TH().sink}</span>` : ng <= RULES.biteGap && TH().foe ? ` · <span class="bad">${TH().foe}에게 물린다!</span>` : ` · ${TH().rise}까지 ${ng.toFixed(1)}칸`;
    }
    if (o && touch) html += '<span class="go">한 번 더 누르면 이동</span>';
    el.innerHTML = html; el.classList.add('show');
  }
  view.addEventListener('pointerdown', e => { touch = e.pointerType !== 'mouse'; });
  view.addEventListener('mousemove', e => {
    if (!playing || touch) return;
    hover = holdAt(e); hintFor(hover);
    view.style.cursor = opts.some(o => o.hold === hover) ? 'pointer' : 'default';
  });
  view.addEventListener('mouseleave', () => { if (!touch) { hover = -1; hintFor(-1); } });
  view.addEventListener('click', e => {
    if (!playing || !idle() || G.over) return;
    const i = holdAt(e);
    if (touch && i !== hover) { hover = i; hintFor(i); return; }
    const o = opts.find(x => x.hold === i);
    if (!o) return;
    hover = -1; hintFor(-1);
    playEvents(act(G, o));
  });
  function doRest() { if (playing && idle() && canRest(G)) { hover = -1; hintFor(-1); playEvents(rest(G)); } }
  function doSkill() {
    if (!playing || !idle() || G.over) return;
    const k = useSkill(G);
    if (!k) return;
    hover = -1; hintFor(-1);
    if (k === 'power') float(V.x, V.y - 30, '확신의 점프!', '#ffd65a', 18);
    else { float(V.x, V.y - 30, '몰입!', '#86e39e', 20); burst(V.x, V.y + 40, 16, '#86e39e', 110, -40, 4); }
    refresh();
  }
  function retry() { tickLives(); if (save.lives <= 0) { toMap(); return; } start(G.char.key); }
  $('restBtn').onclick = doRest;
  $('skillBtn').onclick = openSkill;
  $('helpBtn').onclick = openHelp;
  $('items').addEventListener('click', e => { const b = e.target.closest('[data-item]'); if (b) openItem(b.dataset.item); });
  $('hintBtn').onclick = () => {
    if (!playing || !idle() || G.over || hintsLeft <= 0) return;
    const p = hintPath(G, 3), el = $('hint');
    el.classList.add('show');
    if (!p) { el.innerHTML = '<b>힌트</b> 그냥 잡기만으로는 길이 보이지 않는다. 다이노나 아이템을 생각해 보자'; return; }
    hintsLeft--; hintList = p.holds;
    el.innerHTML = p.rest ? '<b>힌트</b> 먼저 여기서 쉬고, 번호 순서대로 가 보자' : '<b>힌트</b> 가장 빠르고 안전한 길이다. 번호 순서대로 가 보자';
  };
  $('retryBtn').onclick = retry;
  $('nextBtn').onclick = () => { toMap(); pickChar(level + 1); };
  $('charBtn').onclick = () => toMap();
  window.addEventListener('keydown', e => {
    if (!playing || e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') closeSheet();
    else if (k === ' ') { e.preventDefault(); if (!sheetOpen()) doRest(); }
    else if (k === 'q') { if (sheetOpen()) closeSheet(); else openSkill(); }
  });

  // ───────── 저장: 진행, 별, 도전 횟수를 한곳에 모아 기기에 둔다 ─────────
  const SAVE_KEY = 'cliff-up-save-v1', STAGE_COUNT = 10, LIFE_MAX = 5, LIFE_MS = 30 * 60 * 1000;
  let save = { stars: {}, lives: LIFE_MAX, lifeAt: 0, open: false, items: { chalk: 2, shoes: 2 }, spent: 0, bonus: 0 };
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); if (s && typeof s === 'object') save = Object.assign(save, s); } catch (e) { /* 저장소를 못 쓰는 환경에서는 이번 접속 동안만 기억한다 */ }
  if (!save.items || typeof save.items !== 'object') save.items = {};
  delete save.items.tape;   // 테이핑은 없어졌다
  for (const k of ['chalk', 'shoes']) save.items[k] = Math.max(0, Math.floor(+save.items[k] || 0));
  // 별은 단계 최고 기록의 합이고, 상점에서 쓴 만큼 빠진 것이 가진 별이다
  const PRICE = { chalk: 1, shoes: 3 };
  const earned = () => Object.values(save.stars).reduce((a, b) => a + b, 0);
  const wallet = () => Math.max(0, earned() + (save.bonus || 0) - (save.spent || 0));
  function buy(k) {
    if (!PRICE[k] || wallet() < PRICE[k]) return false;
    save.spent = (save.spent || 0) + PRICE[k]; save.items[k]++; persist(); return true;
  }
  // 하루 선물: 날짜가 바뀌면 세 가지를 1개씩 받을 수 있다. 안 받은 날은 쌓이지 않는다.
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  const giftReady = () => save.giftDay !== today();
  function takeGift() {
    if (!giftReady()) return false;
    save.giftDay = today(); for (const k of Object.keys(PRICE)) save.items[k]++; persist(); return true;
  }
  function openShop() {
    const w = wallet();
    const gift = `<div class="btns one"><button data-act="gift" class="skill" ${giftReady() ? '' : 'disabled'}>${giftReady() ? '오늘의 선물 받기 (초크, 암벽화 1개씩)' : '오늘의 선물은 받았다. 내일 다시 온다.'}</button></div>`;
    const rows = Object.keys(ITEMS).map(k => `<div class="shopRow"><canvas data-item="${k}" width="72" height="72"></canvas>
      <span><b>${ITEMS[k].name}</b> <em>×${save.items[k]}</em><small>${ITEMS[k].desc}</small></span>
      <button data-act="buy:${k}" class="skill" ${w >= PRICE[k] ? '' : 'disabled'}>★ ${PRICE[k]}</button></div>`).join('');
    openSheet(`<div class="eyebrow">상점 · 가진 별 ★ ${w}</div><h3>무엇을 챙길까?</h3>${gift}${rows}
      <p class="note">아이템은 절벽에서 쓰면 사라지고, 실패해도 돌아오지 않는다. 별은 단계마다 최고 기록만큼만 얻는다.</p>
      <div class="btns one"><button data-act="close">닫기</button></div>`);
    for (const c of $('sheetBox').querySelectorAll('canvas[data-item]')) { const x = c.getContext('2d'); x.scale(2, 2); drawItem(x, c.dataset.item, 18, 18); }
  }
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* 무시 */ } }
  // 도전 횟수는 실패할 때만 줄고, 30분에 하나씩 찬다
  function tickLives() {
    if (save.lives >= LIFE_MAX) { save.lifeAt = 0; return; }
    const now = Date.now();
    if (!save.lifeAt || save.lifeAt > now) save.lifeAt = now;
    const n = Math.floor((now - save.lifeAt) / LIFE_MS);
    if (n > 0) { save.lives = Math.min(LIFE_MAX, save.lives + n); save.lifeAt = save.lives >= LIFE_MAX ? 0 : save.lifeAt + n * LIFE_MS; persist(); }
  }
  function loseLife() {
    tickLives();
    if (save.lives >= LIFE_MAX) save.lifeAt = Date.now();
    save.lives = Math.max(0, save.lives - 1);
    persist();
  }
  const unlocked = n => n === 1 || save.open || (save.stars[n - 1] || 0) > 0;

  // ───────── 지도 (단계 고르기) ─────────
  const THEME_OF = n => THEMES[stageCfg(n).theme];
  let mapMsg = '';
  function drawMap() {
    tickLives();
    const left = save.lives < LIFE_MAX ? Math.max(0, LIFE_MS - (Date.now() - save.lifeAt)) : 0;
    const mm = Math.floor(left / 60000), ss = String(Math.floor(left / 1000) % 60).padStart(2, '0');
    $('lives').innerHTML = `<b>도전</b> <span class="hearts">${'●'.repeat(save.lives)}<s>${'●'.repeat(LIFE_MAX - save.lives)}</s></span> <small>${save.lives < LIFE_MAX ? `${mm}:${ss} 뒤 +1` : '가득'}</small>`;
    $('starTotal').innerHTML = `<b class="gold">★ ${wallet()}</b> <small>모은 별 ${earned()} / ${STAGE_COUNT * 3}</small>`;
    $('shopBtn').innerHTML = `<b>상점${giftReady() ? ' · 선물 도착' : ''}</b><span>초크 ×${save.items.chalk} · 암벽화 ×${save.items.shoes}</span>`;
    const sig = save.lives + '|' + save.open + '|' + JSON.stringify(save.stars);
    if ($('map').dataset.sig !== sig) {
      $('map').dataset.sig = sig;
      $('map').innerHTML = Array.from({ length: STAGE_COUNT }, (_, i) => {
        const n = i + 1, th = THEME_OF(n), st = save.stars[n] || 0, open = unlocked(n);
        return `<button data-stage="${n}" class="${open ? '' : 'locked'}" style="--a:${th.sky[0]};--b:${th.rock[1]}">
          <b>${n}</b><small>${th.name}</small><span class="st">${open ? '★'.repeat(st) + '<s>' + '★'.repeat(3 - st) + '</s>' : '잠김'}</span></button>`;
      }).join('');
    }
    $('mapNote').textContent = mapMsg || '단계를 누르면 캐릭터를 고른다. 실패하면 도전 횟수가 하나 줄어든다.';
    $('openAll').textContent = save.open ? '시험용: 잠금 되돌리기' : '시험용: 모든 단계 열기';
  }
  let pickLevel = 1;
  function pickChar(n) {
    tickLives();
    if (n > STAGE_COUNT) return;
    if (!unlocked(n)) { mapMsg = `${n}단계는 ${n - 1}단계를 깨야 열린다.`; drawMap(); return; }
    if (save.lives <= 0) { mapMsg = '도전 횟수가 없다. 시간이 지나면 다시 찬다.'; drawMap(); return; }
    mapMsg = ''; pickLevel = n;
    const st = findStage(n), th = THEME_OF(n);
    const cards = Object.values(CHARS).map(C => {
      const dyno = Object.entries(C.dynoBase).map(([d, p]) => `${d}칸 ${Math.round(p * 100)}%`).join(', ');
      return `<button class="card" data-act="pick:${C.key}" style="--c:${C.color}"><canvas data-char="${C.key}" width="208" height="260"></canvas>
        <div><h3>${C.name}</h3><div class="tag">${C.tag}</div>
        <div class="reach"><span>그냥 잡기<b>${C.grab}칸</b></span><span>다이노<b>${dyno}</b></span><span>목표<b>${st.par[C.key]}턴</b></span></div>
        <div class="sk"><b>${C.skill.name}</b> · ${C.skill.desc}</div></div></button>`;
    }).join('');
    openSheet(`<div class="eyebrow">${n}단계 · ${th.name} · 높이 ${st.rows}칸</div><h3>누구로 오를까?</h3><div id="cards">${cards}</div>
      <div class="btns one"><button data-act="close">닫기</button></div>`);
    for (const c of $('sheetBox').querySelectorAll('canvas[data-char]')) {
      const C = CHARS[c.dataset.char], x = c.getContext('2d'); x.scale(2, 2);
      const g = x.createLinearGradient(0, 0, 0, 130); g.addColorStop(0, th.sky[0]); g.addColorStop(1, th.sky[2]);
      x.fillStyle = g; x.fillRect(0, 0, 104, 130);
      x.fillStyle = th.rock[1]; x.beginPath(); x.moveTo(8, 0); x.lineTo(98, 0); x.lineTo(104, 130); x.lineTo(2, 130); x.closePath(); x.fill();
      x.fillStyle = 'rgba(60,40,25,.12)'; for (let i = 0; i < 5; i++) { x.beginPath(); x.ellipse(14 + i * 22, 20 + (i * 47) % 100, 22, 8, 0.2, 0, 7); x.fill(); }
      drawHold(x, 'edge', 20, 70, false, 4); drawHold(x, 'knob', 88, 58, false, 2); drawHold(x, 'ledge', 52, 20, false, 1);
      drawClimber(x, 52, 20, C, { t: 0.4, pump: 0.1, scale: 1 });
    }
  }
  function toMap() { playing = false; $('play').hidden = true; $('overlay').classList.remove('show'); closeSheet(); $('select').hidden = false; drawMap(); }
  $('map').addEventListener('click', e => { const b = e.target.closest('[data-stage]'); if (b) pickChar(+b.dataset.stage); });
  $('openAll').onclick = () => { save.open = !save.open; persist(); mapMsg = ''; drawMap(); };
  $('shopBtn').onclick = () => { mapMsg = ''; openShop(); };
  $('addStars').onclick = () => { save.bonus = (save.bonus || 0) + 10; persist(); drawMap(); };
  $('fillLives').onclick = () => { save.lives = LIFE_MAX; save.lifeAt = 0; persist(); mapMsg = ''; drawMap(); };
  setInterval(() => { if (!playing) drawMap(); }, 1000);
  drawMap();

  // ───────── 루프 ─────────
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now; T += dt;
    if (playing) {
      updateAnims(dt);
      for (const p of parts) { p.life -= dt; p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
      parts = parts.filter(p => p.life > 0);
      for (const t of texts) t.life -= dt;
      texts = texts.filter(t => t.life > 0);
      render(dt); panel();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // 디버그: ?char=power&level=4&demo=8 → 자동으로 8수 진행한 상태에서 시작, &bite=1 → 덮치는 장면, &map=1 → 지도
  if (params.get('char')) {
    if (params.get('level')) level = +params.get('level');
    start(params.get('char'));
    for (let i = 0; i < (+params.get('demo') || 0) && !G.over; i++) aiStep(G);
    if (params.get('bite')) G.water = stage.holds[G.pos].y - 1.3;
    syncVisual(); V.cam = V.y;
    if (params.get('bite')) V.bite = { t: 0.45 };
    if (params.get('pick')) { toMap(); pickChar(level); }
  }
})();
