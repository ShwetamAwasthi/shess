window.App = window.App || {};

window.App.Memory = (function () {
  const KEY = 'shess_memory_v1';
  const PIECE_NAMES = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' };
  const MAT_VALS = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  const SR_INTERVALS = [0, 12 * 3600e3, 3 * 86400e3, 14 * 86400e3];

  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (raw && raw.habits) {
        if (!Array.isArray(raw.drills)) raw.drills = [];
        return raw;
      }
    } catch {}
    return {
      gameIds: [], games: [], habits: {}, pieces: {},
      phases: { opening: 0, middlegame: 0, endgame: 0 },
      drills: []
    };
  }

  function save(mem) {
    localStorage.setItem(KEY, JSON.stringify(mem));
  }

  function analyzeFen(fen, color) {
    let wMat = 0, bMat = 0, wQ = 0, bQ = 0;
    if (fen) {
      const board = fen.split(' ')[0];
      for (const ch of board) {
        const low = ch.toLowerCase();
        if (!MAT_VALS[low]) continue;
        if (ch === low) { bMat += MAT_VALS[low]; if (low === 'q') bQ++; }
        else { wMat += MAT_VALS[low]; if (low === 'q') wQ++; }
      }
    }
    const myMat = color === 'w' ? wMat : bMat;
    const oppMat = color === 'w' ? bMat : wMat;
    const isEndgame = (wQ === 0 && bQ === 0 && wMat + bMat <= 26) || (wMat <= 13 && bMat <= 13);
    return { matDiff: myMat - oppMat, isEndgame, totalMat: wMat + bMat };
  }

  function getPhase(moveNum, fen, color) {
    if (moveNum <= 10) return 'opening';
    if (analyzeFen(fen, color).isEndgame || moveNum >= 26) return 'endgame';
    return 'middlegame';
  }

  function classifyHabit(sub) {
    const mySign = sub.color === 'w' ? '+M' : '-M';
    const oppSign = sub.color === 'w' ? '-M' : '+M';
    const evB = sub.evalBefore || '';
    const evA = sub.evalAfter || '';

    if (evB.startsWith(mySign) && !evA.startsWith(mySign)) return 'Missed forced mate';
    if (!evB.startsWith(oppSign) && evA.startsWith(oppSign)) return 'Walked into mate';

    const pos = analyzeFen(sub.fenBefore, sub.color);
    if (pos.isEndgame && pos.matDiff >= 3 && (sub.drop || 0) >= 14) {
      return 'Lost winning endgame (up material)';
    }
    if (pos.isEndgame || sub.moveNum >= 26) return 'Endgame slip';
    if (sub.moveNum <= 10) return 'Opening mistake (<=10m)';
    if ((sub.drop || 0) >= 22) return 'Hung piece / big blunder';
    if (sub.bestSan && (sub.bestSan.includes('x') || sub.bestSan.includes('+'))) {
      return 'Missed winning capture or check';
    }
    return 'Middlegame / positional slip';
  }

  function extractDrillMoves(sub) {
    if (!sub || !sub.fenBefore || typeof Chess === 'undefined') return [];
    const validateUci = (list) => {
      const tmp = new Chess(sub.fenBefore);
      const ok = [];
      for (const u of list) {
        if (!u || u.length < 4) break;
        const obj = { from: u.slice(0, 2), to: u.slice(2, 4) };
        if (u[4]) obj.promotion = u[4];
        const mv = tmp.move(obj);
        if (!mv) break;
        ok.push(mv.from + mv.to + (mv.promotion || ''));
      }
      if (ok.length === 2) ok.pop();
      return ok;
    };

    if (Array.isArray(sub.bestPvUci) && sub.bestPvUci.length) {
      const res = validateUci(sub.bestPvUci);
      if (res.length) return res;
    }
    if (sub.bestUci && sub.bestUci.length >= 4) {
      const res = validateUci([sub.bestUci]);
      if (res.length) return res;
    }
    const arrow = (sub.arrows || []).find((a) => a.color === '#22c55e');
    if (arrow) {
      const res = validateUci([arrow.from + arrow.to, arrow.from + arrow.to + 'q'].slice(0, 1));
      if (res.length) return res;
    }
    if (sub.bestSan) {
      try {
        const tmp = new Chess(sub.fenBefore);
        const mv = tmp.move(sub.bestSan, { sloppy: true });
        if (mv) return [mv.from + mv.to + (mv.promotion || '')];
      } catch {}
    }
    return [];
  }

  function addDrillsFromGame(mem, st, myColor, opponent) {
    const existing = new Set((mem.drills || []).map((d) => d.id));
    let added = 0;

    for (let i = 1; i < st.subtitles.length; i++) {
      const s = st.subtitles[i];
      if (!s || s.color !== myColor) continue;
      if (s.cls !== 'mistake' && s.cls !== 'blunder') continue;
      const moves = extractDrillMoves(s);
      if (!moves.length) continue;

      const id = s.fenBefore.split(' ').slice(0, 4).join(' ');
      if (existing.has(id)) continue;
      existing.add(id);

      mem.drills.unshift({
        id,
        fen: s.fenBefore,
        moves,
        playedSan: s.playedSan,
        bestSan: s.bestSan,
        habit: classifyHabit(s),
        cls: s.cls,
        moveNum: s.moveNum,
        vs: opponent,
        drop: s.drop || 0,
        level: 0,
        attempts: 0,
        solved: 0,
        nextDue: Date.now()
      });
      added++;
    }

    if (mem.drills.length > 80) {
      mem.drills.sort((a, b) => (a.level - b.level) || (b.drop - a.drop));
      mem.drills = mem.drills.slice(0, 80);
    }
    return added;
  }

  function gameSignature(st) {
    return st.headers.White + '_' + st.headers.Black + '_' + st.moves.length + '_' +
      st.moves.slice(0, 8).map((m) => m.san).join('');
  }

  function recordGame(st) {
    if (!st.subtitles || !st.subtitles.length) return;
    const mem = load();
    const id = gameSignature(st);
    const myColor = st.orientation === 'black' ? 'b' : 'w';
    const opponent = myColor === 'w' ? st.headers.Black : st.headers.White;

    const drillsAdded = addDrillsFromGame(mem, st, myColor, opponent);

    if (mem.gameIds.includes(id)) {
      if (drillsAdded) save(mem);
      return;
    }

    let blunders = 0, mistakes = 0, worst = null;

    for (let i = 1; i < st.subtitles.length; i++) {
      const s = st.subtitles[i];
      if (!s || s.color !== myColor) continue;
      if (s.cls !== 'mistake' && s.cls !== 'blunder') continue;

      if (s.cls === 'blunder') blunders++;
      else mistakes++;
      if (!worst || s.drop > worst.drop) worst = s;

      const phase = getPhase(s.moveNum, s.fenBefore, s.color);
      const habit = classifyHabit(s);
      const piece = PIECE_NAMES[s.piece] || 'Piece';

      mem.phases[phase] = (mem.phases[phase] || 0) + 1;
      mem.habits[habit] = (mem.habits[habit] || 0) + 1;
      mem.pieces[piece] = (mem.pieces[piece] || 0) + 1;
    }

    mem.gameIds.push(id);
    mem.games.unshift({
      vs: opponent,
      result: st.headers.Result,
      acc: st.accuracy ? st.accuracy[myColor] : null,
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

  function getTopWeakness() {
    const top = topEntries(load().habits, 1)[0];
    return top ? { habit: top[0], count: top[1] } : null;
  }

  function getDrills() {
    return load().drills || [];
  }

  function getDrillStats() {
    const drills = getDrills();
    const now = Date.now();
    const mastered = drills.filter((d) => d.level >= 3).length;
    const due = drills.filter((d) => d.level < 3 && (d.nextDue || 0) <= now).length;
    return { total: drills.length, mastered, due };
  }

  function getNextDrill(habitFilter, excludeId) {
    const mem = load();
    let pool = mem.drills || [];
    if (habitFilter && habitFilter !== 'all') {
      pool = pool.filter((d) => d.habit === habitFilter);
    }
    if (!pool.length) return null;

    const now = Date.now();
    const topH = topEntries(mem.habits, 1)[0]?.[0] || '';
    const score = (d) => {
      const due = d.level < 3 && (d.nextDue || 0) <= now ? 0 : (d.level < 3 ? 1 : 2);
      const isTop = d.habit === topH ? 0 : 1;
      return due * 1000 + isTop * 100 + d.level * 10 - Math.min(9, Math.floor((d.drop || 0) / 5));
    };

    const sorted = [...pool].sort((a, b) => score(a) - score(b));
    const pick = sorted.find((d) => d.id !== excludeId) || sorted[0];
    return { ...pick, isEarly: pick.level < 3 && (pick.nextDue || 0) > now };
  }

  function recordDrillResult(id, cleanSolve) {
    const mem = load();
    const d = (mem.drills || []).find((x) => x.id === id);
    if (!d) return null;

    d.attempts = (d.attempts || 0) + 1;
    if (cleanSolve) {
      d.solved = (d.solved || 0) + 1;
      d.level = Math.min(3, (d.level || 0) + 1);
      d.nextDue = Date.now() + (SR_INTERVALS[d.level] || SR_INTERVALS[3]);
    } else {
      d.level = Math.max(0, (d.level || 0) - 1);
      d.nextDue = Date.now();
    }
    save(mem);
    return { ...d };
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
    const ds = getDrillStats();
    return `Player Memory (${mem.gameIds.length} games reviewed, ${ds.mastered}/${ds.total} personal blunder drills mastered): Top recurring mistakes: ${topH || 'none'}. Worst phases: ${topP}. Most error-prone pieces: ${topPc}.`;
  }

  function clear() {
    localStorage.removeItem(KEY);
  }

  return {
    load, recordGame, matchRepeat, getPromptProfile, topEntries, classifyHabit, clear,
    getTopWeakness, getDrills, getDrillStats, getNextDrill, recordDrillResult
  };
})();
