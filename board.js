(function () {
  const $ = (id) => document.getElementById(id);
  const st = window.App.state;
  const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const PIECE_URL = 'https://lichess1.org/assets/piece/cburnett/';

  let skipNextAnim = false;

  function parseFenBoard(fen) {
    const map = {};
    const rows = fen.split(' ')[0].split('/');
    for (let r = 0; r < 8; r++) {
      let c = 0;
      for (const ch of rows[r]) {
        if (ch >= '1' && ch <= '8') c += Number(ch);
        else {
          map[FILES[c] + (8 - r)] = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase();
          c++;
        }
      }
    }
    return map;
  }

  function sqCenter(sq) {
    const f = FILES.indexOf(sq[0]);
    const r = Number(sq[1]) - 1;
    const col = st.orientation === 'white' ? f : 7 - f;
    const row = st.orientation === 'white' ? 7 - r : r;
    return [col * 100 + 50, row * 100 + 50];
  }

  function animatePieceGlide(boardEl, move) {
    if (!boardEl || !move || !move.from || !move.to) return;
    const fEl = boardEl.querySelector(`[data-sq="${move.from}"]`);
    const tEl = boardEl.querySelector(`[data-sq="${move.to}"]`);
    const img = tEl && tEl.querySelector('img');
    if (!fEl || !tEl || !img) return;
    const fr = fEl.getBoundingClientRect();
    const tr = tEl.getBoundingClientRect();
    const dx = fr.left - tr.left;
    const dy = fr.top - tr.top;
    if (!dx && !dy) return;
    tEl.classList.add('moving');
    img.style.transition = 'none';
    img.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    void img.offsetWidth;
    img.style.transition = 'transform 190ms cubic-bezier(0.22, 1, 0.36, 1)';
    img.style.transform = 'translate3d(0, 0, 0)';
    setTimeout(() => tEl.classList.remove('moving'), 210);
  }
  window.App.animatePieceGlide = animatePieceGlide;

  window.App.drawArrows = function (arrows) {
    const svg = $('arrow-layer');
    if (!svg) return;
    let defs = '<defs>', lines = '';
    (arrows || []).forEach((a, i) => {
      const [x1, y1] = sqCenter(a.from);
      const [x2, y2] = sqCenter(a.to);
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
      const ex = x2 - (dx / len) * 18, ey = y2 - (dy / len) * 18;
      defs += `<marker id="ah${i}" markerWidth="4" markerHeight="4" refX="2.2" refY="2" orient="auto"><polygon points="0 0, 4 2, 0 4" fill="${a.color}"/></marker>`;
      lines += `<line x1="${x1}" y1="${y1}" x2="${ex}" y2="${ey}" stroke="${a.color}" stroke-width="14" stroke-linecap="round" opacity="0.85" marker-end="url(#ah${i})"/>`;
    });
    svg.innerHTML = defs + '</defs>' + lines;
  };

  window.App.drawBoard = function (fen, move, arrows, noAnim) {
    const pieces = parseFenBoard(fen);
    const flip = st.orientation === 'black';
    let html = '';
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const f = flip ? 7 - col : col;
        const r = flip ? row + 1 : 8 - row;
        const sq = FILES[f] + r;
        const isLight = (f + r) % 2 === 0;
        const isLast = move && (move.from === sq || move.to === sq);
        const p = pieces[sq];
        html += `<div class="sq ${isLight ? 'light' : 'dark'}${isLast ? ' last' : ''}" data-sq="${sq}">`;
        if (col === 0) html += `<span class="coord rank">${r}</span>`;
        if (row === 7) html += `<span class="coord file">${FILES[f]}</span>`;
        if (p) html += `<img class="piece" src="${PIECE_URL}${p}.svg" alt="${p}" />`;
        html += '</div>';
      }
    }
    html += '<svg id="arrow-layer" viewBox="0 0 800 800"></svg>';
    const boardEl = $('board');
    boardEl.innerHTML = html;
    if (arrows) window.App.drawArrows(arrows);
    if (move && !noAnim && !skipNextAnim) animatePieceGlide(boardEl, move);
    skipNextAnim = false;
  };

  function setPlayerRow(el, name, acc) {
    el.innerHTML = acc !== null
      ? `<span>${name}</span><span class="acc-pill">${acc}%</span>`
      : `<span>${name}</span>`;
  }

  window.App.renderPosition = function () {
    const move = st.ply > 0 ? st.moves[st.ply - 1] : null;
    const sub = st.subtitles[st.ply];
    window.App.drawBoard(st.fens[st.ply], move, sub ? (sub.arrows || []) : []);

    const topIsBlack = st.orientation === 'white';
    setPlayerRow($('players-top'), topIsBlack ? st.headers.Black : st.headers.White, st.accuracy ? (topIsBlack ? st.accuracy.b : st.accuracy.w) : null);
    setPlayerRow($('players-bot'), topIsBlack ? st.headers.White : st.headers.Black, st.accuracy ? (topIsBlack ? st.accuracy.w : st.accuracy.b) : null);

    const badge = $('move-badge');
    badge.className = 'badge';
    if (sub) {
      badge.classList.add(sub.cls);
      badge.textContent = `${sub.label} ${sub.evalAfter}`;
      $('eval-fill').style.width = `${sub.winWhite}%`;
    } else if (move) {
      const num = Math.ceil(st.ply / 2);
      badge.textContent = `${num}${move.color === 'w' ? '.' : '...'} ${move.san}`;
      $('subtitle-text').textContent = 'Tap "Analyze" so Shess Bot can coach every move.';
      $('eval-fill').style.width = '50%';
    } else {
      badge.textContent = 'Start';
      $('subtitle-text').textContent = st.accuracy
        ? `Accuracy — White: ${st.accuracy.w}% • Black: ${st.accuracy.b}% (${st.headers.Result})`
        : `${st.headers.White} vs ${st.headers.Black} (${st.headers.Result})`;
      $('eval-fill').style.width = '50%';
    }
    void badge.offsetWidth;
    badge.classList.add('pop');

    document.querySelectorAll('.move-pill').forEach((el, idx) => {
      const active = idx + 1 === st.ply;
      el.classList.toggle('active', active);
      const s = st.subtitles[idx + 1];
      if (s && s.cls) el.classList.add('tag-' + s.cls);
      if (active) el.scrollIntoView({ inline: 'center', behavior: 'smooth' });
    });

    if (window.App.onPlyChange) window.App.onPlyChange();
    if (window.App.syncRetryButton) window.App.syncRetryButton();
  };

  window.App.buildMoveStrip = function () {
    const strip = $('move-strip');
    strip.innerHTML = '';
    st.moves.forEach((m, idx) => {
      const btn = document.createElement('button');
      btn.className = 'move-pill';
      const num = Math.floor(idx / 2) + 1;
      btn.textContent = m.color === 'w' ? `${num}. ${m.san}` : m.san;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (window.App.unlockVoice) window.App.unlockVoice();
        goToPly(idx + 1);
      });
      strip.appendChild(btn);
    });
  };

  function goToPly(n) {
    const prev = st.ply;
    if (window.App.exitPlayMode) window.App.exitPlayMode(true);
    const next = Math.max(0, Math.min(st.moves.length, n));
    skipNextAnim = next !== prev + 1;
    st.ply = next;
    if (st.ply === prev + 1 && window.App.playMoveSound) {
      window.App.playMoveSound(st.moves[st.ply - 1]);
    }
    window.App.renderPosition();
  }
  window.App.goToPly = goToPly;

  function jumpToNextMistake() {
    if (!st.subtitles || !st.subtitles.length) {
      $('subtitle-text').textContent = 'Tap "Analyze" first to find mistakes.';
      return;
    }
    const isErr = (s) => s && (s.cls === 'inaccuracy' || s.cls === 'mistake' || s.cls === 'blunder');
    const myColor = st.orientation === 'black' ? 'b' : 'w';
    const len = st.moves.length;
    for (let step = 1; step <= len; step++) {
      const idx = ((st.ply - 1 + step + len) % len) + 1;
      if (isErr(st.subtitles[idx]) && st.subtitles[idx].color === myColor) return goToPly(idx);
    }
    for (let step = 1; step <= len; step++) {
      const idx = ((st.ply - 1 + step + len) % len) + 1;
      if (isErr(st.subtitles[idx])) return goToPly(idx);
    }
    $('subtitle-text').textContent = 'No inaccuracies, mistakes, or blunders found—clean game!';
  }

  function bind(id, fn) {
    const el = $(id);
    if (!el) return;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (window.App.unlockVoice) window.App.unlockVoice();
      fn();
    });
  }
  bind('btn-first', () => goToPly(0));
  bind('btn-prev', () => goToPly(st.ply - 1));
  bind('btn-next', () => goToPly(st.ply + 1));
  bind('btn-last', () => goToPly(st.moves.length));
  bind('btn-next-mistake', jumpToNextMistake);
  bind('btn-flip', () => {
    if (window.App.exitPlayMode) window.App.exitPlayMode(true);
    skipNextAnim = true;
    st.orientation = st.orientation === 'white' ? 'black' : 'white';
    window.App.renderPosition();
  });

  const modal = $('import-modal');$('chesscom-user').value = localStorage.getItem('cc_user') || '';
  $('btn-import').onclick = () => modal.classList.remove('hidden');$('btn-close-modal').onclick = () => modal.classList.add('hidden');

  function activatePgn(pgn, user) {
    if (!window.App.loadPgnIntoState(pgn, user)) return alert('Invalid PGN');
    $('btn-analyze').disabled = false;
    $('btn-analyze').textContent = 'Analyze';
    window.App.buildMoveStrip();
    if (window.App.tryLoadCachedAnalysis) window.App.tryLoadCachedAnalysis();
    goToPly(0);
    modal.classList.add('hidden');
  }

  $('btn-load-pgn').onclick = () => activatePgn($('pgn-input').value.trim(), '');$('btn-fetch-user').onclick = async () => {
    const user = $('chesscom-user').value.trim().toLowerCase();
    if (!user) return;
    localStorage.setItem('cc_user', user);
    const list = $('game-list');
    list.textContent = 'Loading games...';
    try {
      const res = await fetch(`https://api.chess.com/pub/player/${user}/games/archives`);
      const { archives } = await res.json();
      const latest = await fetch(archives[archives.length - 1]).then((r) => r.json());
      const games = latest.games.filter((g) => g.pgn && g.rules === 'chess').reverse().slice(0, 12);
      list.innerHTML = '';
      games.forEach((g) => {
        const btn = document.createElement('button');
        btn.className = 'game-item';
        btn.innerHTML = `<span>${g.white.username} vs ${g.black.username}</span><span>${g.time_class}</span>`;
        btn.onclick = () => activatePgn(g.pgn, user);
        list.appendChild(btn);
      });
    } catch { list.textContent = 'Could not fetch games. Check username.'; }
  };

  window.App.renderPosition();
})();
