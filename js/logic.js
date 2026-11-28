'use strict';
// ───────── 규칙 (화면과 무관한 순수 로직) ─────────
const COLS = 7;

const HOLD = {
  ledge:  { name: '저그',     pump: 2,  q: 0.10,  desc: '손이 통째로 들어간다. 거의 지치지 않고 쉴 수 있다' },
  horn:   { name: '혼', pump: 2, q: 0.10, desc: '뿔처럼 튀어나와 감아 쥔다. 거의 지치지 않고 쉴 수 있다' },
  knob:   { name: '핀치', pump: 6,  q: 0,     desc: '믿고 잡을 만하다' },
  crack:  { name: '금 간 핀치',  pump: 6,  q: 0,     desc: '잡을 만하지만 부서질 수 있다', breakChance: 0.2 },
  edge:   { name: '크림프', pump: 12, q: -0.12, desc: '손끝만 걸린다. 금방 지친다', bad: true },
  sloper: { name: '슬로퍼', pump: 12, q: -0.12, desc: '잡을 데 없이 둥글다. 금방 지치고 젖으면 더 나쁘다', bad: true },
  round:  { name: '포켓', pump: 16, q: -0.22, desc: '손가락 두 개만 들어간다. 가장 빨리 지친다', bad: true },
  summit: { name: '정상',        pump: 0,  q: 0.10,  desc: '여기에 닿으면 끝!' },
};

const CHARS = {
  power: {
    key: 'power', name: '파워형', tag: '멀리 뛴다. 멀수록 도박이다 (펌핑 한계 80)',
    grab: 2, dynoMax: 5, dynoBase: { 3: 0.85, 4: 0.65, 5: 0.45 },
    pumpMax: 80, pumpMult: 1, badMult: 1.3, restOn: ['ledge', 'horn'],
    skill: { name: '확신의 점프', desc: '다음 다이노가 반드시 성공한다' },
    color: '#e2543f', dark: '#a53423', build: 12, arm: 6.5, skin: '#eebd96', hair: '#2a1d16', hairStyle: 'crop',
  },
  endure: {
    key: 'endure', name: '지구력형', tag: '한 칸씩, 하지만 지치지 않는다 (펌핑 한계 100)',
    grab: 1, dynoMax: 2, dynoBase: { 2: 0.60 },
    pumpMult: 0.6, badMult: 1, restOn: ['ledge', 'horn', 'knob', 'crack'],
    skill: { name: '몰입', desc: '다음 3턴 동안 홀드를 잡아도 펌핑이 쌓이지 않는다. 오버행도, 나쁜 홀드도, 멀리 잡기도 마찬가지다' },
    color: '#3fae6a', dark: '#24804a', build: 9, arm: 4.6, skin: '#d9a47c', hair: '#1c1512', hairStyle: 'beanie',
  },
};

