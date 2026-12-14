(function () {
  const STORAGE_KEY = 'shess_puzzle_stats_v1';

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
    { title: 'Royal Knight Fork (Win Q)', fen: '4k3/pppq1p1p/8/8/4N3/8/PPP2PPP/4K3 w - - 0 1', moves: ['e4f6', 'e8d8', 'f6d7'] },
    { title: 'Bishop Skewer (Win R)', fen: '5r2/8/3k4/8/8/8/8/2B3K1 w - - 0 1', moves: ['c1a3', 'd6e6', 'a3f8'] },
    { title: 'Double Check Mate!', fen: '3qkb2/3p4/8/8/4B3/8/8/4R1K1 w - - 0 1', moves: ['e4g6'] },
    { title: 'Anastasia Mate in 2', fen: '7k/4N1pp/8/7Q/8/3R4/8/6K1 w - - 0 1', moves: ['h5h7', 'h8h7', 'd3h3'] },
    { title: 'Philidor Smothered Mate in 2', fen: '5r1k/6pp/7N/8/8/1Q6/6PP/6K1 w - - 0 1', moves: ['b3g8', 'f8g8', 'h6f7'] }
  ];

  const GLYPHS = {
    wp: '♙', wn: '♘', wb: '♗', wr: '♖', wq: '♕', wk: '♔',
    bp: '♟', bn: '♞', bb: '♝', br: '♜', bq: '♛', bk: '♚'
  };

  let stats = loadStats();
  let subTab = 'play';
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
    const baseTime = playerMoves <= 1 ? 35 : playerMoves === 2 ? 48 : 65;
    const time = Math.max(15, baseTime - lgIdx * 4);
    const base = (playerMoves <= 1 ? 25 : playerMoves === 2 ? 45 : 70) + lgIdx * 5;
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

  async function fetchLivePuzzle() {
    const lgIdx = getLeague(stats.points).idx;
    const wantMinPlies = lgIdx >= 4 ? 5 : lgIdx >= 2 ? 3 : 1;
    let best = null;

    for (let i = 0; i < 3; i++) {
      try {
        const res = await fetch('https://api.chess.com/pub/puzzle/random', { cache: 'no-store' });
        if (!res.ok) continue;
        const parsed = parseChessComPuzzle(await res.json());
        if (!parsed) continue;
        if (!best || parsed.moves.length > best.moves.length) best = parsed;
        if (parsed.moves.length >= wantMinPlies) return enrichPuzzle(parsed);
      } catch {
        break;
      }
    }
    if (best) return enrichPuzzle(best);

    const pool = lgIdx >= 2
      ? FALLBACK_PUZZLES.filter((p) => p.moves.length >= 3)
      : FALLBACK_PUZZLES;
    const pick = pool[Math.floor(Math.random() * pool.length)] || FALLBACK_PUZZLES[0];
    return enrichPuzzle(pick);
  }

  async function pickNextPuzzle() {
    if (loading) return;
    stopTimer();
    active = false;
    loading = true;
    setStatus('🔄 Fetching random puzzle...', '');
    const p = await fetchLivePuzzle();
    loading = false;
    startPuzzle(p);
  }

  function startPuzzle(p) {
    stopTimer();
    cur = p;
    chess = new Chess(p.fen);
    step = 0;
    selected = null;
    legalTargets = [];
    lastMove = null;
    timeLeft = p.time;
    active = true;
    render();
    timer = setInterval(() => {
      if (!active) return stopTimer();
      timeLeft = Math.max(0, +(timeLeft - 0.1).toFixed(1));
      updateTimerUI();
      if (timeLeft <= 0) {
        active = false;
        stopTimer();
        stats.streak = 0;
        saveStats();
        setStatus('⏰ Time up! Best move: ' + cur.moves[step].slice(0, 4).toUpperCase() + '. Tap Next.', 'err');
      }
    }, 100);
  }

  function updateTimerUI() {
    const fill = document.getElementById('pz-timer-fill');
    const txt = document.getElementById('pz-timer-txt');
    if (!fill || !txt || !cur) return;
    const pct = Math.max(0, (timeLeft / cur.time) * 100);
    fill.style.width = pct + '%';
    fill.style.background = pct > 40 ? '#22c55e' : pct > 20 ? '#f59e0b' : '#ef4444';
    txt.textContent = Math.ceil(timeLeft) + 's';
  }

  function setStatus(msg, cls) {
    const el = document.getElementById('pz-status');
    if (!el) return;
    el.textContent = msg;
    el.className = 'pz-status' + (cls ? ' ' + cls : '');
  }

  function onSquareTap(sq) {
    if (!active || !chess) return;
    const piece = chess.get(sq);
    const turn = chess.turn();

    if (selected && legalTargets.includes(sq)) {
      const attempt = selected + sq;
      const expected = cur.moves[step];
      if (attempt === expected.slice(0, 4)) {
        const promo = expected[4] || 'q';
        chess.move({ from: selected, to: sq, promotion: promo });
        lastMove = { from: selected, to: sq };
        selected = null;
        legalTargets = [];
        step++;

        if (step >= cur.moves.length) {
          finishSolved();
        } else {
          renderBoard();
          setStatus('Nice! Opponent replies...', 'ok');
          setTimeout(() => {
            if (!active) return;
            const opp = cur.moves[step];
            chess.move({ from: opp.slice(0, 2), to: opp.slice(2, 4), promotion: opp[4] || 'q' });
            lastMove = { from: opp.slice(0, 2), to: opp.slice(2, 4) };
            step++;
            renderBoard();
            if (step >= cur.moves.length) finishSolved();
            else setStatus('Your turn — keep going!', '');
          }, 350);
        }
      } else {
        stats.streak = 0;
        timeLeft = Math.max(0, +(timeLeft - 5).toFixed(1));
        saveStats();
        selected = null;
        legalTargets = [];
        renderBoard();
        updateTimerUI();
        setStatus('❌ Wrong move! -5s penalty. Try again.', 'err');
      }
      return;
    }

    if (piece && piece.color === turn) {
      selected = sq;
      legalTargets = chess.moves({ square: sq, verbose: true }).map((m) => m.to);
    } else {
      selected = null;
      legalTargets = [];
    }
    renderBoard();
  }

  function finishSolved() {
    active = false;
    stopTimer();
    const prevLeague = getLeague(stats.points).idx;
    const speedBonus = Math.round((timeLeft / cur.time) * 25);
    const streakBonus = Math.min(25, stats.streak * 5);
    const earned = cur.base + speedBonus + streakBonus;

    stats.points += earned;
    stats.solved += 1;
    stats.streak += 1;
    stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
    saveStats();

    const newLeague = getLeague(stats.points);
    const promoted = newLeague.idx > prevLeague;
    render();
    setStatus(
      promoted
        ? `🎉 LEAGUE UP! Promoted to ${newLeague.cur.icon} ${newLeague.cur.name}! (+${earned} pts)`
        : `✅ Solved! +${earned} pts (${cur.base} base + ${speedBonus} speed + ${streakBonus} streak)`,
      'ok'
    );
    if (window.App?.Voice && localStorage.getItem('shess_voice') !== 'off') {
      const line = promoted
        ? `Kya baat hai bhai! ${newLeague.cur.name} league mein promote ho gaye!`
        : `Shabaash! Plus ${earned} points mil gaye!`;
      window.App.Voice.speak(line);
    }
  }

  function renderBoard() {
    const boardEl = document.getElementById('pz-board');
    if (!boardEl || !chess) return;
    const flip = cur.fen.split(' ')[1] === 'b';
    const files = flip ? ['h','g','f','e','d','c','b','a'] : ['a','b','c','d','e','f','g','h'];
    const ranks = flip ? [1,2,3,4,5,6,7,8] : [8,7,6,5,4,3,2,1];
    boardEl.innerHTML = '';

    ranks.forEach((r, ri) => {
      files.forEach((f, fi) => {
        const sq = f + r;
        const div = document.createElement('div');
        const light = (ri + fi) % 2 === 0;
        div.className = 'pz-sq ' + (light ? 'light' : 'dark');
        if (selected === sq) div.classList.add('sel');
        if (lastMove && (lastMove.from === sq || lastMove.to === sq)) div.classList.add('last');
        if (legalTargets.includes(sq)) div.classList.add('dot');
        const p = chess.get(sq);
        if (p) {
          const span = document.createElement('span');
          span.className = 'pz-piece ' + (p.color === 'w' ? 'wp' : 'bp');
          span.textContent = GLYPHS[p.color + p.type];
          div.appendChild(span);
        }
        div.onclick = () => onSquareTap(sq);
        boardEl.appendChild(div);
      });
    });
  }

  function renderLeaderboard(box) {
    const lg = getLeague(stats.points);
    const pct = lg.next
      ? Math.min(100, Math.round(((stats.points - lg.cur.min) / (lg.next.min - lg.cur.min)) * 100))
      : 100;
    const myName = localStorage.getItem('shess_chess_user') || 'You';
    const list = [...RIVALS, { name: myName + ' (You)', pts: stats.points, me: true }]
      .sort((a, b) => b.pts - a.pts);

    box.innerHTML = `
      <div class="pz-league-card">
        <div class="pz-league-top">
          <span class="pz-badge" style="color:${lg.cur.color}">${lg.cur.icon} ${lg.cur.name}</span>
          <span class="pz-pts">${stats.points} pts</span>
        </div>
        <div class="pz-prog"><div style="width:${pct}%;background:${lg.cur.color}"></div></div>
        <div class="pz-sub">${lg.next ? `${lg.next.min - stats.points} pts to ${lg.next.icon} ${lg.next.name}` : 'Top League Reached! 👑'} • Solved: ${stats.solved} • Best Streak: ${stats.bestStreak}🔥</div>
      </div>
      <div class="pz-tiers">${LEAGUES.map((l, i) => `<span class="${i === lg.idx ? 'on' : ''}">${l.icon} ${l.name}</span>`).join('')}</div>
      <div class="pz-lb-list">
        ${list.map((r, i) => {
          const rl = getLeague(r.pts).cur;
          return `<div class="pz-lb-row ${r.me ? 'me' : ''}">
            <span class="pz-rank">#${i + 1}</span>
            <span class="pz-name">${r.name}</span>
            <span class="pz-tag" style="color:${rl.color}">${rl.icon} ${rl.name}</span>
            <span class="pz-score">${r.pts}</span>
          </div>`;
        }).join('')}
      </div>
    `;
  }

  function render() {
    const root = document.getElementById('puzzle-view');
    if (!root) return;
    const lg = getLeague(stats.points);

    root.innerHTML = `
      <div class="pz-subtabs">
        <button id="pz-sub-play" class="btn ${subTab === 'play' ? 'ai-btn' : ''}">Solve Puzzles</button>
        <button id="pz-sub-lb" class="btn ${subTab === 'lb' ? 'ai-btn' : ''}">${lg.cur.icon} Leaderboard (${stats.points})</button>
      </div>
      <div id="pz-body"></div>
    `;

    document.getElementById('pz-sub-play').onclick = () => { subTab = 'play'; render(); };
    document.getElementById('pz-sub-lb').onclick = () => { subTab = 'lb'; render(); };

    const body = document.getElementById('pz-body');
    if (subTab === 'lb') {
      renderLeaderboard(body);
      return;
    }

    if (!cur) {
      body.innerHTML = '<div id="pz-status" class="pz-status">🔄 Fetching random puzzle...</div>';
      pickNextPuzzle();
      return;
    }

    const turnLabel = cur.fen.split(' ')[1] === 'w' ? 'White to move' : 'Black to move';
    const srcTag = cur.live ? '🌐 Live' : '📦 Offline';

    body.innerHTML = `
      <div class="pz-meta">
        <div><strong>${cur.title}</strong><div class="pz-sub">${srcTag} • ${cur.diff} (${cur.playerMoves}m) • ${turnLabel} • ${stats.streak}🔥</div></div>
        <div class="pz-badge" style="color:${lg.cur.color}">${lg.cur.icon} ${lg.cur.name}</div>
      </div>
      <div class="pz-timer-wrap"><div class="pz-timer-bar"><div id="pz-timer-fill"></div></div><span id="pz-timer-txt">${Math.ceil(timeLeft)}s</span></div>
      <div id="pz-status" class="pz-status">Find the best move!</div>
      <div id="pz-board" class="pz-board"></div>
      <div class="pz-actions">
        <button id="pz-hint" class="btn">💡 Hint</button>
        <button id="pz-retry" class="btn">↻ Retry</button>
        <button id="pz-next" class="btn accent">Next Puzzle →</button>
      </div>
    `;

    renderBoard();
    updateTimerUI();
    document.getElementById('pz-hint').onclick = () => {
      if (!active || !cur) return;
      const from = cur.moves[step].slice(0, 2);
      selected = from;
      legalTargets = chess.moves({ square: from, verbose: true }).map((m) => m.to);
      renderBoard();
      setStatus('💡 Hint: Move the piece on ' + from.toUpperCase(), '');
    };
    document.getElementById('pz-retry').onclick = () => startPuzzle(cur);
    document.getElementById('pz-next').onclick = () => pickNextPuzzle();
  }

  function switchMode(mode) {
    const pv = document.getElementById('puzzle-view');
    const tabA = document.getElementById('tab-mode-analysis');
    const tabP = document.getElementById('tab-mode-puzzles');
    if (!pv || !tabA || !tabP) return;

    const isPuzzle = mode === 'puzzles';
    tabA.classList.toggle('active', !isPuzzle);
    tabP.classList.toggle('active', isPuzzle);

    if (isPuzzle) {
      hiddenEls = [];
      Array.from(document.body.children).forEach((el) => {
        if (el.tagName === 'HEADER' || el.tagName === 'SCRIPT' || el.id === 'mode-tabs' || el.id === 'puzzle-view' || el.classList.contains('modal') || el.id === 'coach-drawer' || el.id === 'import-modal') return;
        if (!el.classList.contains('hidden')) {
          el.classList.add('hidden');
          hiddenEls.push(el);
        }
      });
      pv.classList.remove('hidden');
      render();
    } else {
      stopTimer();
      pv.classList.add('hidden');
      hiddenEls.forEach((el) => el.classList.remove('hidden'));
      hiddenEls = [];
    }
  }

  const tabA = document.getElementById('tab-mode-analysis');
  const tabP = document.getElementById('tab-mode-puzzles');
  if (tabA) tabA.onclick = () => switchMode('analysis');
  if (tabP) tabP.onclick = () => switchMode('puzzles');
})();
