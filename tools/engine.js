// ======================================================================
//  ŠACHOVÝ ENGINE – pravidla + umělá inteligence (3 úrovně)
//  Deska je reprezentovaná jako pole 0x88 (128 políček), aby šlo
//  rychle poznat, že tah vyjel mimo desku: (pole & 0x88) != 0.
//  Figury: 1 pěšec, 2 jezdec, 3 střelec, 4 věž, 5 dáma, 6 král.
//  Bílé jsou kladné, černé záporné.
// ======================================================================
function ENGINE() {
  const board = new Int8Array(128);
  let side = 1, castle = 0, ep = -1, half = 0, full = 1, hash = 0;
  const kpos = [4, 116];                       // pozice králů [bílý, černý]
  const undoStack = [], hist = [];
  const kingIdx = c => c === 1 ? 0 : 1;

  const KN = [33, 31, 18, 14, -33, -31, -18, -14];
  const BD = [17, 15, -17, -15], RD = [16, -16, 1, -1], KG = [...BD, ...RD];
  const VAL = [0, 100, 320, 330, 500, 900, 20000];

  // tabulky pozic figur (kde figura stojí dobře) – pohled bílého, řádek 8 nahoře
  const PST = [null,
    [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
    [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
    [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
    [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
    [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
  ];
  const KMID = [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20];
  const KEND = [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50];

  // Zobrist hash – číselný „otisk“ pozice (pro paměť pozic a opakování)
  let seed = 0x2545F491;
  const r32 = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; };
  const Z = new Int32Array(13 * 128); for (let k = 0; k < Z.length; k++) Z[k] = r32();
  const ZS = r32(), ZC = new Int32Array(16), ZE = new Int32Array(128);
  for (let k = 0; k < 16; k++) ZC[k] = r32(); for (let k = 0; k < 128; k++) ZE[k] = r32();
  const zi = (p, sq) => (p + 6) * 128 + sq;

  // rošáda se ztratí, když se pohne král nebo věž
  const CM = new Uint8Array(128).fill(15);
  CM[0] = 15 & ~2; CM[7] = 15 & ~1; CM[4] = 15 & ~3; CM[112] = 15 & ~8; CM[119] = 15 & ~4; CM[116] = 15 & ~12;

  const enc = (f, t, pr, fl) => f | (t << 7) | (pr << 14) | (fl << 17);   // tah zakódovaný do čísla
  const FROM = m => m & 127, TO = m => (m >> 7) & 127, PROMO = m => (m >> 14) & 7, FLAG = m => m >> 17;
  // FLAG: 1 = braní mimochodem, 2 = rošáda, 4 = pěšec o dvě pole

  function computeHash() {
    let h = 0;
    for (let sq = 0; sq < 128; sq++) { if (sq & 0x88) { sq += 7; continue; } if (board[sq]) h ^= Z[zi(board[sq], sq)]; }
    if (side === -1) h ^= ZS; h ^= ZC[castle]; if (ep >= 0) h ^= ZE[ep];
    return h;
  }
  const sqFromName = s => (s.charCodeAt(1) - 49) * 16 + (s.charCodeAt(0) - 97);
  const sqName = sq => 'abcdefgh'[sq & 7] + ((sq >> 4) + 1);

  function load(fen) {
    board.fill(0);
    const [pos, s, c, e, h, f] = fen.split(' ');
    let rank = 7, file = 0;
    for (const ch of pos) {
      if (ch === '/') { rank--; file = 0; }
      else if (ch >= '1' && ch <= '8') file += +ch;
      else {
        const t = 'pnbrqk'.indexOf(ch.toLowerCase()) + 1, col = ch === ch.toUpperCase() ? 1 : -1, sq = rank * 16 + file;
        board[sq] = t * col; if (t === 6) kpos[kingIdx(col)] = sq; file++;
      }
    }
    side = s === 'w' ? 1 : -1;
    castle = (c.includes('K') ? 1 : 0) | (c.includes('Q') ? 2 : 0) | (c.includes('k') ? 4 : 0) | (c.includes('q') ? 8 : 0);
    ep = e === '-' ? -1 : sqFromName(e);
    half = +h || 0; full = +f || 1;
    undoStack.length = 0; hist.length = 0;
    hash = computeHash();
  }

  // je pole napadené stranou "by"?
  function attacked(sq, by) {
    if (by === 1) { if (!((sq - 15) & 0x88) && board[sq - 15] === 1) return true; if (!((sq - 17) & 0x88) && board[sq - 17] === 1) return true; }
    else { if (!((sq + 15) & 0x88) && board[sq + 15] === -1) return true; if (!((sq + 17) & 0x88) && board[sq + 17] === -1) return true; }
    for (const d of KN) { const t = sq + d; if (!(t & 0x88) && board[t] === 2 * by) return true; }
    for (const d of KG) { const t = sq + d; if (!(t & 0x88) && board[t] === 6 * by) return true; }
    for (const d of BD) { let t = sq + d; while (!(t & 0x88)) { const p = board[t]; if (p) { if (p === 3 * by || p === 5 * by) return true; break; } t += d; } }
    for (const d of RD) { let t = sq + d; while (!(t & 0x88)) { const p = board[t]; if (p) { if (p === 4 * by || p === 5 * by) return true; break; } t += d; } }
    return false;
  }
  const inCheck = c => attacked(kpos[kingIdx(c)], -c);

  // generátor tahů (pseudo-legální – kontrolu šachu řeší make + attacked)
  function gen(capsOnly) {
    const ms = [], s = side;
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      const p = board[sq]; if (!p || (p > 0 ? 1 : -1) !== s) continue;
      const t = p * s;
      if (t === 1) {
        const dir = 16 * s, startRank = s === 1 ? 1 : 6, promoRank = s === 1 ? 7 : 0, one = sq + dir;
        if (!(one & 0x88) && !board[one]) {
          if ((one >> 4) === promoRank) { if (capsOnly) ms.push(enc(sq, one, 5, 0)); else for (const pr of [5, 4, 3, 2]) ms.push(enc(sq, one, pr, 0)); }
          else if (!capsOnly) { ms.push(enc(sq, one, 0, 0)); const two = one + dir; if ((sq >> 4) === startRank && !board[two]) ms.push(enc(sq, two, 0, 4)); }
        }
        for (const d of [dir - 1, dir + 1]) {
          const tt = sq + d; if (tt & 0x88) continue;
          const q = board[tt];
          if (q && (q > 0 ? 1 : -1) === -s) {
            if ((tt >> 4) === promoRank) { for (const pr of (capsOnly ? [5] : [5, 4, 3, 2])) ms.push(enc(sq, tt, pr, 0)); }
            else ms.push(enc(sq, tt, 0, 0));
          } else if (tt === ep) ms.push(enc(sq, tt, 0, 1));
        }
      } else if (t === 2 || t === 6) {
        for (const d of (t === 2 ? KN : KG)) {
          const tt = sq + d; if (tt & 0x88) continue;
          const q = board[tt];
          if (!q) { if (!capsOnly) ms.push(enc(sq, tt, 0, 0)); }
          else if ((q > 0 ? 1 : -1) === -s) ms.push(enc(sq, tt, 0, 0));
        }
        if (t === 6 && !capsOnly) {
          if (s === 1 && sq === 4) {
            if ((castle & 1) && !board[5] && !board[6] && board[7] === 4 && !attacked(4, -1) && !attacked(5, -1) && !attacked(6, -1)) ms.push(enc(4, 6, 0, 2));
            if ((castle & 2) && !board[3] && !board[2] && !board[1] && board[0] === 4 && !attacked(4, -1) && !attacked(3, -1) && !attacked(2, -1)) ms.push(enc(4, 2, 0, 2));
          } else if (s === -1 && sq === 116) {
            if ((castle & 4) && !board[117] && !board[118] && board[119] === -4 && !attacked(116, 1) && !attacked(117, 1) && !attacked(118, 1)) ms.push(enc(116, 118, 0, 2));
            if ((castle & 8) && !board[115] && !board[114] && !board[113] && board[112] === -4 && !attacked(116, 1) && !attacked(115, 1) && !attacked(114, 1)) ms.push(enc(116, 114, 0, 2));
          }
        }
      } else {
        for (const d of (t === 3 ? BD : t === 4 ? RD : KG)) {
          let tt = sq + d;
          while (!(tt & 0x88)) {
            const q = board[tt];
            if (!q) { if (!capsOnly) ms.push(enc(sq, tt, 0, 0)); }
            else { if ((q > 0 ? 1 : -1) === -s) ms.push(enc(sq, tt, 0, 0)); break; }
            tt += d;
          }
        }
      }
    }
    return ms;
  }

  const ROOK_CASTLE = { 6: [7, 5], 2: [0, 3], 118: [119, 117], 114: [112, 115] };
  function make(m) {
    const from = FROM(m), to = TO(m), pr = PROMO(m), fl = FLAG(m), p = board[from];
    let cap = board[to];
    undoStack.push([m, cap, castle, ep, half, hash]); hist.push(hash);
    hash ^= Z[zi(p, from)];
    if (cap) hash ^= Z[zi(cap, to)];
    board[from] = 0;
    const np = pr ? pr * side : p;
    board[to] = np; hash ^= Z[zi(np, to)];
    if (fl & 1) { const cs = to - 16 * side; cap = board[cs]; hash ^= Z[zi(cap, cs)]; board[cs] = 0; undoStack[undoStack.length - 1][1] = cap; }
    if (fl & 2) { const [rf, rt] = ROOK_CASTLE[to], rk = board[rf]; board[rf] = 0; board[rt] = rk; hash ^= Z[zi(rk, rf)] ^ Z[zi(rk, rt)]; }
    if (p === 6 * side) kpos[kingIdx(side)] = to;
    hash ^= ZC[castle]; castle &= CM[from] & CM[to]; hash ^= ZC[castle];
    if (ep >= 0) hash ^= ZE[ep];
    ep = -1;
    if (fl & 4) { ep = from + 16 * side; hash ^= ZE[ep]; }
    half = (p === side || p === -side || cap) ? 0 : half + 1;
    if (side === -1) full++;
    side = -side; hash ^= ZS;
  }
  function unmake() {
    const [m, cap, c, e, h, hs] = undoStack.pop(); hist.pop();
    side = -side;
    const from = FROM(m), to = TO(m), pr = PROMO(m), fl = FLAG(m);
    const p = pr ? side : board[to];
    board[from] = p;
    if (fl & 1) { board[to] = 0; board[to - 16 * side] = cap; } else board[to] = cap;
    if (fl & 2) { const [rf, rt] = ROOK_CASTLE[to]; board[rf] = board[rt]; board[rt] = 0; }
    if (p === 6 * side) kpos[kingIdx(side)] = from;
    castle = c; ep = e; half = h; hash = hs;
    if (side === -1) full--;
  }
  const legalAfterMake = () => !attacked(kpos[kingIdx(-side)], side);
  function legal() {
    const out = [];
    for (const m of gen(false)) { make(m); if (legalAfterMake()) out.push(m); unmake(); }
    return out;
  }
  function perft(d) {
    if (d === 0) return 1;
    let n = 0;
    for (const m of gen(false)) { make(m); if (legalAfterMake()) n += perft(d - 1); unmake(); }
    return n;
  }
  function isRep() { for (let k = hist.length - 2, lim = hist.length - half; k >= 0 && k >= lim; k -= 2) if (hist[k] === hash) return true; return false; }
  function repCount() { let n = 0; for (let k = hist.length - 2, lim = hist.length - half; k >= 0 && k >= lim; k -= 2) if (hist[k] === hash) n++; return n; }
  function insufficient() {
    const minors = [], other = [];
    for (let sq = 0; sq < 128; sq++) { if (sq & 0x88) { sq += 7; continue; } const t = Math.abs(board[sq]); if (!t || t === 6) continue; if (t === 2 || t === 3) minors.push(t); else other.push(t); }
    return other.length === 0 && minors.length <= 1;
  }

  // ---------- zápis tahu (česká notace: J jezdec, S střelec, V věž, D dáma, K král) ----------
  const LET = ['', '', 'J', 'S', 'V', 'D', 'K'];
  function san(m) {
    const from = FROM(m), to = TO(m), pr = PROMO(m), fl = FLAG(m), p = Math.abs(board[from]);
    let s;
    if (fl & 2) s = (to & 7) === 6 ? 'O-O' : 'O-O-O';
    else {
      const cap = board[to] || (fl & 1);
      s = '';
      if (p !== 1) {
        s = LET[p];
        const others = legal().filter(o => o !== m && TO(o) === to && Math.abs(board[FROM(o)]) === p && !PROMO(o));
        if (others.length) {
          const sameFile = others.some(o => (FROM(o) & 7) === (from & 7)), sameRank = others.some(o => (FROM(o) >> 4) === (from >> 4));
          if (!sameFile) s += 'abcdefgh'[from & 7]; else if (!sameRank) s += (from >> 4) + 1; else s += sqName(from);
        }
      } else if (cap) s += 'abcdefgh'[from & 7];
      if (cap) s += 'x';
      s += sqName(to);
      if (pr) s += '=' + LET[pr];
    }
    make(m);
    if (inCheck(side)) s += legal().length ? '+' : '#';
    unmake();
    return s;
  }

  // ======================================================================
  //  HODNOCENÍ POZICE (kladné = lepší pro bílého)
  //  úroveň 0: jen materiál, 1: + pozice figur, 2: + dvojice střelců, zdvojení pěšci
  // ======================================================================
  function evaluate(lvl) {
    let s = 0, npm = 0, wb = 0, bb = 0;
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      const p = board[sq]; if (!p) continue;
      const t = p > 0 ? p : -p, c = p > 0 ? 1 : -1;
      if (t === 6) continue;
      s += VAL[t] * c;
      if (t !== 1) npm += VAL[t];
      if (lvl >= 1) { const r = sq >> 4, f = sq & 7; s += PST[t][c === 1 ? (7 - r) * 8 + f : r * 8 + f] * c; }
      if (t === 3) { if (c === 1) wb++; else bb++; }
    }
    if (lvl >= 1) {
      const end = npm <= 1300;
      for (const c of [1, -1]) { const k = kpos[kingIdx(c)], r = k >> 4, f = k & 7, idx = c === 1 ? (7 - r) * 8 + f : r * 8 + f; s += (end ? KEND[idx] : KMID[idx]) * c; }
    }
    if (lvl >= 2) {
      if (wb >= 2) s += 30; if (bb >= 2) s -= 30;
      for (let f = 0; f < 8; f++) {
        let w = 0, b = 0;
        for (let r = 0; r < 8; r++) { const p = board[r * 16 + f]; if (p === 1) w++; else if (p === -1) b++; }
        if (w > 1) s -= 15 * (w - 1); if (b > 1) s += 15 * (b - 1);
        if (w && !b) s += 0; // místo pro další pravidla
      }
    }
    return s;
  }

  // ======================================================================
  //  BOTI
  // ======================================================================
  const LEVELS = {
    easy:   { name: 'Lehký',   depth: 1, quies: false, ev: 0, margin: 150, random: .3, rootAll: true, time: 3000 },
    medium: { name: 'Střední', depth: 3, quies: true,  ev: 1, margin: 30,  random: 0,  rootAll: true, time: 6000 },
    hard:   { name: 'Těžký',   depth: 30, quies: true, ev: 2, tt: true, killers: true, time: 2500 },
    hint:   { name: 'Nápověda', depth: 30, quies: true, ev: 2, tt: true, killers: true, time: 1000 },
  };
  const INF = 1e9, MATE = 1e6;
  let nodes = 0, stopTime = 0, stopped = false, rootBest = 0, L = LEVELS.medium;
  const TT_SIZE = 1 << 20, TT_MASK = TT_SIZE - 1;
  const TTk = new Int32Array(TT_SIZE), TTs = new Int32Array(TT_SIZE), TTm = new Int32Array(TT_SIZE), TTd = new Int8Array(TT_SIZE), TTf = new Int8Array(TT_SIZE);
  const killers = new Int32Array(256);

  // řazení tahů: nejdřív tah z paměti, pak braní (cenná oběť levným útočníkem), proměny, „killer“ tahy
  function order(ms, ttm, ply) {
    const sc = new Float64Array(ms.length);
    for (let k = 0; k < ms.length; k++) {
      const m = ms[k];
      if (m === ttm) { sc[k] = 1e7; continue; }
      const to = TO(m), cap = board[to], fl = FLAG(m), pr = PROMO(m);
      if (cap || (fl & 1)) sc[k] = 1e6 + VAL[cap ? Math.abs(cap) : 1] * 10 - VAL[Math.abs(board[FROM(m)])] / 100;
      else if (pr) sc[k] = 9e5 + pr;
      else if (L.killers && (killers[ply * 2] === m || killers[ply * 2 + 1] === m)) sc[k] = 8e5;
    }
    const idx = Array.from(ms.keys()).sort((a, b) => sc[b] - sc[a]);
    return idx.map(k => ms[k]);
  }

  // klidové prohledávání: dohraje výměny, aby bot neskončil uprostřed braní
  function quiesce(alpha, beta, ply) {
    if ((++nodes & 2047) === 0 && Date.now() > stopTime) stopped = true;
    if (stopped) return 0;
    const stand = evaluate(L.ev) * side;
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    if (ply > 60) return stand;
    for (const m of order(gen(true), 0, ply)) {
      make(m);
      if (!legalAfterMake()) { unmake(); continue; }
      const sc = -quiesce(-beta, -alpha, ply + 1);
      unmake();
      if (stopped) return 0;
      if (sc >= beta) return sc;
      if (sc > alpha) alpha = sc;
    }
    return alpha;
  }

  // negamax s alfa-beta ořezáváním
  function search(depth, alpha, beta, ply) {
    if ((++nodes & 2047) === 0 && Date.now() > stopTime) stopped = true;
    if (stopped) return 0;
    if (ply > 0 && (half >= 100 || isRep())) return 0;
    const chk = inCheck(side);
    if (chk && ply < 24) depth++;                       // při šachu počítej o tah hlouběji
    if (depth <= 0) return L.quies ? quiesce(alpha, beta, ply) : evaluate(L.ev) * side;
    let ttm = 0;
    const idx = hash & TT_MASK;
    if (L.tt && TTk[idx] === hash) {
      ttm = TTm[idx];
      if (ply > 0 && TTd[idx] >= depth) {
        const s = TTs[idx], f = TTf[idx];
        if (f === 0 || (f === 1 && s >= beta) || (f === 2 && s <= alpha)) return s;
      }
    }
    const a0 = alpha;
    let best = -INF, bestM = 0, legalN = 0;
    for (const m of order(gen(false), ttm, ply)) {
      make(m);
      if (!legalAfterMake()) { unmake(); continue; }
      legalN++;
      const sc = -search(depth - 1, -beta, -alpha, ply + 1);
      unmake();
      if (stopped) return 0;
      if (sc > best) {
        best = sc; bestM = m;
        if (sc > alpha) {
          alpha = sc;
          if (ply === 0) rootBest = m;
          if (alpha >= beta) {
            if (L.killers && !board[TO(m)] && killers[ply * 2] !== m) { killers[ply * 2 + 1] = killers[ply * 2]; killers[ply * 2] = m; }
            break;
          }
        }
      }
    }
    if (!legalN) return chk ? -MATE + ply : 0;      // mat nebo pat
    if (L.tt) { TTk[idx] = hash; TTs[idx] = best; TTm[idx] = bestM; TTd[idx] = depth; TTf[idx] = best <= a0 ? 2 : best >= beta ? 1 : 0; }
    return best;
  }

  function think(level) {
    L = LEVELS[level];
    nodes = 0; stopped = false;
    const t0 = Date.now(); stopTime = t0 + L.time;
    const moves = legal();
    if (!moves.length) return null;
    let move, score = 0, depth = 0;
    if (L.rootAll) {
      // lehký a střední: ohodnotí každý tah zvlášť a vybere náhodně mezi „dost dobrými“
      const scored = [];
      for (const m of moves) { make(m); const s = -search(L.depth - 1, -INF, INF, 1); unmake(); scored.push([s, m]); if (stopped) break; }
      scored.sort((a, b) => b[0] - a[0]);
      const top = scored[0][0], cands = scored.filter(x => x[0] >= top - L.margin);
      const pick = Math.random() < L.random ? scored[Math.floor(Math.random() * scored.length)] : cands[Math.floor(Math.random() * cands.length)];
      move = pick[1]; score = pick[0]; depth = L.depth;
    } else {
      // těžký: postupné prohlubování – počítá do hloubky 1, 2, 3… dokud mu nedojde čas
      killers.fill(0);
      move = moves[0];
      if (full === 1 && level === 'hard') {   // malá zahajovací knihovna, ať nehraje pořád stejně
        const book = side === 1 ? ['e2e4', 'd2d4', 'c2c4', 'g1f3'] : ['e7e5', 'c7c5', 'e7e6', 'd7d5', 'g8f6'];
        const ok = moves.filter(m => book.includes(sqName(FROM(m)) + sqName(TO(m))));
        if (ok.length) return { move: ok[Math.floor(Math.random() * ok.length)], score: 0, depth: 0, nodes: 0, ms: 0, book: true };
      }
      for (let d = 1; d <= L.depth; d++) {
        rootBest = 0;
        const s = search(d, -INF, INF, 0);
        if (stopped) break;
        if (rootBest) { move = rootBest; score = s; depth = d; }
        if (Math.abs(s) > MATE - 200) break;
        if (Date.now() - t0 > L.time * .45) break;    // další hloubka by se už nestihla
      }
    }
    return { move, score: score * side, depth, nodes, ms: Date.now() - t0, mate: Math.abs(score) > MATE - 200 };
  }

  return {
    load, legal, make, unmake, san, perft, think, inCheck, repCount, insufficient, sqName, evaluate,
    FROM, TO, PROMO, FLAG,
    get board() { return board; }, get side() { return side; }, get half() { return half; },
  };
}
