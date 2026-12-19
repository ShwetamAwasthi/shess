(function () {
  const $ = (id) => document.getElementById(id);
  const st = window.App.state;

  let audioCtx = null;
  let mode = null; // null | 'whatif' | 'retry' | 'vs_sf'
  let sim = null;
  let selectedSq = null;
  let legalTargets = [];
  let retrySub = null;
  let undoTimer = null;
  let userColor = 'w';
  let sfThinking = false;
  let playSession = 0;
  let savedOrientation = null;

  function getAudio() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  }

  function tone(f1, f2, dur, type, vol) {
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(f1, now);
    if (f2) osc.frequency.exponentialRampToValueAtTime(f2, now + dur);
    gain.gain.setValueAtTime(vol || 0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur);
  }

  window.App.playMoveSound = function (mv) {
    if (!mv) return;
    if (mv.san && (mv.san.includes('+') || mv.san.includes('#'))) {
      tone(660, 440, 0.11, 'sine', 0.14);
    } else if (mv.captured || (mv.san && mv.san.includes('x'))) {
      tone(210, 65, 0.085, 'triangle', 0.2);
    } else {
      tone(165, 80, 0.055, 'triangle', 0.14);
    }
  };

  function playOutcomeSound(ok) {
    if (ok) {
      tone(523, 523, 0.09, 'sine', 0.14);
      setTimeout(() => tone(784, 784, 0.16, 'sine', 0.14), 95);
    } else {
      tone(190, 120, 0.16, 'sawtooth', 0.1);
    }
  }

  function stopVoice() {
    if (window.App.Voice) window.App.Voice.stop();
    else if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }

  function clearMarks() {
    document.querySelectorAll('#board .sq').forEach((el) => el.classList.remove('sel', 'dot', 'cap'));
  }

  function showMarks(sq, moves) {
    clearMarks();
    const selEl = document.querySelector(`#board .sq[data-sq="${sq}"]`);
    if (selEl) selEl.classList.add('sel');
    moves.forEach((m) => {
      const el = document.querySelector(`#board .sq[data-sq="${m.to}"]`);
      if (el) el.classList.add(m.captured ? 'cap' : 'dot');
    });
  }

  function setMsg(text) {
    if (window.App.setBubble) window.App.setBubble(text);
    else $('subtitle-text').textContent = text;
  }

  function updateSfPlayers() {
    const top = $('players-top'), bot = $('players-bot');
    if (!top || !bot) return;
    const youSide = userColor === 'w' ? 'White' : 'Black';
    const sfSide = userColor === 'w' ? 'Black' : 'White';
    const botIsYou = (st.orientation === 'white' && userColor === 'w') || (st.orientation === 'black' && userColor === 'b');
    top.innerHTML = `<span>${botIsYou ? `🤖 Stockfish Lv5 (${sfSide})` : `You (${youSide})`}</span>`;
    bot.innerHTML = `<span>${botIsYou ? `You (${youSide})` : `🤖 Stockfish Lv5 (${sfSide})`}</span>`;
  }

  window.App.syncRetryButton = function () {
    const btn = $('btn-retry');
    const sfBtn = $('btn-play-sf');
    if (sfBtn) {
      const inSf = mode === 'vs_sf';
      sfBtn.textContent = inSf ? '↩ Undo' : '⚔️ SF';
      sfBtn.classList.toggle('sf-on', inSf);
      sfBtn.title = inSf ? 'Undo your last move' : 'Play this position vs Stockfish';
    }
    if (!btn) return;
    if (mode) {
      btn.textContent = 'Back';
      btn.classList.remove('hidden');
      btn.classList.add('retry-on');
      return;
    }
    const sub = st.subtitles[st.ply];
    const canRetry = sub && !sub.isBookmark && (sub.cls === 'inaccuracy' || sub.cls === 'mistake' || sub.cls === 'blunder');
    btn.textContent = 'Retry';
    btn.classList.remove('retry-on');
    btn.classList.toggle('hidden', !canRetry);
  };

  window.App.exitPlayMode = function (silent) {
    clearTimeout(undoTimer);
    playSession++;
    sfThinking = false;
    mode = null;
    sim = null;
    selectedSq = null;
    legalTargets = [];
    retrySub = null;
    if (savedOrientation) {
      st.orientation = savedOrientation;
      savedOrientation = null;
    }
    clearMarks();
    window.App.syncRetryButton();
    if (!silent) window.App.renderPosition();
  };

  function checkSfGameOver(afterUser) {
    if (!sim || !sim.game_over()) return false;
    const isDesi = window.App.Voice?.getPersona?.() === 'desi';
    if (sim.in_checkmate()) {
      playOutcomeSound(afterUser);
      $('move-badge').className = afterUser ? 'badge best' : 'badge blunder';
      $('move-badge').textContent = afterUser ? 'You Won!' : 'SF Wins';
      const msg = afterUser
        ? (isDesi ? 'Checkmate! Stockfish ko hara diya bhai — ek number conversion!' : 'Checkmate! You converted the position cleanly against Stockfish!')
        : (isDesi ? 'Stockfish ne checkmate kar diya! ↩ Undo dabao aur phir try kar.' : 'Stockfish delivered checkmate. Tap ↩ Undo to try a different plan.');
      setMsg(msg);
      if (window.App.Voice) window.App.Voice.speak(msg);
    } else {
      $('move-badge').className = 'badge inaccuracy';
      $('move-badge').textContent = 'Draw';
      setMsg(sim.in_stalemate() ? 'Stalemate! Watch out for stalemate traps when ahead.' : 'Game ended in a draw. Tap ↩ Undo or Back.');
    }
    return true;
  }

  async function requestSfReply() {
    if (!sim || mode !== 'vs_sf' || !window.App.getEngineMove) return;
    sfThinking = true;
    const mySess = playSession;
    $('move-badge').className = 'badge';
    $('move-badge').textContent = 'SF...';

    try {
      const res = await window.App.getEngineMove(sim.fen(), 6, 5);
      if (mySess !== playSession || mode !== 'vs_sf' || !sim) return;
      sfThinking = false;
      if (!res || !res.bestMove) { checkSfGameOver(true); return; }
      const u = res.bestMove;
      const mv = sim.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || 'q' });
      if (mv) {
        window.App.playMoveSound(mv);
        window.App.drawBoard(sim.fen(), mv, []);
        if (!checkSfGameOver(false)) {
          $('move-badge').className = 'badge good';
          $('move-badge').textContent = 'Your Turn';
          setMsg(`Stockfish played **${mv.san}**. Your turn — tap ↩ Undo or Back anytime.`);
        }
      }
    } catch (err) {
      if (mySess !== playSession) return;
      sfThinking = false;
      $('move-badge').className = 'badge mistake';
      $('move-badge').textContent = 'vs SF';
      setMsg('Stockfish error: ' + err.message);
    }
  }

  function startPlayVsSf(customFen, customOrientation, introMsg) {
    stopVoice();
    clearTimeout(undoTimer);
    if (customFen) {
      const tabA = $('tab-mode-analysis');
      if (tabA && !tabA.classList.contains('active')) tabA.click();
      $('coach-drawer')?.classList.add('hidden');
    }

    const fen = customFen || (sim ? sim.fen() : st.fens[st.ply]);
    const probe = new Chess(fen);
    if (probe.game_over()) {
      setMsg('This position is already game over — step back one move to play vs Stockfish.');
      return;
    }

    playSession++;
    sfThinking = false;
    mode = 'vs_sf';
    retrySub = null;
    sim = probe;
    selectedSq = null;
    legalTargets = [];
    userColor = sim.turn();

    if (customFen) {
      savedOrientation = savedOrientation || st.orientation;
      st.orientation = customOrientation || (userColor === 'b' ? 'black' : 'white');
    }

    updateSfPlayers();
    window.App.drawBoard(sim.fen(), null, []);
    $('move-badge').className = 'badge good';
    $('move-badge').textContent = 'vs SF';
    setMsg(introMsg || `Playing ${userColor === 'w' ? 'White' : 'Black'} vs Stockfish (Lv 5). Make your move!`);
    window.App.syncRetryButton();
  }
  window.App.startPlayVsSf = startPlayVsSf;

  function undoSfMove() {
    if (mode !== 'vs_sf' || !sim || sfThinking) return;
    if (!sim.history().length) return setMsg('Already at the starting move of this drill.');
    sim.undo();
    if (sim.turn() !== userColor && sim.history().length) sim.undo();
    selectedSq = null;
    legalTargets = [];
    window.App.drawBoard(sim.fen(), null, []);
    $('move-badge').className = 'badge good';
    $('move-badge').textContent = 'Your Turn';
    setMsg('Undid last turn — try another move!');
  }

  function startRetry() {
    const sub = st.subtitles[st.ply];
    if (!sub || st.ply < 1) return;
    clearTimeout(undoTimer);
    stopVoice();
    mode = 'retry';
    retrySub = sub;
    sim = new Chess(st.fens[st.ply - 1]);
    selectedSq = null;
    legalTargets = [];
    const prevMove = st.ply > 1 ? st.moves[st.ply - 2] : null;
    window.App.drawBoard(sim.fen(), prevMove, []);
    $('move-badge').className = 'badge mistake';
    $('move-badge').textContent = 'Retry';
    setMsg(`You played **${sub.playedSan}** (${sub.label}). Tap the board to find the best move!`);
    window.App.syncRetryButton();
  }

  function handleBoardTap(e) {
    const sqEl = e.target.closest('.sq');
    if (!sqEl || !sqEl.dataset.sq || sfThinking) return;
    getAudio();
    if (window.App.unlockVoice) window.App.unlockVoice();
    const sq = sqEl.dataset.sq;
    if (!sim) sim = new Chess(st.fens[st.ply]);

    if (mode === 'vs_sf' && (sim.game_over() || sim.turn() !== userColor)) return;

    if (selectedSq && legalTargets.some((m) => m.to === sq)) {
      const mv = sim.move({ from: selectedSq, to: sq, promotion: 'q' });
      selectedSq = null;
      legalTargets = [];
      if (!mv) return;

      if (mode === 'vs_sf') {
        window.App.playMoveSound(mv);
        window.App.drawBoard(sim.fen(), mv, []);
        if (!checkSfGameOver(true)) requestSfReply();
        return;
      }

      if (mode === 'retry' && retrySub) {
        const bestArrow = (retrySub.arrows || []).find((a) => a.color === '#22c55e');
        const isBest = mv.san === retrySub.bestSan ||
          (bestArrow && mv.from === bestArrow.from && mv.to === bestArrow.to);
        if (isBest) {
          playOutcomeSound(true);
          window.App.drawBoard(sim.fen(), mv, bestArrow ? [bestArrow] : []);
          $('move-badge').className = 'badge best';
          $('move-badge').textContent = 'Solved ✓';
          setMsg(`Spot on! **${mv.san}** is best (${retrySub.bestLine || mv.san}). Tap ⚔️ SF to play it out or Back.`);
          mode = 'whatif';
          retrySub = null;
        } else {
          playOutcomeSound(false);
          window.App.drawBoard(sim.fen(), mv, []);
          setMsg(`Not **${mv.san}** — try again, or tap Back to see **${retrySub.bestSan}**.`);
          clearTimeout(undoTimer);
          undoTimer = setTimeout(() => {
            if (mode !== 'retry' || !sim) return;
            sim.undo();
            const prevMove = st.ply > 1 ? st.moves[st.ply - 2] : null;
            window.App.drawBoard(sim.fen(), prevMove, []);
          }, 700);
        }
        return;
      }

      mode = 'whatif';
      window.App.playMoveSound(mv);
      window.App.drawBoard(sim.fen(), mv, []);
      $('move-badge').className = 'badge';
      $('move-badge').textContent = 'What-If';
      setMsg(`Testing **${mv.san}**. Keep exploring, tap ⚔️ SF to play Stockfish, or Back.`);
      window.App.syncRetryButton();
      return;
    }

    const moves = sim.moves({ square: sq, verbose: true });
    if (moves.length) {
      selectedSq = sq;
      legalTargets = moves;
      showMarks(sq, moves);
    } else {
      selectedSq = null;
      legalTargets = [];
      clearMarks();
      if (!mode) sim = null;
    }
  }

  $('board').addEventListener('pointerdown', handleBoardTap);
  const retryBtn = $('btn-retry');
  if (retryBtn) {
    retryBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      getAudio();
      if (mode) window.App.exitPlayMode(false);
      else startRetry();
    });
  }
  const sfBtn = $('btn-play-sf');
  if (sfBtn) {
    sfBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      getAudio();
      if (window.App.unlockVoice) window.App.unlockVoice();
      if (mode === 'vs_sf') undoSfMove();
      else startPlayVsSf();
    });
  }
})();
