(function () {
  const STORAGE_KEY = 'shess_puzzle_stats_v1';
  const LIVE_BANK_KEY = 'shess_live_bank_v1';
  const PIECE_URL = 'https://lichess1.org/assets/piece/cburnett/';

  const LEAGUES = [
    { name: 'Noob', min: 0, icon: '🐣', color: '#94a3b8' },
    { name: 'Beginner', min: 100, icon: '♟️', color: '#4ade80' },
    { name: 'Intermediate', min: 300, icon: '♞', color: '#38bdf8' },
    { name: 'Pro', min: 600, icon: '♜', color: '#a78bfa' },
    { name: 'Master', min: 1100, icon: '♛', color: '#f59e0b' },
    { name: 'Grandmaster', min: 2000, icon: '👑', color: '#f43f5e' }
  ];

  const RIVALS = [
    { name: 'BlunderKing99', pts: 35 },
    { name: 'PawnPusher', pts: 75 },
    { name: 'TacticalRohan', pts: 145 },
    { name: 'ForkMaster_IN', pts: 230 },
    { name: 'KnightWalker', pts: 360 },
    { name: 'CheckmateAarav', pts: 495 },
    { name: 'SicilianSniper', pts: 690 },
    { name: 'EndgameViper', pts: 920 },
    { name: 'BlitzPundit', pts: 1280 },
    { name: 'GrandShwetamBot', pts: 1680 },
    { name: 'StockfishLite', pts: 2250 },
    { name: 'MagnusClone', pts: 2850 }
  ];

  const FALLBACK_PUZZLES = [
    { title: 'Back-Rank Mate in 1', fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', moves: ['d1d8'] },
    { title: 'Scholar Strike (Mate in 1)', fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', moves: ['h5f7'] },
    { title: 'Smothered Mate in 1', fen: '6rk/6pp/7N/8/8/8/6PP/6K1 w - - 0 1', moves: ['h6f7'] },
    { title: 'Ladder Mate in 1', fen: '3k4/R7/8/8/8/8/1Q6/6K1 w - - 0 1', moves: ['b2b8'] },
    { title: 'Battery Mate on g7', fen: '5rk1/5ppp/8/8/6Q1/8/1B3PPP/6K1 w - - 0 1', moves: ['g4g7'] },
    { title: 'Black Back-Rank Mate', fen: '3r2k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1', moves: ['d8d1'] },
    { title: 'Black Battery Mate', fen: '6k1/1b3ppp/8/8/6q1/8/5PPP/5RK1 b - - 0 1', moves: ['g4g2'] },
    { title: 'Arabian Mate in 1', fen: '7k/8/5N2/8/8/8/6R1/6K1 w - - 0 1', moves: ['g2g8'] },
    { title: 'Corner Rook Mate', fen: '7k/5K2/8/8/8/8/8/R7 w - - 0 1', moves: ['a1h1'] },
    { title: 'Swallow Tail Mate', fen: '3rkr2/8/8/2B5/7Q/8/8/4K3 w - - 0 1', moves: ['h4e7'] },
    { title: 'Opera Mate in 1', fen: '3rkb2/4pp2/8/6B1/8/8/8/3R2K1 w - - 0 1', moves: ['d1d8'] },
    { title: "Boden's Mate in 1", fen: '2kr4/p2p4/8/8/5B2/8/PPP5/2K2B2 w - - 0 1', moves: ['f1a6'] },
    { title: 'Dovetail Mate in 1', fen: '8/5p2/5kp1/8/3P1P2/8/4Q3/6K1 w - - 0 1', moves: ['e2e5'] },
    { title: 'Black Smothered Mate', fen: '6k1/5ppp/8/8/8/7n/6PP/6RK b - - 0 1', moves: ['h3f2'] },
    { title: 'Promotion Checkmate', fen: '6k1/4Pppp/8/8/8/8/5PPP/4R1K1 w - - 0 1', moves: ['e7e8q'] },
    { title: 'Double Check Mate!', fen: '3qkb2/3p4/8/8/4B3/8/8/4R1K1 w - - 0 1', moves: ['e4g6'] },
    { title: 'Royal Knight Fork (Win Q)', fen: '4k3/pppq1p1p/8/8/4N3/8/PPP2PPP/4K3 w - - 0 1', moves: ['e4f6', 'e8d8', 'f6d7'] },
    { title: 'Bishop Skewer (Win R)', fen: '5r2/8/3k4/8/8/8/8/2B3K1 w - - 0 1', moves: ['c1a3', 'd6e6', 'a3f8'] },
    { title: 'Queen Fork (Win Rook)', fen: '6k1/5pp1/7p/r7/8/8/5PPP/3Q2K1 w - - 0 1', moves: ['d1d8', 'g8h7', 'd8a5'] },
    { title: 'Back-Rank Sac (Mate in 2)', fen: 'r3r1k1/5ppp/8/8/8/8/4QPPP/4R1K1 w - - 0 1', moves: ['e2e8', 'a8e8', 'e1e8'] },
    { title: 'Absolute Pin (Win Q)', fen: '4k3/8/8/4q3/1B6/8/8/R5K1 w - - 0 1', moves: ['a1e1', 'e5e1', 'b4e1'] },
    { title: 'Black Knight Fork (Win Q)', fen: '6k1/5ppp/8/8/3n4/8/5PPP/2Q2RK1 b - - 0 1', moves: ['d4e2', 'g1h1', 'e2c1'] },
    { title: 'Discovered Attack (Win Q)', fen: '6k1/7p/8/3q4/8/3B4/8/3R2K1 w - - 0 1', moves: ['d3h7', 'g8h7', 'd1d5'] },
    { title: 'Black Back-Rank Sac', fen: '4r1k1/5ppp/8/8/8/8/4qPPP/R3R1K1 b - - 0 1', moves: ['e2e1', 'a1e1', 'e8e1'] },
    { title: 'Queen Sac Mate in 2', fen: 'r1b2rk1/pppp1ppp/8/8/2B5/5Q2/PPP2PPP/R3R1K1 w - - 0 1', moves: ['f3f7', 'f8f7', 'e1e8'] },
    { title: 'Endgame Rook Skewer', fen: '8/r5k1/8/8/8/8/8/6KR w - - 0 1', moves: ['h1h7', 'g7g6', 'h7a7'] },
    { title: 'Endgame Knight Fork', fen: '8/8/5k2/5n2/8/8/2R3K1/8 b - - 0 1', moves: ['f5e3', 'g2f3', 'e3c2'] },
    { title: 'Anastasia Mate in 2', fen: '7k/4N1pp/8/7Q/8/3R4/8/6K1 w - - 0 1', moves: ['h5h7', 'h8h7', 'd3h3'] },
    { title: 'Philidor Smothered Mate', fen: '5r1k/6pp/7N/8/8/1Q6/6PP/6K1 w - - 0 1', moves: ['b3g8', 'f8g8', 'h6f7'] }
  ];

  let stats = loadStats();
  let liveBank = loadLiveBank();
  let liveQueue = [];
  let seenRandom = new Set();
  let lastLiveFetchAt = 0;
  let prefetchTimer = null;

  let subTab = 'drills';
  let habitFilter = 'all';
  let chess = null;
  let cur = null;
  let step = 0;
  let selected = null;
  let legalTargets = [];
  let lastMove = null;
  let timeLeft = 0;
  let timer = null;
  let active = false;
  let loading = false;
  let hadMistake = false;
  let hiddenEls = [];

  function loadStats() {
    try {
      const s = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return {
        points: Number(s.points) || 0,
        solved: Number(s.solved) || 0,
        streak: Number(s.streak) || 0,
        bestStreak: Number(s.bestStreak) || 0
      };
    } catch {
      return { points: 0, solved: 0, streak: 0, bestStreak: 0 };
    }
  }

  function saveStats() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  }

  function loadLiveBank() {
    try {
      const arr = JSON.parse(localStorage.getItem(LIVE_BANK_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function addToLiveBank(p) {
    if (!p || !p.fen || liveBank.some((x) => x.fen === p.fen)) return;
    liveBank.unshift(p);
    if (liveBank.length > 60) liveBank = liveBank.slice(0, 60);
    try { localStorage.setItem(LIVE_BANK_KEY, JSON.stringify(liveBank)); } catch {}
  }

  function getLeague(pts) {
    let idx = 0;
    for (let i = 0; i < LEAGUES.length; i++) {
      if (pts >= LEAGUES[i].min) idx = i;
    }
    return { idx, cur: LEAGUES[idx], next: LEAGUES[idx + 1] || null };
  }

  function stopTimer() {
    clearInterval(timer);
    timer = null;
  }

  function enrichPuzzle(raw) {
    const lgIdx = getLeague(stats.points).idx;
    const playerMoves = Math.ceil(raw.moves.length / 2);
    const diff = playerMoves <= 1 ? 'Easy' : playerMoves === 2 ? 'Medium' : 'Hard';
    const baseTime = raw.isDrill ? (playerMoves <= 1 ? 45 : 60) : (playerMoves <= 1 ? 35 : playerMoves === 2 ? 48 : 65);
    const time = Math.max(15, baseTime - (raw.isDrill ? 0 : lgIdx * 4));
    const base = raw.isDrill
      ? (raw.cls === 'blunder' ? 40 : 30)
      : (playerMoves <= 1 ? 25 : playerMoves === 2 ? 45 : 70) + lgIdx * 5;
    return { ...raw, diff, time, base, playerMoves };
  }

  function parseChessComPuzzle(data) {
    if (!data || !data.fen || !data.pgn) return null;
    try {
      const tmp = new Chess(data.fen);
      let body = data.pgn
        .replace(/\[[^\]]*\]/g, ' ')
        .replace(/\{[^}]*\}/g, ' ')
        .replace(/\([^)]*\)/g, ' ');
      const tokens = body
        .replace(/\d+\.+/g, ' ')
        .replace(/1-0|0-1|1\/2-1\/2|\*/g, ' ')
        .replace(/[!?]+/g, '')
        .trim()
        .split(/\s+/)
        .filter(Boolean);

      const uci = [];
      for (const tok of tokens) {
        const m = tmp.move(tok, { sloppy: true });
        if (!m) break;
        uci.push(m.from + m.to + (m.promotion || ''));
      }
      if (!uci.length) return null;
      return {
        title: (data.title || 'Live Random Tactic').slice(0, 38),
        fen: data.fen,
        moves: uci,
        live: true
      };
    } catch {
      return null;
    }
  }

  async function fetchOneChessCom() {
    lastLiveFetchAt = Date.now();
    try {
      const res = await fetch('https://api.chess.com/pub/puzzle/random', { cache: 'no-store' });
      if (!res.ok) return null;
      const parsed = parseChessComPuzzle(await res.json());
      if (parsed) addToLiveBank(parsed);
      return parsed;
    } catch {
      return null;
    }
  }

  function schedulePrefetch() {
    clearTimeout(prefetchTimer);
    if (liveQueue.length >= 3) return;
    const wait = Math.max(2000, 16500 - (Date.now() - lastLiveFetchAt));
    prefetchTimer = setTimeout(async () => {
      const p = await fetchOneChessCom();
      if (p && !seenRandom.has(p.fen) && !liveQueue.some((q) => q.fen === p.fen)) {
        liveQueue.push(p);
      }
    }, wait);
  }

  async function fetchLivePuzzle() {
    while (liveQueue.length) {
      const q = liveQueue.shift();
      if (!seenRandom.has(q.fen)) {
        schedulePrefetch();
        return enrichPuzzle(q);
      }
    }

    if (Date.now() - lastLiveFetchAt >= 16000) {
      const live = await fetchOneChessCom();
      if (live && !seenRandom.has(live.fen)) {
        schedulePrefetch();
        return enrichPuzzle(live);
      }
    }

    schedulePrefetch();

    const lgIdx = getLeague(stats.points).idx;
    const allPool = [...liveBank, ...FALLBACK_PUZZLES];
    let candidates = allPool.filter((p) => !seenRandom.has(p.fen));

    if (!candidates.length) {
      const curFen = cur && !cur.isDrill ? cur.fen : null;
      seenRandom.clear();
      if (curFen) seenRandom.add(curFen);
      candidates = allPool.filter((p) => !seenRandom.has(p.fen));
    }

    const tierPool = lgIdx >= 2 ? candidates.filter((p) => p.moves.length >= 3) : candidates;
    const finalPool = tierPool.length ? tierPool : candidates;
    const pick = finalPool[Math.floor(Math.random() * finalPool.length)] || FALLBACK_PUZZLES[0];
    return enrichPuzzle(pick);
  }

  function loadPersonalDrill(excludeId) {
    if (!window.App?.Memory) return false;
    const d = window.App.
