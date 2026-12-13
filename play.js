(function () {
  const $ = (id) => document.getElementById(id);
  const st = window.App.state;

  let audioCtx = null;
  let mode = null; // null | 'whatif' | 'retry'
  let sim = null;
  let selectedSq = null;
  let legalTargets = [];
  let retrySub = null;
  let undoTimer = null;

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

  function clearMarks() {
    document.querySelectorAll('#board .sq').forEach((el) => {
      el.classList.remove('sel', 'dot', 'cap');
    });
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

  window.App.syncRetryButton = function () {
    const btn = $('btn-retry');
    if (!btn) return;
    if (mode) {
      btn.textContent = 'Back';
      btn.classList.remove('hidden');
      btn.classList.add('retry-on');
      return;
    }
    const sub = st.subtitles[st.ply];
    const canRetry = sub && (sub.cls === 'inaccuracy' || sub.cls === 'mistake' || sub.cls === 'blunder');
    btn.textContent = 'Retry';
    btn.classList.remove('retry-on');
    btn.classList.toggle('hidden', !canRetry);
  };

  window.App.exitPlayMode = function (silent) {
    clearTimeout(undoTimer);
    mode = null;
    sim = null;
    selectedSq = null;
    legalTargets = [];
    retrySub = null;
    clearMarks();
    window.App.syncRetryButton();
    if (!silent) window.App.renderPosition();
  };

  function startRetry() {
    const sub = st.subtitles[st.ply];
    if (!sub || st.ply < 1) return;
    clearTimeout(undoTimer);
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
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
    if (!sqEl || !sqEl.dataset.sq) return;
    getAudio();
    const sq = sqEl.dataset.sq;
    if (!sim) sim = new Chess(st.fens[st.ply]);

    if (selectedSq && legalTargets.some((m) => m.to === sq)) {
      const mv = sim.move({ from: selectedSq, to: sq, promotion: 'q' });
      selectedSq = null;
      legalTargets = [];
      if (!mv) return;

      if (mode === 'retry' && retrySub) {
        const bestArrow = (retrySub.arrows || []).find((a) => a.color === '#22c55e');
        const isBest = mv.san === retrySub.bestSan ||
          (bestArrow && mv.from === bestArrow.from && mv.to === bestArrow.to);
        if (isBest) {
          playOutcomeSound(true);
          window.App.drawBoard(sim.fen(), mv, bestArrow ? [bestArrow] : []);
          $('move-badge').className = 'badge best';
          $('move-badge').textContent = 'Solved ✓';
          setMsg(`Spot on! **${mv.san}** is best (${retrySub.bestLine || mv.san}). Tap "Back" to continue.`);
          mode = 'whatif';
          retrySub = null;
        } else {
          playOutcomeSound(false);
          window.App.drawBoard(sim.fen(), mv, []);
          setMsg(`Not **${mv.san}** — try again, or tap "Back" to see **${retrySub.bestSan}**.`);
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
      setMsg(`Testing **${mv.san}**. Keep playing moves or tap "Back" to return to the game.`);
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
})();