const RULES = {
  pumpMax: 100,
  restLedge: 10, restOther: 5,       // 쉬기: 턴을 쓰고 저그·혼에서 10, (지구력형만) 핀치에서 5가 풀린다. 횟수 제한은 없다
  itemStart: 3, chalkGrabs: 3,
  flowTurns: 3,                      // 몰입(지구력형 기술): 이만큼의 턴 동안 잡는 펌핑이 0
  farPump: 16,                       // 2칸 떨어진 홀드를 그냥 잡을 때 더 붙는 펌핑
  dynoPump: 22, wetPump: 5, wetRange: 2,
  fallRows: 3,
  biteGap: 1,                        // 턴이 끝났을 때 물까지 이 칸 이내면 상어가 반드시 문다
  bitePump: 15,                      // 물리면 쌓이는 펌핑. 한계를 넘으면 끌려 들어간다
  parSlack: 1,                       // 목표 턴 = 가장 빠른 길 + 이만큼
};
const pumpMax = C => C.pumpMax || RULES.pumpMax;

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// ───────── 단계 생성 ─────────
// 홀드가 적은 짧은 절벽에서 시작해 2칸씩 높아진다. 단계가 오를수록 나쁜 홀드가 늘고,
// 펌핑이 더 쌓이고, 물과의 시작 거리가 줄어든다. 물이 오르는 속도는 거의 그대로다.
function stageCfg(n) {
  const k = Math.min(1, (n - 1) / 9);
  const theme = n <= 3 ? 'sea' : n <= 6 ? 'sky' : n <= 9 ? 'space' : 'heaven';   // 시험판: 10단계 안에 네 세계를 모두 보여 준다
  const flavor = n % 2 ? 'power' : 'endure';   // 홀수 단계는 뛸 자리가 많고, 짝수 단계는 나쁜 홀드가 많아 버티는 쪽이 낫다
  return { n, label: n + '단계', theme, flavor, noBite: theme === 'heaven', rows: Math.min(20, 4 + n * 2), seg: 5, extras: 0.03 + 0.02 * k, bad: 0.15 + 0.15 * k + (flavor === 'endure' ? 0.08 : 0),
    waterStart: -3, waterRate: +(0.7 + 0.1 * k).toFixed(2), pumpScale: 1,
    pumpAfterFall: 0.5, salt: 40 + n, gates: n < 4 ? 0 : n < 8 ? 1 : 2 };
}
// 쉼터(저그·혼)를 가운데에 일정 간격으로 두고, 쉼터 사이마다 길을 두 갈래 낸다.
// 한쪽은 믿을 만한 길, 다른 쪽은 함정 길(처음만 좋다) · 막다른 길(중간에 끊긴다) · 점프 길(3칸이 비어 있다) 중 하나다.
function genStage(level, seed) {
  const L = stageCfg(level), rnd = mulberry32(seed * 7919 + L.salt * 104729 + 13), R = L.rows;
  const holds = [], at = new Map(), keepEmpty = new Set();
  const add = (x, y, type, path) => {
    const k = y * COLS + x;
    if (at.has(k)) return at.get(k);
    const h = { i: holds.length, x, y, type, path: !!path, broken: false };
    holds.push(h); at.set(k, h);
    return h;
  };
  const pick = w => { let x = rnd() * w.reduce((a, b) => a + b[1], 0); for (const [k, v] of w) { x -= v; if (x < 0) return k; } return w[0][0]; };
  const TYPES = {
    good: () => pick([['knob', 1 - L.bad], ['edge', L.bad * 0.4], ['sloper', L.bad * 0.35], ['round', L.bad * 0.25]]),
    trap: i => i < 2 ? 'knob' : pick([['round', 0.45], ['sloper', 0.25], ['edge', 0.2], ['knob', 0.1]]),
    dead: () => pick([['knob', 0.8], ['crack', 0.2]]),
    jump: () => 'knob',
  };
  const branch = (a, b, side, role) => {
    const lo = side < 0 ? 0 : 4, hi = side < 0 ? 2 : 6, near = side < 0 ? 2 : 4;
    const top = role === 'dead' ? b - 3 : b - 1;
    const gap = role === 'jump' ? a + 2 + Math.floor(rnd() * Math.max(1, b - a - 4)) : -9;   // gap, gap+1 줄이 빈다
    let c = near;
    for (let r = a + 1, i = 0; r <= top; r++, i++) {
      if (r === gap || r === gap + 1) { for (let x = lo; x <= hi; x++) keepEmpty.add(r * COLS + x); continue; }
      if (i > 0 && role !== 'jump' && !(role === 'dead' && i < 2)) c = Math.max(lo, Math.min(hi, c + Math.floor(rnd() * 3) - 1));
      if (role === 'dead' && i > 1) c = side < 0 ? Math.min(c, 1) : Math.max(c, 5);   // 막다른 길은 처음엔 곧다가 바깥으로 빠진다
      if (role !== 'dead' && b < R && r > gap + 2) {                                   // 쉼터(가운데)로 다시 모인다
        if (r === b - 2) c = side < 0 ? Math.max(c, 1) : Math.min(c, 5);
        if (r === b - 1) c = near;
      }
      add(c, r, TYPES[role](i), role === 'good');
    }
    if (role === 'dead') for (let r = top + 1; r < b; r++) for (let x = lo; x <= hi; x++) keepEmpty.add(r * COLS + x);
  };
  add(3, 0, 'ledge', true);
  const segs = [];
  for (let a = 0; a < R;) {
    let b = a + L.seg + (rnd() < 0.5 ? 0 : 1);
    if (R - b < 4) b = R;
    const goodSide = rnd() < 0.5 ? -1 : 1;
    branch(a, b, goodSide, 'good');
    branch(a, b, -goodSide, level < 2 ? pick([['dead', 0.5], ['trap', 0.5]]) : L.flavor === 'power' ? pick([['dead', 0.25], ['trap', 0.2], ['jump', 0.55]]) : pick([['dead', 0.45], ['trap', 0.45], ['jump', 0.1]]));
    if (b < R) add(3, b, rnd() < 0.5 ? 'ledge' : 'horn', true);
    segs.push([a, b]);
    a = b;
  }
  // 관문: 절벽 폭 전체를 가로지르는 오버행 띠. 바로 아래에 쉼터가 있다.
  const gates = segs.slice(1).filter(s => s[1] - s[0] >= 6).sort(() => rnd() - 0.5).slice(0, L.gates);
  const zones = gates.map(s => ({ from: s[0] + 2, to: s[0] + 4, x0: 0, x1: COLS - 1 }));
  for (let x = 0; x < COLS; x++) add(x, R, 'summit', true);
  for (let y = 1; y < R; y++) for (let x = 0; x < COLS; x++) {
    const k = y * COLS + x;
    if (at.has(k) || keepEmpty.has(k) || rnd() >= L.extras) continue;
    add(x, y, pick([['round', 0.3], ['sloper', 0.25], ['edge', 0.2], ['crack', 0.25]]), false);
  }
  return { level, cfg: L, seed, rows: R, holds, zones };
}

