(function () {
  const $ = (id) => document.getElementById(id);
  const st = window.App.state;
  const SF_URL = 'https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.js';

  let sfWorker = null, running = false, sfBusy = false, abortFlag = false;

  function cacheKey() {
    return 'cc_eval_' + st.moves.map((m) => m.san).join('').slice(0, 120) + '_' + st.moves.length;
  }

  window.App.saveAnalysisCache = function () {
    if (!st.moves.length || !st.subtitles.length) return;
    try { localStorage.setItem(cacheKey(), JSON.stringify(st.subtitles)); } catch {}
  };

  function winWhite(cp, mate) {
    if (mate !== null) return mate > 0 ? 100 : 0;
    const c = Math.max(-1000, Math.min(1000, cp));
    return Math.round(50 + 50 * (2 / (1 + Math.exp(-0.00368208 * c)) - 1));
  }

  function moveAccuracy(drop) {
    const loss = Math.max(0, drop);
    const raw = 103.1668 * Math.exp(-0.04354 * loss) - 3.1669;
    return Math.max(0, Math.min(100, raw));
  }

  function calcGameAccuracy(subs) {
    const res = { w: 100, b: 100 };
    ['w', 'b'].forEach((side) => {
      const vals = [];
      for (let i = 1; i < subs.length; i++) {
        if (subs[i] && subs[i].color === side) {
          vals.push(typeof subs[i].acc === 'number' ? subs[i].acc : moveAccuracy(subs[i].drop || 0));
        }
      }
      if (!vals.length) return;
      const arith = vals.reduce((a, b) => a + b, 0) / vals.length;
      const harm = vals.length / vals.reduce((a, b) => a + 1 / Math.max(b, 5), 0);
      res[side] = Number(((arith + harm) / 2).toFixed(1));
    });
    return res;
  }

  function fmtEval(cp, mate) {
    if (mate !== null) return (mate > 0 ? '+M' : '-M') + Math.abs(mate);
    const v = (cp / 100).toFixed(1);
    return cp > 0 ? '+' + v : v;
  }

  function uciToSanLine(fen, uciStr, limit) {
    if (!uciStr) return '';
    const tmp = new Chess(fen);
    const parts = uciStr.trim().split(/\s+/).slice(0, limit || 5);
    const out = [];
    for (let i = 0; i < parts.length; i++) {
      const u = parts[i];
      const obj = { from: u.slice(0, 2), to: u.slice(2, 4) };
      if (u[4]) obj.promotion = u[4];
      const m = tmp.move(obj);
      if (!m) break;
      out.push(m.san);
    }
    return out.join(' ');
  }

  function extractValidPvUci(fen, pvStr, bestMove) {
    const tmp = new Chess(fen);
    const raw = (pvStr || '').trim().split(/\s+/).filter(Boolean);
    if (!raw.length && bestMove) raw.push(bestMove);
    const valid = [];
    for (let i = 0; i < Math.min(raw.length, 3); i++) {
      const u = raw[i];
      if (!u || u.length < 4) break;
      const obj = { from: u.slice(0, 2), to: u.slice(2, 4) };
      if (u[4]) obj.promotion = u[4];
      const mv = tmp.move(obj);
      if (!mv) break;
      valid.push(mv.from + mv.to + (mv.promotion || ''));
    }
    if (valid.length === 2) valid.pop();
    return valid;
  }

  async function initEngine() {
    if (sfWorker) return sfWorker;
    const code = await fetch(SF_URL).then((r) => r.text());
    const w = new Worker(URL.createObjectURL(new Blob([code], { type: 'application/javascript' })));
    await new Promise((resolve) => {
      w.onmessage = (e) => { if (String(e.data).includes('readyok')) resolve(); };
      w.postMessage('uci'); w.postMessage('isready');
    });
    sfWorker = w;
    return w;
  }

  async function cloudEval(fen) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 850);
    try {
      const res = await fetch('https://lichess.org/api/cloud-eval?fen=' + encodeURIComponent(fen), { signal: ctrl.signal });
      clearTimeout(t);
      if (!res.ok) return null;
      const data = await res.json();
      const pvObj = data.pvs && data.pvs[0];
      if (!pvObj) return null;
      return {
        cp: pvObj.cp !== undefined ? pvObj.cp : 0,
        mate: pvObj.mate !== undefined ? pvObj.mate : null,
        pv: pvObj.moves || '',
        bestMove: (pvObj.moves || '').split(' ')[0] || ''
      };
    } catch { clearTimeout(t); return null; }
  }

  function localEval(worker, fen, depth) {
    const tmp = new Chess(fen);
    if (tmp.in_checkmate()) {
      const wm = tmp.turn() === 'w';
      return Promise.resolve({ cp: wm ? -9999 : 9999, mate: wm ? -1 : 1, pv: '', bestMove: '' });
    }
    if (tmp.in_draw()) return Promise.resolve({ cp: 0, mate: null, pv: '', bestMove: '' });

    const flip = fen.split(' ')[1] === 'b' ? -1 : 1;
    return new Promise((resolve) => {
      let best = { cp: 0, mate: null, pv: '', bestMove: '' };
      const timer = setTimeout(() => worker.postMessage('stop'), 3500);
      worker.onmessage = (e) => {
        const line = String(e.data);
        if (line.startsWith('info ') && line.includes(' score ')) {
          const cpM = line.match(/score cp (-?\d+)/);
          const mateM = line.match(/score mate (-?\d+)/);
          const pvM = line.match(/ pv (.+)$/);
          if (cpM) { best.cp = Number(cpM[1]) * flip; best.mate = null; }
          if (mateM) { best.mate = Number(mateM[1]) * flip; best.cp = best.mate > 0 ? 9999 : -9999; }
          if (pvM) best.pv = pvM[1].trim();
        } else if (line.startsWith('bestmove')) {
          clearTimeout(timer);
          best.bestMove = line.split(' ')[1] || best.pv.split(' ')[0] || '';
          resolve(best);
        }
      };
      worker.postMessage('position fen ' + fen);
      worker.postMessage('go depth ' + depth);
    });
  }

  window.App.getEngineMove = async function (fen, depth, skill) {
    if (running || sfBusy) throw new Error('Engine is busy. Try again in a second.');
    const tmp = new Chess(fen);
    if (tmp.game_over()) return null;
    sfBusy = true;
    try {
      const worker = await initEngine();
      const lv = typeof skill === 'number' ? skill : 5;
      worker.postMessage('setoption name Skill Level value ' + lv);
      const res = await localEval(worker, fen, depth || 6);
      if (!res.bestMove || res.bestMove === '(none)') return null;
      return res;
    } finally {
      sfBusy = false;
    }
  };

  function buildSubtitles(evals) {
    const subs = [];
    for (let i = 1; i <= st.moves.length; i++) {
      const m = st.moves[i - 1];
      const before = evals[i - 1], after = evals[i];
      const wBefore = winWhite(before.cp, before.mate);
      const wAfter = winWhite(after.cp, after.mate);
      const drop = m.color === 'w' ? wBefore - wAfter : (100 - wBefore) - (100 - wAfter);
      const playedUci = m.from + m.to + (m.promotion || '');
      const isBest = playedUci === before.bestMove || drop <= 1.5;

      let label = 'Best', cls = 'best';
      if (!isBest) {
        if (drop <= 4.5) { label = 'Good'; cls = 'good'; }
        else if (drop <= 9) { label = 'Inaccuracy'; cls = 'inaccuracy'; }
        else if (drop <= 18) { label = 'Mistake'; cls = 'mistake'; }
        else { label = 'Blunder'; cls = 'blunder'; }
      }

      const bestSan = uciToSanLine(st.fens[i - 1], before.bestMove, 1) || m.san;
      const bestLine = uciToSanLine(st.fens[i - 1], before.pv, 5);
      const bestPvUci = extractValidPvUci(st.fens[i - 1], before.pv, before.bestMove);
      const refutation = uciToSanLine(st.fens[i], after.pv, 5);
      const evBefore = fmtEval(before.cp, before.mate);
      const evAfter = fmtEval(after.cp, after.mate);

      const arrows = [];
      if (before.bestMove && before.bestMove.length >= 4) {
        arrows.push({ from: before.bestMove.slice(0, 2), to: before.bestMove.slice(2, 4), color: '#22c55e' });
      }
      if (cls === 'inaccuracy' || cls === 'mistake' || cls === 'blunder') {
        arrows.push({ from: m.from, to: m.to, color: cls === 'blunder' ? '#ef4444' : '#f97316' });
      }

      const text = isBest
        ? `Played ${m.san} (${evAfter}). Best move here!`
        : `Played ${m.san}. Best was ${bestSan} (${bestLine || bestSan}).`;

      subs[i] = {
        ply: i, moveNum: Math.ceil(i / 2), color: m.color, piece: m.piece,
        playedSan: m.san, playedUci, bestSan, bestUci: before.bestMove || '', bestPvUci,
        label, cls, acc: moveAccuracy(drop),
        evalBefore: evBefore, evalAfter: evAfter,
        winWhite: wAfter, drop: Math.round(drop),
        fenBefore: st.fens[i - 1], fenAfter: st.fens[i],
        bestLine, refutation, text, aiText: '', arrows
      };
    }
    return subs;
  }

  window.App.tryLoadCachedAnalysis = function () {
    const raw = localStorage.getItem(cacheKey());
    if (!raw) return false;
    try {
      st.subtitles = JSON.parse(raw);
      st.accuracy = calcGameAccuracy(st.subtitles);
      $('btn-analyze').textContent = 'Analyzed ✓';
      if (window.App.Memory) window.App.Memory.recordGame(st);
      return true;
    } catch { return false; }
  };

  $('btn-analyze').onclick = async function () {
    if (!st.moves.length || sfBusy) return;
    if (running) { abortFlag = true; return; }
    running = true; abortFlag = false;
    const btn = $('btn-analyze');
    btn.textContent = 'Loading SF...';

    try {
      const worker = await initEngine();
      worker.postMessage('setoption name Skill Level value 20');
      const total = st.fens.length;
      const evals = new Array(total);
      for (let i = 0; i < total; i++) {
        if (abortFlag) break;
        btn.textContent = `Scan ${i + 1}/${total}`;
        let res = i <= 10 ? await cloudEval(st.fens[i]) : null;
        if (!res) res = await localEval(worker, st.fens[i], 11);
        evals[i] = res;
      }
      if (!abortFlag) {
        st.subtitles = buildSubtitles(evals);
        st.accuracy = calcGameAccuracy(st.subtitles);
        window.App.saveAnalysisCache();
        if (window.App.Memory) window.App.Memory.recordGame(st);
        btn.textContent = 'Analyzed ✓';
        window.App.renderPosition();
      } else {
        btn.textContent = 'Analyze';
      }
    } catch (err) {
      btn.textContent = 'Retry';
      $('subtitle-text').textContent = 'Engine error: ' + err.message;
    }
    running = false;
  };
})();
