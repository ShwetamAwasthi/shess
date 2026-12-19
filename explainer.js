window.App = window.App || {};

window.App.Explainer = (function () {
  const PIECE_NAMES = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' };
  const MAT_VALS = { p: 1, n: 3, b: 3, r: 5, q: 9 };

  const QUICK_PROMPTS = [
    { label: '📈 Progress', text: 'Am I improving? Show my progress trend' },
    { label: '🔍 Audit Habits', text: 'Audit my repeated mistakes and stats' },
    { label: '♟ This Move', text: 'Explain the current move in detail' },
    { label: '📋 Study Plan', text: 'Build my personalized training plan' }
  ];

  function countMat(fen, color) {
    let w = 0, b = 0, wQ = 0, bQ = 0;
    if (fen) {
      for (const ch of fen.split(' ')[0]) {
        const l = ch.toLowerCase();
        if (!MAT_VALS[l]) continue;
        if (ch === l) { b += MAT_VALS[l]; if (l === 'q') bQ++; }
        else { w += MAT_VALS[l]; if (l === 'q') wQ++; }
      }
    }
    const isEndgame = (wQ === 0 && bQ === 0 && w + b <= 26) || (w <= 13 && b <= 13);
    return { diff: color === 'w' ? w - b : b - w, isEndgame };
  }

  function detectFork(fenBefore, san, color) {
    if (typeof Chess === 'undefined' || !fenBefore || !san) return null;
    try {
      const g = new Chess(fenBefore);
      const mv = g.move(san, { sloppy: true });
      if (!mv || mv.piece === 'k') return null;
      const parts = g.fen().split(' ');
      parts[1] = color;
      parts[3] = '-';
      const probe = new Chess();
      if (!probe.load(parts.join(' '))) return null;
      const targets = new Set();
      if (mv.san.includes('+')) targets.add('King');
      probe.moves({ square: mv.to, verbose: true }).forEach((m) => {
        if (m.captured && ['q', 'r', 'b', 'n'].includes(m.captured)) {
          targets.add(PIECE_NAMES[m.captured]);
        }
      });
      return targets.size >= 2 ? [...targets].slice(0, 2) : null;
    } catch { return null; }
  }

  function inspectMove(sub) {
    const info = {
      mateDelivered: (sub.playedSan || '').includes('#'),
      missedMate: false, walkedMate: false,
      refMove: '', hungPiece: '', hungSq: '', refCheck: false,
      bestCap: '', bestCheck: false, bestCastle: false, bestFork: null,
      endgameThrow: false, opening: (sub.moveNum || 0) <= 10,
      repeat: window.App.Memory ? window.App.Memory.matchRepeat(sub) : ''
    };

    const myM = sub.color === 'w' ? '+M' : '-M';
    const oppM = sub.color === 'w' ? '-M' : '+M';
    if ((sub.evalBefore || '').startsWith(myM) && !(sub.evalAfter || '').startsWith(myM)) info.missedMate = true;
    if (!(sub.evalBefore || '').startsWith(oppM) && (sub.evalAfter || '').startsWith(oppM)) info.walkedMate = true;

    const mat = countMat(sub.fenBefore, sub.color);
    if (mat.isEndgame && mat.diff >= 3 && (sub.drop || 0) >= 14) info.endgameThrow = true;

    if (typeof Chess !== 'undefined') {
      const refFirst = (sub.refutation || '').split(' ')[0];
      if (sub.fenAfter && refFirst) {
        try {
          const g = new Chess(sub.fenAfter);
          const rm = g.move(refFirst, { sloppy: true });
          if (rm) {
            info.refMove = rm.san;
            info.refCheck = rm.san.includes('+') || rm.san.includes('#');
            if (rm.captured) {
              info.hungPiece = PIECE_NAMES[rm.captured] || 'piece';
              info.hungSq = rm.to;
            }
          }
        } catch {}
      }

      if (sub.fenBefore && sub.bestSan) {
        try {
          const g = new Chess(sub.fenBefore);
          const bm = g.move(sub.bestSan, { sloppy: true });
          if (bm) {
            if (bm.captured) info.bestCap = PIECE_NAMES[bm.captured] || 'material';
            info.bestCheck = bm.san.includes('+') || bm.san.includes('#');
            info.bestCastle = bm.san === 'O-O' || bm.san === 'O-O-O';
          }
        } catch {}
        info.bestFork = detectFork(sub.fenBefore, sub.bestSan, sub.color);
      }
    }
    return info;
  }

  function explainMove(sub, persona) {
    if (!sub) return '';
    const p = persona || 'desi';
    const m = sub.playedSan || 'this move';
    const b = sub.bestSan || '';
    const ev = sub.evalAfter || '';
    const line = sub.bestLine ? sub.bestLine.split(' ').slice(0, 3).join(' ') : b;
    const d = inspectMove(sub);
    const repNote = d.repeat
      ? (p === 'desi' ? ` Phir wahi repeat habit: ${d.repeat}!` : ` Repeat alert: ${d.repeat}.`)
      : '';

    if (d.mateDelivered) {
      if (p === 'desi') return `Checkmate! **${m}** — seedha game khatam bhai!`;
      if (p === 'brutal') return `**${m}** is checkmate. Clean finish.`;
      if (p === 'hype') return `CHECKMATE WITH **${m}**! Absolute knockout on the board!`;
      return `Checkmate! **${m}** finishes the game cleanly.`;
    }

    if (sub.cls === 'best') {
      const bonus = d.bestFork ? (p === 'desi' ? ` ${d.bestFork.join(' aur ')} par tagda fork!` : ` Forks the ${d.bestFork.join(' and ')}!`)
        : d.bestCap ? (p === 'desi' ? ` Seedha ${d.bestCap} uda diya.` : ` Wins the ${d.bestCap}.`)
        : d.bestCastle ? (p === 'desi' ? ' King safe ho gaya aur rook activate!' : ' Secures your king and activates the rook.')
        : d.bestCheck ? (p === 'desi' ? ' Zabardast check se tempo mil gaya.' : ' Keeps the initiative with check.')
        : '';
      if (p === 'desi') return `Kya baat hai! **${m}** top engine move hai (${ev}).${bonus}`;
      if (p === 'brutal') return `**${m}** is the best move (${ev}).${bonus} Keep playing like this.`;
      if (p === 'hype') return `WHAT A FIND! **${m}** is pure Stockfish accuracy (${ev})!${bonus}`;
      return `Best move! **${m}** keeps the edge (${ev}).${bonus}`;
    }

    if (sub.cls === 'good') {
      const alt = b && b !== m ? (p === 'desi' ? ` Yahan **${b}** thoda aur sharp tha.` : ` **${b}** was slightly sharper.`) : '';
      if (p === 'desi') return `Solid move hai **${m}** (${ev}).${alt}`;
      if (p === 'brutal') return `**${m}** is playable (${ev}), though **${b || m}** was cleaner.`;
      if (p === 'hype') return `Strong practical choice with **${m}** (${ev})!${alt}`;
      return `Good move with **${m}** (${ev}).${alt}`;
    }

    let whyDesi = '', whyEng = '';
    if (d.walkedMate) {
      whyDesi = `**${m}** khel ke seedha forced mate mein ghus gaye (${ev})!`;
      whyEng = `**${m}** walks straight into a forced checkmate (${ev}).`;
    } else if (d.missedMate) {
      whyDesi = `Arey bhai, yahan forced mate miss kar diya **${m}** khel ke!`;
      whyEng = `**${m}** misses a forced checkmate right on the board.`;
    } else if (d.hungPiece && d.refMove) {
      whyDesi = `**${m}** se tera ${d.hungPiece} (${d.hungSq}) free mein gaya — opponent **${d.refMove}** maar lega (${ev})!`;
      whyEng = `**${m}** drops your ${d.hungPiece} on ${d.hungSq} to **${d.refMove}** (${ev}).`;
    } else if (d.endgameThrow) {
      whyDesi = `Jeeta hua endgame **${m}** se slip ho gaya (${ev})!`;
      whyEng = `**${m}** lets a winning material-up endgame slip (${ev}).`;
    } else if (d.refCheck && d.refMove) {
      whyDesi = `**${m}** ke baad opponent **${d.refMove}** check dekar control le lega (${ev}).`;
      whyEng = `**${m}** allows **${d.refMove}** with check, handing over the initiative (${ev}).`;
    } else if (d.opening) {
      whyDesi = `Opening mein **${m}** thoda slow/loose hai (${ev}).`;
      whyEng = `**${m}** loses opening tempo and coordination (${ev}).`;
    } else {
      whyDesi = `**${m}** ${sub.cls === 'blunder' ? 'bada blunder' : 'mistake'} hai (${ev}).`;
      whyEng = `**${m}** is a ${sub.label.toLowerCase()} (${ev})${d.refMove ? `, letting the opponent answer with **${d.refMove}**` : ''}.`;
    }

    let fixDesi = '', fixEng = '';
    if (d.bestFork) {
      fixDesi = `Seedha **${b}** khelna tha — ${d.bestFork.join(' aur ')} par fork lagta (${line}).`;
      fixEng = `Play **${b}** instead to fork the ${d.bestFork.join(' and ')} (${line}).`;
    } else if (d.bestCap) {
      fixDesi = `Yahan **${b}** se ${d.bestCap} jeetna tha (${line}).`;
      fixEng = `**${b}** was best, winning the ${d.bestCap} (${line}).`;
    } else if (d.bestCastle) {
      fixDesi = `Pehle **${b}** karke king safe karna tha.`;
      fixEng = `Castle with **${b}** first to keep your king safe.`;
    } else if (d.bestCheck) {
      fixDesi = `**${b}** check best tha — initiative haath mein rehta (${line}).`;
      fixEng = `**${b}** with check was best to seize the initiative (${line}).`;
    } else {
      fixDesi = `Yahan **${b}** best tha (${line}).`;
      fixEng = `Best was **${b}** (${line}).`;
    }

    if (p === 'desi') return `${whyDesi} ${fixDesi}${repNote}`;
    if (p === 'brutal') return `Stop doing this: ${whyEng} ${fixEng}${repNote}`;
    if (p === 'hype') return `OH NO! ${whyEng} ${fixEng}${repNote}`;
    return `${whyEng} ${fixEng}${repNote}`;
  }

  function habitAdvice(habit, isDesi) {
    const h = String(habit || '').toLowerCase();
    if (h.includes('endgame')) {
      return isDesi
        ? 'Endgame up material hone par: (1) pieces trade kar pawns nahi, (2) king ko turant center mein la, (3) passed pawn ke peeche rook rakh.'
        : 'When ahead in an endgame: trade pieces (not pawns), activate your king toward the center immediately, and place rooks behind passed pawns.';
    }
    if (h.includes('mate')) {
      return isDesi
        ? 'Har move se pehle opponent ke saare checks aur back-rank threats scan kar — 2 second ka check-scan 80% mates bacha leta hai.'
        : 'Before every move, scan all checks and back-rank threats for both sides—a 2-second check scan prevents most mate blunders.';
    }
    if (h.includes('opening')) {
      return isDesi
        ? 'First 10 moves mein rule pakad: ek piece do baar mat hila, knights-bishops nikaal, aur move 8 se pehle castle kar.'
        : 'First 10 moves rule: develop knights and bishops once each, fight for the center, and castle before launching side attacks.';
    }
    if (h.includes('hung') || h.includes('blunder')) {
      return isDesi
        ? 'Move chalne se pehle "CCA" check kar: Checks, Captures, Attacks — aur dekh jo square pe tu ja raha hai wo defended hai ya nahi.'
        : 'Run a quick blunder check before tapping: verify the target square is defended and check what your opponent can capture next.';
    }
    return isDesi
      ? 'Har move se pehle Checks, Captures, aur Threats dekh aur apna sabse inactive piece improve kar.'
      : 'Check forcing moves (checks, captures, threats) first, then improve your least active piece.';
  }

  function answerChat(query, st, persona) {
    const q = String(query || '').toLowerCase();
    const isDesi = (persona || 'desi') === 'desi';
    const mem = window.App.Memory ? window.App.Memory.load() : null;
    const ds = window.App.Memory ? window.App.Memory.getDrillStats() : { total: 0, mastered: 0, due: 0 };
    const tr = window.App.Memory && window.App.Memory.getTrends ? window.App.Memory.getTrends() : null;
    const topH = mem ? window.App.Memory.topEntries(mem.habits, 3) : [];
    const topPc = mem ? window.App.Memory.topEntries(mem.pieces, 2) : [];
    const saved = window.App.Library ? window.App.Library.load() : [];

    // 1. Progress & Trend Report
    if (/(progress|trend|improving|better|worse|graph)/.test(q)) {
      if (!tr || tr.total < 2) {
        return isDesi
          ? 'Trend dekhne ke liye kam se kam 2 games analyze kar bhai — phir main tera accuracy aur blunder graph compare kar dunga!'
          : 'Analyze at least 2 games so I can compare your recent accuracy, mistake rate, and habit trends!';
      }
      const improving = Object.entries(tr.habitTrends).filter(([, v]) => v.status === 'improving').map(([k]) => k);
      const worsening = Object.entries(tr.habitTrends).filter(([, v]) => v.status === 'worse').map(([k]) => k);
      const accLine = tr.accDelta !== null
        ? `Accuracy: ${tr.prevAcc.toFixed(1)}% -> ${tr.recentAcc.toFixed(1)}% (${tr.accDelta >= 0 ? '+' : ''}${tr.accDelta}%)`
        : 'Accuracy: analyze fresh games to compare';
      const errLine = tr.errDelta !== null
        ? `Mistakes/game: ${tr.prevErr.toFixed(1)} -> ${tr.recentErr.toFixed(1)} (${tr.errDelta <= 0 ? 'Improving!' : 'Needs focus'})`
        : '';

      if (isDesi) {
        return `Tera Progress Report (Last ${tr.win} vs Prev ${tr.win} games):\n\n• ${accLine}\n• ${errLine}\n• Drills Mastered: ${ds.mastered}/${ds.total}\n${improving.length ? `• Fix ho raha hai: ${improving.join(', ')}\n` : ''}${worsening.length ? `• Dhyan de (badh raha hai): ${worsening.join(', ')}` : '• Koi habit worsen nahi hui — keep grinding!'}`;
      }
      return `Progress Report (Last ${tr.win} vs Prev ${tr.win} games):\n\n• ${accLine}\n• ${errLine}\n• Drills Mastered: ${ds.mastered}/${ds.total}\n${improving.length ? `• Improving: ${improving.join(', ')}\n` : ''}${worsening.length ? `• Needs Work: ${worsening.join(', ')}` : '• No habits trending worse—keep it up!'}`;
    }

    // 2. Current move explanation
    if (/(this move|current|position|why|explain|board|best move)/.test(q)) {
      const sub = st && st.subtitles && st.subtitles[st.ply];
      if (!sub || sub.isBookmark) {
        return isDesi
          ? 'Pehle koi game load karke Analyze dabao aur us move par jao, phir pooch — main poora breakdown de dunga!'
          : 'Load and analyze a game, step to any move, and ask me—I will break down the exact tactic and engine line.';
      }
      const core = explainMove(sub, persona);
      const extra = [];
      if (sub.bestLine) extra.push(`Best line: ${sub.bestLine}`);
      if (sub.refutation && sub.cls !== 'best' && sub.cls !== 'good') extra.push(`Opponent threat: ${sub.refutation}`);
      return `${core}${extra.length ? '\n\n' + extra.join('\n') : ''}`;
    }

    // 3. Study plan / training routine
    if (/(plan|study|routine|train|fix)/.test(q)) {
      const leak = topH[0] ? topH[0][0] : 'Tactical oversights';
      const tip = habitAdvice(leak, isDesi);
      const unlearned = saved.filter((x) => !x.done).length;
      if (isDesi) {
        return `Tera Custom Shess Training Plan:\n\n1. #1 Leak Fix (${leak}): ${tip}\n2. Personal Drills: Puzzles tab mein 🎯 My Drills khol — abhi ${ds.due} drills due hain (${ds.mastered}/${ds.total} mastered).\n3. Saved Vault: Tere paas ${unlearned} unlearned bookmarks hain — roz 2 positions board par replay kar.`;
      }
      return `Your Personalized Shess Training Plan:\n\n1. Fix #1 Weakness (${leak}): ${tip}\n2. Blunder Drills: Open Puzzles -> 🎯 My Drills (${ds.due} due now, ${ds.mastered}/${ds.total} mastered).\n3. Saved Review: Replay 2 of your ${unlearned} unlearned bookmarks on the board before playing live games.`;
    }

    // 4. Habit audit / memory / weaknesses
    if (/(habit|weak|audit|mistake|blunder|stat|profile|memory|worst)/.test(q)) {
      if (!mem || !mem.gameIds.length) {
        return isDesi
          ? 'Abhi koi game analyzed nahi hai bhai. "+ Game" se apna Chess.com game lao aur Analyze dabao, phir main tera poora report card nikal dunga!'
          : 'No analyzed games in memory yet. Import a Chess.com game and tap Analyze so I can diagnose your recurring habits.';
      }
      const avgAcc = tr && tr.avgAcc !== null ? tr.avgAcc.toFixed(1) + '%' : 'N/A';
      const hList = topH.length ? topH.map(([k, v], i) => `${i + 1}. ${k} (${v}x)`).join('\n') : 'No repeated blunders yet!';
      const pcTxt = topPc.length ? topPc.map(([k, v]) => `${k} (${v}x)`).join(', ') : 'None';
      const tip = topH[0] ? habitAdvice(topH[0][0], isDesi) : '';

      if (isDesi) {
        return `Tera Memory Report (${mem.gameIds.length} games • Avg Accuracy: ${avgAcc}):\n\nTop Repeated Leaks:\n${hList}\n\nWorst Phase: Opening ${mem.phases.opening} • Mid ${mem.phases.middlegame} • Endgame ${mem.phases.endgame}\nMost Blundered Pieces: ${pcTxt}\nDrills Mastered: ${ds.mastered}/${ds.total}\n\nAction Tip: ${tip}`;
      }
      return `Memory Audit (${mem.gameIds.length} games • Avg Accuracy: ${avgAcc}):\n\nTop Recurring Mistakes:\n${hList}\n\nMistakes by Phase: Opening ${mem.phases.opening} • Mid ${mem.phases.middlegame} • Endgame ${mem.phases.endgame}\nMost Blundered Pieces: ${pcTxt}\nDrills Mastered: ${ds.mastered}/${ds.total}\n\nFocus Tip: ${tip}`;
    }

    if (/(endgame|rook|pawn)/.test(q)) return habitAdvice('endgame', isDesi);
    if (/(opening|castle|develop)/.test(q)) return habitAdvice('opening', isDesi);
    if (/(mate|check|tactic|fork|pin)/.test(q)) return habitAdvice('mate', isDesi);

    const topTxt = topH[0] ? `${topH[0][0]} (${topH[0][1]}x)` : (isDesi ? 'abhi games analyze karo' : 'analyze a game first');
    return isDesi
      ? `Smart Local Coach mode ON (zero API limits!). Abhi tera top focus area hai: ${topTxt}.\n\nNeeche quick buttons dabao (Progress, Audit Habits, This Move, ya Study Plan)!`
      : `Running in 100% key-free Smart Local Coach mode. Your top focus is: ${topTxt}.\n\nTap a quick button below for your Progress Trend, Habit Audit, or Study Plan.`;
  }

  return { explainMove, answerChat, QUICK_PROMPTS };
})();