// ───────── 게임 상태 ─────────
function newGame(charKey, stage, rand, items) {
  for (const h of stage.holds) h.broken = false;
  return { char: CHARS[charKey], stage, pos: 0, pump: 0, water: stage.cfg.waterStart, turn: 0, falls: 0,
    items: items || { chalk: RULES.itemStart, shoes: RULES.itemStart }, chalk: 0, shoes: false,
    skillUsed: false, sure: false, flow: 0, over: null, stars: 0, rand: rand || Math.random };
}
const hdist = (a, b) => Math.round(Math.hypot(a.x - b.x, a.y - b.y));
const isWet = (h, water) => h.type !== 'summit' && h.y - water <= RULES.wetRange;
// 펌핑 = 홀드 값 (+ 젖음) × 캐릭터 배율, 여기에 2칸 잡기 +16 또는 다이노 +22. 가까운 홀드가 확실히 싸다
function moveCost(C, h, d, wet, dyno, scale, chalk) {
  let c = HOLD[h.type].pump + (wet && !chalk ? RULES.wetPump * (h.type === 'sloper' ? 2 : 1) : 0);   // 젖은 슬로퍼는 두 배로 나쁘다
  c *= C.pumpMult * (HOLD[h.type].bad ? C.badMult : 1) * (chalk ? 0.5 : 1);   // 초크: 홀드 값이 절반, 젖음 무시
  if (dyno) c += RULES.dynoPump;
  else if (d >= 2) c += RULES.farPump;
  return Math.round(c * (scale || 1));
}
const breakChance = h => h.type === 'crack' ? HOLD.crack.breakChance : 0;   // 부서지는 건 금 간 핀치뿐이다
function dynoChance(G, h, d) {
  const base = G.char.dynoBase[d];
  if (base === undefined) return 0;
  const c = base + HOLD[h.type].q - (isWet(h, G.water) ? 0.08 : 0) - (G.pump / pumpMax(G.char)) * 0.25;
  return Math.max(0.05, Math.min(0.95, c));
}
// 오버행: 구간 안의 홀드는 펌핑이 1.5배로 쌓이고, 거기서는 쉴 수 없다
const OVERHANG_MULT = 1.5;
function inOverhang(stage, h) { return h.type !== 'summit' && (stage.zones || []).some(z => h.y >= z.from && h.y <= z.to && h.x >= z.x0 && h.x <= z.x1); }
function costScale(stage, h) { return stage.cfg.pumpScale * (inOverhang(stage, h) ? OVERHANG_MULT : 1); }
// 지금 고를 수 있는 홀드들
function options(G) {
  if (G.over) return [];
  const C = G.char, hs = G.stage.holds, cur = hs[G.pos], out = [], PM = pumpMax(C);
  const grab = C.grab + (G.shoes ? 1 : 0), chalk = G.chalk > 0;   // 암벽화: 한 칸 더 멀리 그냥 잡는다
  for (const h of hs) {
    if (h.broken || h.i === cur.i || h.y <= G.water) continue;
    const d = hdist(cur, h);
    if (d < 1 || d > Math.max(C.dynoMax, grab)) continue;
    const wet = isWet(h, G.water) && !chalk, dyno = d > grab;
    const o = { hold: h.i, kind: dyno ? 'dyno' : 'grab', d, wet, shoe: !dyno && d > C.grab, cost: G.flow > 0 ? 0 : moveCost(C, h, d, wet, dyno, costScale(G.stage, h), chalk), risk: breakChance(h) };
    if (dyno) { o.chance = G.sure ? 1 : dynoChance(G, h, d); if (!o.chance) continue; }
    o.pumpOut = h.type !== 'summit' && G.pump + o.cost >= PM;
    out.push(o);
  }
  return out;
}
function canRest(G) { return !G.over && G.char.restOn.includes(G.stage.holds[G.pos].type) && G.pump > 0 && !inOverhang(G.stage, G.stage.holds[G.pos]); }
const restValue = (C, h) => Math.round((h.type === 'ledge' || h.type === 'horn' ? RULES.restLedge : RULES.restOther) * (C.restMult || 1));
function restAmount(G) { return Math.min(G.pump, restValue(G.char, G.stage.holds[G.pos])); }
// 지금 높이에 머물면 몇 턴째에 상어에게 물리는가
function biteIn(G) { return Math.max(1, Math.ceil((G.stage.holds[G.pos].y - G.water - RULES.biteGap) / G.stage.cfg.waterRate - 1e-9)); }

