window.App = window.App || {};

window.App.Memory = (function () {
  const KEY = 'shess_memory_v1';
  const PIECE_NAMES = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' };

  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (raw && raw.habits) return raw;
    } catch {}
    return { gameIds: [], games: [], habits: {}, pieces: {}, phases: { opening: 0, middlegame: 0, endgame: 0 } };
  }

  function save(mem) {
    localStorage.setItem(KEY, JSON.stringify(mem));
  }

  function getPhase(moveNum) {
    if (moveNum <= 10) return 'opening';
    if (moveNum <= 25) return 'middlegame';
    return 'endgame';
  }

  function classifyHabit(sub) {
    if (sub.evalBefore.includes('M') && !sub.evalAfter.includes('M')) return 'Missed forced mate';
    if (!sub.evalBefore.includes('M') && sub.evalAfter.includes('M')) return 'Walked into mate';
    if (sub.drop >= 22) return 'Hung piece / big tactical blunder';
    if (sub.bestSan && (sub.bestSan.includes('x') || sub.bestSan.includes('+'))) return 'Missed winning capture or check';
    if (sub.moveNum <= 10) return 'Opening development mistake';
    if (sub.moveNum >= 26) return 'Endgame inaccuracy';
    return 'Positional / middlegame slip';
  }

  function gameSignature(st) {
    return st.headers.White + '_' + st.headers.Black + '_' + st.moves.length + '_' +
      st.moves.slice(0, 8).map((m) => m.san).join('');
  }

  function recordGame(st) {
    if (!st.subtitles || !st.subtitles.length) return;
    const mem = load();
    const id = gameSignature(st);
    if (mem.gameIds.includes(id)) return;

    const myColor = st.orientation === 'black' ? 'b' : 'w';
    let blunders = 0, mistakes = 0, worst = null;

    for (let i = 1; i < st.subtitles.length; i++) {
      const s = st.subtitles[i];
      if (!s || s.color !== myColor) continue;
      if (s.cls !== 'mistake' && s.cls !== 'blunder') continue;

      if (s.cls === 'blunder') blunders++;
      else mistakes++;
      if (!worst || s.drop > worst.drop) worst = s;

      const phase = getPhase(s.moveNum);
      const habit = classifyHabit(s);
      const piece = PIECE_NAMES[s.piece] || 'Piece';

      mem.phases[phase] = (mem.phases[phase] || 0) + 1;
      mem.habits[habit] = (mem.habits[habit] || 0) + 1;
      mem.pieces[piece] = (mem.pieces[piece] || 0) + 1;
    }

    mem.gameIds.push(id);
    mem.games.unshift({
      vs: myColor === 'w' ? st.headers.Black : st.headers.White,
      result: st.headers.Result,
      blunders, mistakes,
      worst: worst ? `${worst.moveNum}. ${worst.playedSan} (best ${worst.bestSan})` : 'Clean game',
      date: new Date().toLocaleDateString()
    });
    mem.games = mem.games.slice(0, 25);
    save(mem);
  }

  function topEntries(obj, n) {
    return Object.entries(obj || {}).sort((a, b) => b[1] - a[1]).slice(0, n);
  }

  function matchRepeat(sub) {
    if (!sub || (sub.cls !== 'mistake' && sub.cls !== 'blunder')) return '';
    const mem = load();
    const habit = classifyHabit(sub);
    const count = mem.habits[habit] || 0;
    const piece = PIECE_NAMES[sub.piece] || '';
    const pCount = mem.pieces[piece] || 0;
    const notes = [];
    if (count >= 2) notes.push(`"${habit}" (${count}x across ${mem.gameIds.length} games)`);
    if (pCount >= 3) notes.push(`${piece} mistakes (${pCount}x total)`);
    return notes.join(' & ');
  }

  function getPromptProfile() {
    const mem = load();
    if (!mem.gameIds.length) return 'First reviewed game (no prior history yet).';
    const topH = topEntries(mem.habits, 3).map(([k, v]) => `${k} (${v}x)`).join(', ');
    const topP = topEntries(mem.phases, 2).map(([k, v]) => `${k}: ${v}`).join(', ');
    const topPc = topEntries(mem.pieces, 2).map(([k, v]) => `${k}: ${v}`).join(', ');
    return `Player Memory (${mem.gameIds.length} games reviewed): Top recurring mistakes: ${topH || 'none'}. Worst phases: ${topP}. Most error-prone pieces: ${topPc}.`;
  }

  function clear() {
    localStorage.removeItem(KEY);
  }

  return { load, recordGame, matchRepeat, getPromptProfile, topEntries, classifyHabit, clear };
})();
