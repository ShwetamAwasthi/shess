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
    { name: 'BlunderKing99', pts: 35 }, { name: 'PawnPusher', pts: 75 },
    { name: 'TacticalRohan', pts: 145 }, { name: 'ForkMaster_IN', pts: 230 },
    { name: 'KnightWalker', pts: 360 }, { name: 'CheckmateAarav', pts: 495 },
    { name: 'SicilianSniper', pts: 690 }, { name: 'EndgameViper', pts: 920 },
    { name: 'BlitzPundit', pts: 1280 }, { name: 'GrandShwetamBot', pts: 1680 },
    { name: 'StockfishLite', pts: 2250 }, { name: 'MagnusClone', pts: 2850 }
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
  let timedOut = false;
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
    } catch { return { points: 0, solved: 0, streak: 0, bestStreak: 0 }; }
  }

  function saveStats() { localStorage.setItem(STORAGE_KEY, JSON.stringify(stats)); }

  function loadLiveBank() {
    try {
      const arr = JSON.parse(localStorage.getItem(LIVE_BANK_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }

  function addToLiveBank(p) {
    if (!p || !p.fen || liveBank.some((x) => x.fen === p.fen)) return;
    liveBank.unshift(p);
    if (liveBank.length > 60) liveBank = liveBank.slice(0, 60);
    try { localStorage.setItem(LIVE_BANK_KEY, JSON.stringify(liveBank)); } catch {}
  }

  function getLeague(pts) {
    let idx = 0;
    for (let i = 0; i < LEAGUES.length; i++) if (pts >= LEAGUES[i].min) idx = i;
    return { idx, cur: LEAGUES[idx], next: LEAGUES[idx + 1] || null };
  }

  function stopTimer() { clearInterval(timer); timer = null; }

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
      let body = data.pgn.replace(/\[[^\]]*\]/g, ' ').replace(/\{[^}]*\}/g, ' ').replace(/\([^)]*\)/g, ' ');
      const tokens = body.replace(/\d+\.+/g, ' ').replace(/1-0|0-1|1\/2-1\/2|\*/g, ' ').replace(/[!?]+/g, '').trim().split(/\s+/).filter(Boolean);
      const uci = [];
      for (const tok of tokens) {
        const m = tmp.move(tok, { sloppy: true });
        if (!m) break;
        uci.push(m.from + m.to + (m.promotion || ''));
      }
      if (!uci.length) return null;
      return { title: (data.title || 'Live Random Tactic').slice(0, 38), fen: data.fen, moves: uci, live: true };
    } catch { return null; }
  }

  async function fetchOneChessCom() {
    lastLiveFetchAt = Date.now();
    try {
      const res = await fetch('https://api.chess.com/pub/puzzle/random', { cache: 'no-store' });
      if (!res.ok) return null;
      const parsed = parseChessComPuzzle(await res.json());
      if (parsed) addToLiveBank(parsed);
      return parsed;
    } catch { return null; }
  }

  function schedulePrefetch() {
    clearTimeout(prefetchTimer);
    if (liveQueue.length >= 3) return;
    const wait = Math.max(2000, 16500 - (Date.now() - lastLiveFetchAt));
    prefetchTimer = setTimeout(async () => {
      const p = await fetchOneChessCom();
      if (p && !seenRandom.has(p.fen) && !liveQueue.some((q) => q.fen === p.fen)) liveQueue.push(p);
    }, wait);
  }

  async function fetchLivePuzzle() {
    while (liveQueue.length) {
      const q = liveQueue.shift();
      if (!seenRandom.has(q.fen)) { schedulePrefetch(); return enrichPuzzle(q); }
    }
    if (Date.now() - lastLiveFetchAt >= 16000) {
      const live = await fetchOneChessCom();
      if (live && !seenRandom.has(live.fen)) { schedulePrefetch(); return enrichPuzzle(live); }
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
  function flashBoard(cls) {
    const b = document.getElementById('pz-board');
    if (!b) return;
    b.classList.remove('pz-shake', 'pz-solved');
    void b.offsetWidth;
    b.classList.add(cls);
  }

  function loadPersonalDrill(excludeId) {
    if (!window.App?.Memory) return false;
    const d = window.App.Memory.getNextDrill(habitFilter, excludeId);
    if (!d) { cur = null; active = false; stopTimer(); render(); return false; }
    startPuzzle(enrichPuzzle({
      isDrill: true, drillId: d.id, title: `vs ${d.vs} • Move ${d.moveNum}`,
      fen: d.fen, moves: d.moves, playedSan: d.playedSan, bestSan: d.bestSan,
      habit: d.habit, cls: d.cls, level: d.level || 0, isEarly: d.isEarly
    }));
    return true;
  }

  async function pickNextPuzzle() {
    if (subTab === 'drills') { loadPersonalDrill(cur?.drillId); return; }
    if (loading) return;
    stopTimer();
    active = false;
    loading = true;
    setStatus('🔄 Loading next puzzle...', '');
    const p = await fetchLivePuzzle();
    loading = false;
    startPuzzle(p);
  }

  function startPuzzle(p) {
    stopTimer();
    cur = p;
    if (!p.isDrill) seenRandom.add(p.fen);
    chess = new Chess(p.fen);
    step = 0;
    selected = null;
    legalTargets = [];
    lastMove = null;
    timeLeft = p.time;
    hadMistake = false;
    timedOut = false;
    active = true;
    render();
    timer = setInterval(() => {
      if (!active) return stopTimer();
      timeLeft = Math.max(0, +(timeLeft - 0.1).toFixed(1));
      updateTimerUI();
      if (timeLeft <= 0) {
        timedOut = true;
        hadMistake = true;
        stopTimer();
        stats.streak = 0;
        saveStats();
        updateTimerUI();
        setStatus('⏰ Time up! You can still solve it for practice (0 pts).', 'err');
      }
    }, 100);
  }

  function updateTimerUI() {
    const fill = document.getElementById('pz-timer-fill');
    const txt = document.getElementById('pz-timer-txt');
    const wrap = document.querySelector('.pz-timer-wrap');
    if (!fill || !txt || !cur) return;
    const pct = Math.max(0, (timeLeft / cur.time) * 100);
    fill.style.width = pct + '%';
    fill.style.background = pct > 40 ? '#22c55e' : pct > 20 ? '#f59e0b' : '#ef4444';
    txt.textContent = timedOut ? '0s' : Math.ceil(timeLeft) + 's';
    if (wrap) wrap.classList.toggle('low', active && !timedOut && timeLeft > 0 && timeLeft <= 7);
  }

  function setStatus(msg, cls) {
    const el = document.getElementById('pz-status');
    if (!el) return;
    el.textContent = msg;
    el.className = 'pz-status' + (cls ? ' ' + cls : '');
    void el.offsetWidth;
    el.classList.add('pop');
  }

  function speakWin(earned, promoted, leagueName, isDrill, mastered, wasTimeout) {
    if (!window.App?.Voice || localStorage.getItem('shess_voice') === 'off') return;
    const p = window.App.Voice.getPersona ? window.App.Voice.getPersona() : 'desi';
    let line = '';
    if (wasTimeout) {
      line = p === 'desi' ? 'Sahi move dhoondha bhai! Time khatam tha toh zero points, next mein speed dikha!'
        : p === 'brutal' ? 'Correct, but too slow. Zero points—be faster next puzzle.'
        : p === 'hype' ? 'YOU FOUND IT! Zero points on the clock, now speed up for the next one!'
        : 'Nice find! Zero points since time expired—you got the next one!';
    } else if (promoted) {
      line = p === 'desi' ? `Kya baat hai bhai! ${leagueName} league mein promote ho gaye!`
        : p === 'brutal' ? `Finally promoted to ${leagueName}. Do not slip back down.`
        : p === 'hype' ? `UNBELIEVABLE! Promoted to the ${leagueName} League!`
        : `Awesome work! Promoted to ${leagueName} League!`;
    } else if (isDrill && mastered) {
      line = p === 'desi' ? 'Ek number bhai! Apna purana blunder permanently fix kar diya!'
        : p === 'brutal' ? 'Good. You finally stopped repeating that blunder.'
        : p === 'hype' ? 'REDEMPTION! That old blunder is officially mastered!'
        : 'Nice! You mastered that mistake from your own game!';
    } else {
      line = p === 'desi' ? `Shabaash! Plus ${earned} points mil gaye!`
        : p === 'brutal' ? `Correct. Plus ${earned} points. Keep going.`
        : p === 'hype' ? `BRILLIANT FIND! Plus ${earned} points on the board!`
        : `Clean solve! Plus ${earned} points.`;
    }
    window.App.Voice.speak(line);
  }

  function onSquareTap(sq) {
    if (window.App?.unlockVoice) window.App.unlockVoice();
    if (!active || !chess) return;
    const piece = chess.get(sq);
    const turn = chess.turn();

    if (selected && legalTargets.includes(sq)) {
      const attempt = selected + sq;
      const expected = cur.moves[step];
      const isExpected = attempt === expected.slice(0, 4);
      const probe = new Chess(chess.fen());
      const testMv = probe.move({ from: selected, to: sq, promotion: isExpected ? (expected[4] || 'q') : 'q' });
      const isAltMate = !!(testMv && probe.in_checkmate());

      if (isExpected || isAltMate) {
        const promo = isExpected ? (expected[4] || 'q') : 'q';
        const mv = chess.move({ from: selected, to: sq, promotion: promo });
        if (window.App?.playMoveSound) window.App.playMoveSound(mv);
        lastMove = { from: selected, to: sq };
        selected = null;
        legalTargets = [];
        step++;

        if (isAltMate || step >= cur.moves.length) {
          finishSolved();
        } else {
          renderBoard(lastMove);
          setStatus(timedOut ? 'Good move! Opponent replies (0 pts practice)...' : 'Nice! Opponent replies...', 'ok');
          setTimeout(() => {
            if (!active) return;
            const opp = cur.moves[step];
            const omv = chess.move({ from: opp.slice(0, 2), to: opp.slice(2, 4), promotion: opp[4] || 'q' });
            if (window.App?.playMoveSound) window.App.playMoveSound(omv);
            lastMove = { from: opp.slice(0, 2), to: opp.slice(2, 4) };
            step++;
            renderBoard(lastMove);
            if (step >= cur.moves.length) finishSolved();
            else setStatus(timedOut ? 'Your turn — finish for practice (0 pts)!' : 'Your turn — keep going!', '');
          }, 350);
        }
      } else {
        hadMistake = true;
        stats.streak = 0;
        if (!timedOut) timeLeft = Math.max(0, +(timeLeft - 5).toFixed(1));
        saveStats();
        selected = null;
        legalTargets = [];
        renderBoard();
        updateTimerUI();
        flashBoard('pz-shake');
        setStatus(timedOut ? '❌ Wrong move! Keep trying (0 pts practice).' : '❌ Wrong move! -5s penalty. Try again.', 'err');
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
    let updatedDrill = null;
    let masteredNow = false;

    if (cur.isDrill && window.App?.Memory) {
      const prevLevel = cur.level || 0;
      updatedDrill = window.App.Memory.recordDrillResult(cur.drillId, !hadMistake && !timedOut);
      if (updatedDrill) {
        cur.level = updatedDrill.level;
        masteredNow = updatedDrill.level >= 3 && prevLevel < 3;
      }
    }

    let earned = 0;
    let promoted = false;
    let newLeague = getLeague(stats.points);

    if (!timedOut) {
      const speedBonus = Math.round((timeLeft / cur.time) * 25);
      const streakBonus = Math.min(25, stats.streak * 5);
      const masteryBonus = masteredNow ? 15 : 0;
      earned = cur.base + speedBonus + streakBonus + masteryBonus;
      stats.points += earned;
      stats.solved += 1;
      stats.streak += 1;
      stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
      saveStats();
      newLeague = getLeague(stats.points);
      promoted = newLeague.idx > prevLeague;
    }

    render(lastMove);
    flashBoard('pz-solved');

    let msg = '';
    if (timedOut) {
      msg = '✅ Solved for practice! (+0 pts — time ran out)';
    } else if (promoted) {
      msg = `🎉 LEAGUE UP! Promoted to ${newLeague.cur.icon} ${newLeague.cur.name}! (+${earned} pts)`;
    } else if (cur.isDrill) {
      if (masteredNow) msg = `🏆 Blunder Mastered (3/3)! +${earned} pts`;
      else if (hadMistake) msg = `✅ Solved (+${earned} pts) — solve cleanly next time to level up!`;
      else {
        const nextTxt = cur.level === 1 ? '12h' : cur.level === 2 ? '3 days' : '14 days';
        msg = `✅ Clean fix! Mastery ${cur.level}/3 • Next review in ${nextTxt} (+${earned} pts)`;
      }
    } else {
      msg = `✅ Solved! +${earned} pts`;
    }
    setStatus(msg, 'ok');
    speakWin(earned, promoted, newLeague.cur.name, cur.isDrill, masteredNow, timedOut);
  }

  function renderBoard(animMove) {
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
        div.dataset.sq = sq;
        if (selected === sq) div.classList.add('sel');
        if (lastMove && (lastMove.from === sq || lastMove.to === sq)) div.classList.add('last');
        if (legalTargets.includes(sq)) div.classList.add(chess.get(sq) ? 'cap' : 'dot');

        if (fi === 0) {
          const rk = document.createElement('span');
          rk.className = 'coord rank';
          rk.textContent = r;
          div.appendChild(rk);
        }
        if (ri === 7) {
          const fl = document.createElement('span');
          fl.className = 'coord file';
          fl.textContent = f;
          div.appendChild(fl);
        }

        const p = chess.get(sq);
        if (p) {
          const code = p.color + p.type.toUpperCase();
          const img = document.createElement('img');
          img.className = 'pz-piece-img';
          img.src = `${PIECE_URL}${code}.svg`;
          img.alt = code;
          div.appendChild(img);
        }
        div.onclick = () => onSquareTap(sq);
        boardEl.appendChild(div);
      });
    });

    if (animMove && window.App?.animatePieceGlide) {
      window.App.animatePieceGlide(boardEl, animMove);
    }
  }

  function renderMasteryDots(level) {
    let html = '<span class="pz-mastery" title="Mastery level (3 clean solves = Mastered)">';
    for (let i = 0; i < 3; i++) html += `<span class="pz-dot ${i < level ? 'on' : ''}"></span>`;
    return html + '</span>';
  }

  function renderLeaderboard(box) {
    const lg = getLeague(stats.points);
    const pct = lg.next ? Math.min(100, Math.round(((stats.points - lg.cur.min) / (lg.next.min - lg.cur.min)) * 100)) : 100;
    const myName = localStorage.getItem('cc_user') || localStorage.getItem('shess_chess_user') || 'You';
    const list = [...RIVALS, { name: myName + ' (You)', pts: stats.points, me: true }].sort((a, b) => b.pts - a.pts);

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
            <span class="pz-rank">#${i + 1}</span><span class="pz-name">${r.name}</span>
            <span class="pz-tag" style="color:${rl.color}">${rl.icon} ${rl.name}</span>
            <span class="pz-score">${r.pts}</span>
          </div>`;
        }).join('')}
      </div>`;
  }

  function renderDrillsHeader() {
    if (!window.App?.Memory) return '';
    const ds = window.App.Memory.getDrillStats();
    const topW = window.App.Memory.getTopWeakness();
    const drills = window.App.Memory.getDrills();
    if (!drills.length) return '';
    const habits = [...new Set(drills.map((d) => d.habit))];
    const chips = ['all', ...habits].map((h) => `<button class="pz-chip ${habitFilter === h ? 'on' : ''}" data-habit="${h}">${h === 'all' ? `All (${drills.length})` : h}</button>`).join('');
    return `
      <div class="pz-weak-banner">
        <div class="pz-weak-title">${topW ? `🎯 Top Weakness: ${topW.habit}` : '🎯 Personal Blunder Bank'}</div>
        <div class="pz-sub">${ds.due} due now • ${ds.mastered}/${ds.total} mastered</div>
      </div>
      <div class="pz-chips">${chips}</div>`;
  }

  function render(animMove) {
    const root = document.getElementById('puzzle-view');
    if (!root) return;
    const lg = getLeague(stats.points);
    const ds = window.App?.Memory ? window.App.Memory.getDrillStats() : { total: 0, due: 0, mastered: 0 };

    root.innerHTML = `
      <div class="pz-subtabs">
        <button id="pz-sub-drills" class="btn ${subTab === 'drills' ? 'ai-btn' : ''}">🎯 My Drills${ds.due ? ` (${ds.due})` : ''}</button>
        <button id="pz-sub-play" class="btn ${subTab === 'play' ? 'ai-btn' : ''}">🌐 Random</button>
        <button id="pz-sub-lb" class="btn ${subTab === 'lb' ? 'ai-btn' : ''}">${lg.cur.icon} ${stats.points}</button>
      </div>
      <div id="pz-body"></div>`;

    document.getElementById('pz-sub-drills').onclick = () => { subTab = 'drills'; if (!cur || !cur.isDrill) loadPersonalDrill(); else render(); };
    document.getElementById('pz-sub-play').onclick = () => { subTab = 'play'; if (!cur || cur.isDrill) { cur = null; render(); } else render(); };
    document.getElementById('pz-sub-lb').onclick = () => { stopTimer(); subTab = 'lb'; render(); };

    const body = document.getElementById('pz-body');
    if (subTab === 'lb') { renderLeaderboard(body); return; }

    if (subTab === 'drills' && (!cur || !cur.isDrill)) {
      if (!ds.total) {
        body.innerHTML = `<div class="pz-empty"><strong>No personal drills yet</strong><p class="pz-sub">Load any Chess.com game and tap <b>Analyze</b>. Shess will turn every mistake and blunder into a spaced-repetition drill right here.</p><button id="pz-go-analysis" class="btn accent full">Go to Analysis</button></div>`;
        document.getElementById('pz-go-analysis').onclick = () => switchMode('analysis');
        return;
      }
      loadPersonalDrill();
      return;
    }

    if (subTab === 'play' && (!cur || cur.isDrill)) {
      body.innerHTML = '<div id="pz-status" class="pz-status">🔄 Loading random puzzle...</div>';
      pickNextPuzzle();
      return;
    }

    const turnLabel = cur.fen.split(' ')[1] === 'w' ? 'White to move' : 'Black to move';
    const srcTag = cur.isDrill
      ? `📌 ${cur.habit}${cur.isEarly ? ' • Early Review' : ''}`
      : `${cur.live ? '🌐 Live' : '📦 Pack'} • ${cur.diff} (${cur.playerMoves}m)`;
    const promptLine = cur.isDrill
      ? `You played ${cur.playedSan}${cur.cls === 'blunder' ? '??' : '?'} — find the better move!`
      : 'Find the best move!';

    body.innerHTML = `
      ${subTab === 'drills' ? renderDrillsHeader() : ''}
      <div class="pz-meta">
        <div><strong>${cur.title}</strong><div class="pz-sub">${srcTag} • ${turnLabel} • ${stats.streak}🔥</div></div>
        <div class="pz-right-meta">${cur.isDrill ? renderMasteryDots(cur.level || 0) : `<span class="pz-badge" style="color:${lg.cur.color}">${lg.cur.icon} ${lg.cur.name}</span>`}</div>
      </div>
      <div class="pz-timer-wrap"><div class="pz-timer-bar"><div id="pz-timer-fill"></div></div><span id="pz-timer-txt">${Math.ceil(timeLeft)}s</span></div>
      <div id="pz-status" class="pz-status">${promptLine}</div>
      <div id="pz-board" class="pz-board"></div>
      <div class="pz-actions">
        <button id="pz-hint" class="btn">💡 Hint</button>
        <button id="pz-retry" class="btn">↻ Retry</button>
        <button id="pz-next" class="btn accent">Next →</button>
      </div>`;

    body.querySelectorAll('.pz-chip').forEach((btn) => {
      btn.onclick = () => { habitFilter = btn.dataset.habit || 'all'; loadPersonalDrill(); };
    });

    renderBoard(animMove);
    updateTimerUI();
    document.getElementById('pz-hint').onclick = () => {
      if (window.App?.unlockVoice) window.App.unlockVoice();
      if (!active || !cur) return;
      hadMistake = true;
      const from = cur.moves[step].slice(0, 2);
      selected = from;
      legalTargets = chess.moves({ square: from, verbose: true }).map((m) => m.to);
      renderBoard();
      setStatus('💡 Hint: Move the piece on ' + from.toUpperCase(), '');
    };
    document.getElementById('pz-retry').onclick = () => { if (window.App?.unlockVoice) window.App.unlockVoice(); startPuzzle(cur); };
    document.getElementById('pz-next').onclick = () => { if (window.App?.unlockVoice) window.App.unlockVoice(); pickNextPuzzle(); };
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
        if (!el.classList.contains('hidden')) { el.classList.add('hidden'); hiddenEls.push(el); }
      });
      pv.classList.remove('hidden');
      const ds = window.App?.Memory ? window.App.Memory.getDrillStats() : { total: 0 };
      if (!cur) subTab = ds.total > 0 ? 'drills' : 'play';
      render();
    } else {
      stopTimer();
      clearTimeout(prefetchTimer);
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