// (x, y) 근처 또는 그 아래에서 붙잡을 홀드. 물에 잠긴 홀드로는 떨어지지 않고, 수면 바로 위의 홀드를 붙잡는다.
function landing(G, x, y) {
  const dry = G.stage.holds.filter(h => !h.broken && h.type !== 'summit' && h.y > G.water + G.stage.cfg.waterRate);   // 이번 턴에 차오를 만큼은 위
  const pool = dry.filter(h => h.y <= y);
  let best = null, bd = 1e9;
  for (const h of pool.length ? pool : dry) {
    const d = Math.hypot(h.x - x, (h.y - y) * 1.5);
    if (d < bd) { bd = d; best = h; }
  }
  return best || G.stage.holds[0];
}
// 별: 완등 / 한 번도 떨어지지 않음 / 목표 턴 이내
function finish(G) {
  G.over = 'clear';
  G.stars = 1 + (G.falls === 0 ? 1 : 0) + (G.turn <= ((G.stage.par || {})[G.char.key] || 99) ? 1 : 0);
}
function endTurn(G, ev) {
  G.turn++; G.water += G.stage.cfg.waterRate;
  if (G.flow > 0) G.flow--;
  ev('water', { level: G.water });
  const gap = G.stage.holds[G.pos].y - G.water;
  if (gap <= 0) { G.over = 'drown'; ev('over', { why: 'drown' }); return; }
  if (gap <= RULES.biteGap && !G.stage.cfg.noBite) {
    G.pump += RULES.bitePump;   // 물리면 지친다. 한계를 넘으면 끌려 들어간다
    ev('bite', { amount: RULES.bitePump });
    if (G.pump >= pumpMax(G.char)) { G.over = 'bite'; ev('over', { why: 'bite' }); }
  }
}
// 홀드를 고른다 (그냥 잡기 또는 다이노). 화면이 재생할 사건 목록을 돌려준다.
function act(G, o) {
  if (G.over) return [];
  const E = [], hs = G.stage.holds, h = hs[o.hold], from = hs[G.pos], PM = pumpMax(G.char);
  const ev = (t, x) => E.push(Object.assign({ t, pump: G.pump }, x));
  G.pump += o.cost;
  if (G.chalk > 0) G.chalk--;
  if (o.shoe) G.shoes = false;
  let fell = false;
  if (o.kind === 'dyno') {
    const ok = G.sure || G.rand() < o.chance;
    G.sure = false;
    if (!ok) {
      G.falls++; G.pump = Math.min(G.pump, Math.round(PM * G.stage.cfg.pumpAfterFall));   // 떨어지면 팔이 조금 풀린다
      const land = landing(G, from.x, from.y - RULES.fallRows);
      G.pos = land.i; fell = true;
      ev('dynoFail', { target: h.i, land: land.i });
    }
  }
  if (!fell) {
    G.pos = h.i;
    if (h.type === 'summit') G.pump = Math.min(G.pump, PM);
    ev('move', { to: h.i, dyno: o.kind === 'dyno', cost: o.cost, d: o.d });
    if (h.type === 'summit') { G.turn++; finish(G); ev('clear', { stars: G.stars }); return E; }
    if (breakChance(h) && G.rand() < breakChance(h)) {
      h.broken = true; G.falls++;
      const land = landing(G, h.x, h.y - (G.rand() < 0.5 ? 1 : 2));
      G.pos = land.i;
      ev('break', { hold: h.i, land: land.i });
    } else if (G.pump >= PM) {
      G.falls++; G.pump = Math.round(PM * G.stage.cfg.pumpAfterFall);
      const land = landing(G, h.x, h.y - RULES.fallRows);
      G.pos = land.i;
      ev('pumpFall', { land: land.i });
    }
  }
  endTurn(G, ev);
  return E;
}
function rest(G) {
  if (!canRest(G)) return [];
  const E = [], ev = (t, x) => E.push(Object.assign({ t, pump: G.pump }, x));
  const v = restAmount(G);
  G.pump -= v;
  ev('rest', { amount: v });
  endTurn(G, ev);
  return E;
}
function canSkill(G) { return !G.skillUsed && !G.over; }
function useSkill(G) {
  if (!canSkill(G)) return null;
  G.skillUsed = true;
  if (G.char.key === 'power') G.sure = true;
  else G.flow = RULES.flowTurns;
  return G.char.key;
}
// 아이템. 턴을 쓰지 않는다. 초크: 다음 3번 잡는 홀드의 펌핑 절반 + 젖음 무시, 암벽화: 다음 한 수 한 칸 더 멀리
function canItem(G, key) {
  if (G.over || !(G.items[key] > 0)) return false;
  return key === 'chalk' ? G.chalk === 0 : key === 'shoes' ? !G.shoes : false;
}
function useItem(G, key) {
  if (!canItem(G, key)) return false;
  G.items[key]--;
  if (key === 'chalk') G.chalk = RULES.chalkGrabs;
  else G.shoes = true;
  return true;
}

// ───────── 길 찾기 ─────────
// 그냥 잡기와 쉬기만으로, 떨어지지도 물리지도 않고 정상에 닿는 가장 빠른 길을 찾는다.
// 턴마다 홀드별 최소 펌핑만 남기며 한 턴씩 넓혀 간다. 아이템은 쓰지 않는다고 본다.
// loose: 물리는 것과 금 간 핀치를 허용한다 (깨끗한 길이 없을 때).
function neighbors(stage, grab) {
  const cache = stage._nb || (stage._nb = {});
  if (cache[grab]) return cache[grab];
  const hs = stage.holds, nb = hs.map(() => []);
  for (const a of hs) for (const b of hs) { if (a.i === b.i || a.type === 'summit') continue; const d = hdist(a, b); if (d >= 1 && d <= grab) nb[a.i].push([b.i, d]); }
  return (cache[grab] = nb);
}
function solve(G, loose) {
  if (G.over) return null;
  const st = G.stage, hs = st.holds, C = G.char, PM = pumpMax(C), rate = st.cfg.waterRate, nb = neighbors(st, C.grab);
  const minGap = loose || st.cfg.noBite ? 0 : RULES.biteGap;
  let layer = new Map([[G.pos, { pump: G.pump, prev: null, step: null }]]);
  for (let t = 0; t < 70; t++) {
    const water = G.water + t * rate, after = water + rate, next = new Map();
    let goal = null;
    const put = (k, pump, prev, step) => { const o = next.get(k); if (!o || pump < o.pump) next.set(k, { pump, prev, step }); };
    for (const [k, node] of layer) {
      const h = hs[k];
      if (node.pump > 0 && C.restOn.includes(h.type) && !inOverhang(st, h) && h.y - after > minGap)
        put(k, Math.max(0, node.pump - restValue(C, h)), node, { rest: true });
      for (const [vi, d] of nb[h.i]) {
        const v = hs[vi];
        if (v.broken || v.y <= water || (v.type === 'crack' && !loose)) continue;
        if (v.type === 'summit') { if (!goal || node.pump < goal.pump) goal = { pump: node.pump, prev: node, step: { hold: vi } }; continue; }
        const np = node.pump + moveCost(C, v, d, isWet(v, water), false, costScale(st, v));
        if (np >= PM || v.y - after <= minGap) continue;
        put(vi, np, node, { hold: vi });
      }
    }
    if (goal) {
      const steps = [];
      for (let n = goal; n.step; n = n.prev) steps.unshift(n.step);
      return { turns: G.turn + t + 1, steps, pump: goal.pump };
    }
    if (!next.size) return null;
    layer = next;
  }
  return null;
}
// 힌트: 가장 빠르고 안전한 길의 다음 n개 홀드. 먼저 쉬어야 하면 rest가 참이다.
function hintPath(G, n) {
  const sol = solve(G) || solve(G, true);
  if (!sol) return null;
  return { rest: !!sol.steps[0].rest, holds: sol.steps.filter(s => !s.rest).slice(0, n).map(s => s.hold) };
}

// ───────── 검증용 자동 플레이 ─────────
// 신중한 사람: 매 턴 가장 빠르고 안전한 길을 다시 찾아 그대로 간다. 다이노는 길이 없을 때만 쓴다.
function aiStep(G) {
  const sol = solve(G) || solve(G, true);
  if (sol) {
    const s = sol.steps[0];
    if (s.rest) return rest(G);
    const o = options(G).find(x => x.hold === s.hold);
    if (o) return act(G, o);
  }
  if (canRest(G)) return rest(G);
  const hs = G.stage.holds, all = options(G), safe = all.filter(o => !o.pumpOut), pool = safe.length ? safe : all;
  if (!pool.length) { G.over = 'stuck'; return []; }
  const w = o => hs[o.hold].y * (o.chance || 1) - (o.risk ? 1 : 0);
  return act(G, pool.reduce((a, b) => (w(b) > w(a) ? b : a)));
}
// 뛰는 사람(파워형용): 성공 확률이 높고 훨씬 높이 올라가는 다이노가 있으면 뛴다. 4칸 이상 큰 점프에는 확신의 점프를 건다. 나머지는 신중한 사람과 같다.
let JUMP_MIN = 0.75;
function jumpStep(G) {
  const hs = G.stage.holds, sol = solve(G), nextY = sol && !sol.steps[0].rest ? hs[sol.steps[0].hold].y : hs[G.pos].y;
  const after = o => solve(Object.assign({}, G, { pos: o.hold, pump: G.pump + o.cost, water: G.water + G.stage.cfg.waterRate, turn: G.turn + 1 }));
  const good = o => hs[o.hold].type === 'summit' || after(o);
  const all = options(G).filter(o => o.kind === 'dyno' && !o.pumpOut && !o.risk && hs[o.hold].y > nextY + 1).sort((a, b) => hs[b.hold].y - hs[a.hold].y);
  if (canSkill(G) && G.char.key === 'power') {
    const big = all.find(o => o.d >= 4 && good(o));
    if (big) { useSkill(G); return act(G, options(G).find(x => x.hold === big.hold)); }
  }
  const d = all.find(o => o.chance >= JUMP_MIN && good(o));
  return d ? act(G, d) : aiStep(G);
}
// 생각 없이 오르는 사람: 닿는 홀드 중 가장 높은 것을 잡고(같으면 아무거나), 지치면 쉰다.
function naiveStep(G) {
  const hs = G.stage.holds, cur = hs[G.pos];
  if (canRest(G) && G.pump >= pumpMax(G.char) * 0.6) return rest(G);
  const grabs = options(G).filter(o => o.kind === 'grab');
  const safe = grabs.filter(o => !o.pumpOut), pool = safe.length ? safe : grabs;
  if (!pool.length) { if (canRest(G)) return rest(G); G.over = 'stuck'; return []; }
  const up = pool.filter(o => hs[o.hold].y > cur.y);
  // 막히면 덜 가 본 쪽으로 돌아 나온다
  const seen = G.seen || (G.seen = {}), cand = up.length ? up : pool, least = Math.min(...cand.map(o => seen[o.hold] || 0));
  const fresh = cand.filter(o => (seen[o.hold] || 0) === least), top = Math.max(...fresh.map(o => hs[o.hold].y)), best = fresh.filter(o => hs[o.hold].y === top);
  const o = best[Math.floor(G.rand() * best.length)];
  seen[G.pos] = (seen[G.pos] || 0) + 1;
  return act(G, o);
}
// 생각 없이 오르되 아이템은 쓰는 사람: 초크는 끊기지 않게, 암벽화는 더 높이 닿을 때.
function itemStep(G) {

  if (canItem(G, 'chalk')) useItem(G, 'chalk');
  if (canItem(G, 'shoes') && G.pump >= pumpMax(G.char) * 0.4) useItem(G, 'shoes');
  return naiveStep(G);
}
const STEPPERS = { careful: aiStep, naive: naiveStep, jump: jumpStep, items: itemStep };
function simulate(charKey, stage, runs, mode, rand, kit) {
  const step = STEPPERS[mode === true ? 'naive' : mode || 'careful'];
  const res = { clear: 0, drown: 0, skin: 0, bite: 0, stuck: 0, turns: 0, stars: 0, falls: 0, three: 0 };
  for (let i = 0; i < runs; i++) {
    const G = newGame(charKey, stage, rand, kit ? Object.assign({}, kit) : { chalk: 0, shoes: 0 });
    for (let guard = 0; !G.over && guard < 300; guard++) step(G);
    res[G.over || 'stuck']++;
    if (G.over === 'clear') { res.turns += G.turn; res.stars += G.stars; res.falls += G.falls; if (G.stars === 3) res.three++; }
  }
  const c = Math.max(1, res.clear);
  return { clear: +(res.clear / runs).toFixed(2), ends: `drown ${res.drown} bite ${res.bite + res.skin} stuck ${res.stuck}`, three: +(res.three / runs).toFixed(2), turns: +(res.turns / c).toFixed(1), stars: +(res.stars / c).toFixed(2), falls: +(res.falls / c).toFixed(2) };
}

// 단계마다 절벽은 하나이고 모든 캐릭터가 같은 절벽을 오른다.
// 모든 캐릭터에게 깨끗하게 오를 길이 있고, 생각 없이 올라서는 별 3개가 잘 안 나오는 절벽을 고른다.
// 고르는 과정에 쓰는 난수도 고정이라 누구에게나 같은 절벽이 나온다. 목표 턴(par)은 캐릭터별로 가장 빠른 길 + 1턴.
const STAGE_CACHE = {};
function findStage(level) {
  if (STAGE_CACHE[level]) return STAGE_CACHE[level];
  const keys = Object.keys(CHARS);
  let fallback = null;
  for (let s = level * 1000 + 1, n = 0; n < 300; s++, n++) {
    const st = genStage(level, s), sols = keys.map(k => solve(newGame(k, st)));
    if (sols.some(x => !x)) continue;
    st.best = {}; st.par = {};
    keys.forEach((k, i) => { st.best[k] = sols[i].turns; st.par[k] = sols[i].turns + RULES.parSlack; });
    if (!fallback) fallback = st;
    const rnd = mulberry32(s * 31 + 7), nv = keys.map(k => simulate(k, st, 10, 'naive', rnd));
    if (nv.some(r => r.three > (level < 2 ? 0.7 : 0.4)) || (level <= 3 && nv.some(r => r.clear < 0.5))) continue;
    return (STAGE_CACHE[level] = st);
  }
  if (!fallback) { fallback = genStage(level, level * 1000 + 1); fallback.unsolved = true; fallback.best = {}; fallback.par = {}; keys.forEach(k => { fallback.best[k] = fallback.par[k] = fallback.rows; }); }
  return (STAGE_CACHE[level] = fallback);
}