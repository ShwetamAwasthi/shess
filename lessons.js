window.App = window.App || {};

window.App.Lessons = (function () {
  const $ = (id) => document.getElementById(id);

  const CURRICULUM = {
    'Lost winning endgame (up material)': {
      tag: 'Endgame', icon: '♜', title: 'Converting a Material-Up Endgame',
      desi: [
        'Pieces trade karo, pawns nahi — extra rook ya piece ka advantage board par khul ke dikhega.',
        'Apne King ko turant center mein lao; endgame mein King attacking piece hota hai.',
        'Rook ko hamesha passed pawn ke PEECHE rakho (chahe apna ho ya opponent ka).'
      ],
      eng: [
        'Trade pieces, not pawns—simplifying makes your extra rook or piece decisive.',
        'Activate your King toward the center immediately; it is a fighting piece in the endgame.',
        'Place your Rook behind passed pawns (yours to push, theirs to stop).'
      ],
      sparFen: '8/5pk1/6p1/8/4P3/5PK1/4R3/8 w - - 0 1',
      sparLabel: 'Sparring: Convert Rook-Up Endgame (White to move)'
    },
    'Endgame slip': {
      tag: 'Endgame', icon: '♟️', title: 'Endgame Technique & King Activity',
      desi: [
        'Pawn push karne se pehle apne King ko aage lao aur opposition lo.',
        'Opponent ka counterplay (back-rank ya passed pawn) pehle band karo.',
        'Har rook move active square par karo — passive defense se endgame haarte hain.'
      ],
      eng: [
        'Bring your King forward before pushing pawns to control key promotion squares.',
        'Shut down your opponent’s counterplay and passed pawns before chasing material.',
        'Keep your Rook active; passive rooks lose endgames fast.'
      ],
      sparFen: '8/8/4k3/8/4P3/4K3/8/8 w - - 0 1',
      sparLabel: 'Sparring: King & Pawn Opposition (White to move)'
    },
    'Hung piece / big blunder': {
      tag: 'Tactics', icon: '🛡️', title: 'Zero-Blunder Pre-Move Checklist',
      desi: [
        'Tap karne se pehle 2 second ruk: jis square pe piece ja raha hai kya wo defended hai?',
        'Opponent ka pichla move kya attack kar raha hai — pehle wo threat check karo.',
        'Undefended pieces (loose pieces) hi 90% tactical forks aur blunders ka root cause hain.'
      ],
      eng: [
        'Pause 2 seconds before tapping: is the destination square safely defended?',
        'Ask what your opponent’s last move threatens before pushing your own plan.',
        'Keep pieces mutually protected—loose pieces drop to forks and double attacks.'
      ],
      sparFen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 0 5',
      sparLabel: 'Sparring: Clean Tactical Middlegame (White to move)'
    },
    'Missed forced mate': {
      tag: 'Tactics', icon: '👑', title: 'Spotting Forced Checkmates',
      desi: [
        'Har position mein pehle saare CHECKS dekho — chahe queen sacrifice hi kyun na ho.',
        'Opponent king ke escape squares gino; jo squares band hain unka fayda uthao.',
        'Back-rank weak ho ya king corner mein ho toh mate pattern turant scan karo.'
      ],
      eng: [
        'Scan every forcing check first—even surprising piece sacrifices.',
        'Count the enemy King’s escape squares and look for ways to cut them off.',
        'Watch for weak back ranks and trapped corner Kings every move.'
      ],
      sparFen: '5rk1/5ppp/8/8/8/2B5/5PPP/3QR1K1 w - - 0 1',
      sparLabel: 'Sparring: Attack the Castled King (White to move)'
    },
    'Walked into mate': {
      tag: 'Tactics', icon: '⚠️', title: 'King Safety & Back-Rank Defense',
      desi: [
        'Heavy pieces (Q/R) board par hon toh king ke liye h3/g3 (ya h6/g6) luft bana lo.',
        'King ke aage wale pawns bina strong reason ke mat push karo.',
        'Move chalne se pehle dekho opponent next move mein check ya mate toh nahi de raha.'
      ],
      eng: [
        'Create luft (h3/g3 or h6/g6) when rooks and queens remain to avoid back-rank mates.',
        'Avoid weakening the pawn shield in front of your castled King.',
        'Always check your opponent’s immediate checks and mate threats before moving.'
      ],
      sparFen: '3r2k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
      sparLabel: 'Sparring: Defend Back-Rank Rook Endgame (White to move)'
    },
    'Missed winning capture or check': {
      tag: 'Tactics', icon: '⚡', title: 'CCA Scan: Checks, Captures, Attacks',
      desi: [
        'Har turn par 3 cheezein order mein dekho: Checks -> Captures -> Attacks.',
        'Undefended opponent pieces par nazar rakho — wahi se forks aur pins bante hain.',
        'Exchange se pehle count karo: attackers >= defenders hone chahiye.'
      ],
      eng: [
        'Scan forcing moves in order every turn: Checks, then Captures, then Attacks.',
        'Spot undefended enemy pieces—they are magnets for forks, pins, and skewers.',
        'Count attackers vs defenders before entering any tactical trade.'
      ],
      sparFen: 'r2q1rk1/ppp2ppp/2n2n2/3p4/3P4/2NBPN2/PPP2PPP/R2Q1RK1 w - - 0 8',
      sparLabel: 'Sparring: Sharp Middlegame Tactics (White to move)'
    },
    'Opening mistake (<=10m)': {
      tag: 'Opening', icon: '🚀', title: 'Bulletproof First 10 Moves',
      desi: [
        'Center par pawn (e4/d4) rakho aur pehle Knights + Bishops develop karo.',
        'Opening mein ek hi piece ko baar-baar mat hilao aur move 8 se pehle castle karo.',
        'Queen ko bohot jaldi mat nikaalo warna opponent tempo ke saath develop kar lega.'
      ],
      eng: [
        'Claim the center with pawns and develop Knights and Bishops quickly.',
        'Avoid moving the same piece twice before castling (aim to castle by move 8).',
        'Keep the Queen safe early so you do not lose tempo to minor-piece attacks.'
      ],
      sparFen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
      sparLabel: 'Sparring: Solid Opening Development (Black to move)'
    },
    'Middlegame / positional slip': {
      tag: 'Lesson', icon: '🧠', title: 'Middlegame Plans & Piece Activity',
      desi: [
        'Jab koi tactic na dikhe, apna sabse inactive (sota hua) piece better square par lao.',
        'Rooks ko open files par lagao aur Knights ke liye central outposts dhundo.',
        'Har move ka ek purpose hona chahiye — aimless pawn pushes squares weak karte hain.'
      ],
      eng: [
        'When there is no tactic, find your worst-placed piece and improve it.',
        'Place Rooks on open or half-open files and plant Knights on central outposts.',
        'Avoid aimless pawn moves that permanently weaken squares around your pieces.'
      ],
      sparFen: 'r1bq1rk1/pp2bppp/2n1pn2/3p4/3P4/2N1PN2/PP2BPPP/R1BQ1RK1 w - - 0 8',
      sparLabel: 'Sparring: Positional Middlegame (White to move)'
    }
  };

  function esc(s) {
    return String(s || '').replace(/[&<>"]/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]
    ));
  }

  function getPersona() {
    return window.App.Voice?.getPersona ? window.App.Voice.getPersona() : 'desi';
  }

  function buildLessonText(habit, cfg, count, rules) {
    const head = count ? `${cfg.title} (${habit} — ${count}x logged)` : cfg.title;
    return `${head}\n\n${rules.map((r, i) => `${i + 1}. ${r}`).join('\n')}`;
  }

  function getOrderedHabits(mem) {
    const ranked = window.App.Memory ? window.App.Memory.topEntries(mem.habits, 8).map(([h]) => h) : [];
    const defaults = [
      'Lost winning endgame (up material)',
      'Hung piece / big blunder',
      'Opening mistake (<=10m)',
      'Missed forced mate'
    ];
    const list = [];
    ranked.forEach((h) => { if (CURRICULUM[h] && !list.includes(h)) list.push(h); });
    defaults.forEach((h) => { if (!list.includes(h)) list.push(h); });
    return list.slice(0, 5);
  }

  function render(box) {
    if (!box) return;
    const mem = window.App.Memory ? window.App.Memory.load() : { habits: {}, drills: [], gameIds: [] };
    const tr = window.App.Memory?.getTrends ? window.App.Memory.getTrends() : { habitTrends: {} };
    const isDesi = getPersona() === 'desi';
    const ordered = getOrderedHabits(mem);

    box.innerHTML = `
      <div class="mem-card">
        <strong>📚 Personalized Micro-Lessons</strong>
        <div class="pz-sub" style="margin-top:3px;">
          ${mem.gameIds.length
            ? 'Built from your real games. Practice your exact blunders vs Stockfish or save lessons to ★ Saved.'
            : 'Starter lessons ready! Analyze a game to attach your own real blunder positions here.'}
        </div>
      </div>
      ${ordered.map((habit, idx) => {
        const cfg = CURRICULUM[habit];
        const count = mem.habits[habit] || 0;
        const t = tr.habitTrends && tr.habitTrends[habit];
        const rules = isDesi ? cfg.desi : cfg.eng;
        const drills = (mem.drills || []).filter((d) => d.habit === habit).slice(0, 3);
        const lid = 'lesson:' + habit;
        const saved = window.App.Library ? window.App.Library.isSaved(lid) : false;
        const badge = idx === 0 && count > 0
          ? '<span class="tr-pill bad">#1 Leak</span>'
          : (t && t.status === 'improving' ? '<span class="tr-pill good">↓ Fixing</span>'
            : t && t.status === 'worse' ? '<span class="tr-pill bad">↑ Rising</span>' : '');

        return `
          <div class="ls-card" data-habit="${esc(habit)}">
            <div class="ls-head">
              <div class="ls-title">${cfg.icon} ${esc(cfg.title)}</div>
              <div class="ls-badges">
                ${count ? `<span class="lib-tag">${count}x</span>` : `<span class="lib-tag">${cfg.tag}</span>`}
                ${badge}
              </div>
            </div>
            <ol class="ls-rules">
              ${rules.map((r) => `<li>${esc(r)}</li>`).join('')}
            </ol>
            <div class="ls-examples">
              ${drills.length ? drills.map((d, di) => `
                <div class="ls-pos">
                  <div class="ls-pos-info">
                    <b>vs ${esc(d.vs)} • Move ${d.moveNum}</b>
                    <span class="pz-sub">Played ${esc(d.playedSan)}? • Best ${esc(d.bestSan)}</span>
                  </div>
                  <button class="mini-btn sf-btn act-play-drill" data-idx="${di}">⚔️ Play SF</button>
                </div>
              `).join('') : `
                <div class="ls-pos">
                  <div class="ls-pos-info">
                    <b>${esc(cfg.sparLabel)}</b>
                    <span class="pz-sub">Play it out against Stockfish</span>
                  </div>
                  <button class="mini-btn sf-btn act-play-spar">⚔️ Play SF</button>
                </div>
              `}
            </div>
            <div class="lib-actions">
              <button class="mini-btn act-save ${saved ? 'saved' : ''}">${saved ? '★ Saved' : '☆ Save Lesson'}</button>
              <button class="mini-btn act-listen">🔊 Listen</button>
              ${drills.length ? '<button class="mini-btn tr-drill-btn act-drill">🎯 Drill All</button>' : ''}
            </div>
          </div>
        `;
      }).join('')}
    `;

    box.querySelectorAll('.ls-card').forEach((card) => {
      const habit = card.dataset.habit;
      const cfg = CURRICULUM[habit];
      const count = mem.habits[habit] || 0;
      const rules = isDesi ? cfg.desi : cfg.eng;
      const drills = (mem.drills || []).filter((d) => d.habit === habit).slice(0, 3);
      const fullText = buildLessonText(habit, cfg, count, rules);
      const lid = 'lesson:' + habit;

      card.querySelectorAll('.act-play-drill').forEach((btn) => {
        btn.onclick = () => {
          const d = drills[Number(btn.dataset.idx)];
          if (d && window.App.startPlayVsSf) {
            const side = d.fen.split(' ')[1] === 'b' ? 'black' : 'white';
            window.App.startPlayVsSf(d.fen, side, `Redemption vs Stockfish! (Move ${d.moveNum} vs ${d.vs} — beat your old ${d.playedSan}?)`);
          }
        };
      });

      const sparBtn = card.querySelector('.act-play-spar');
      if (sparBtn) {
        sparBtn.onclick = () => {
          if (window.App.startPlayVsSf) {
            const side = cfg.sparFen.split(' ')[1] === 'b' ? 'black' : 'white';
            window.App.startPlayVsSf(cfg.sparFen, side, cfg.sparLabel);
          }
        };
      }

      const saveBtn = card.querySelector('.act-save');
      if (saveBtn && window.App.Library) {
        saveBtn.onclick = () => {
          const on = window.App.Library.toggleLesson(lid, `${cfg.icon} ${cfg.title}`, fullText, cfg.tag);
          saveBtn.textContent = on ? '★ Saved' : '☆ Save Lesson';
          saveBtn.classList.toggle('saved', on);
        };
      }

      card.querySelector('.act-listen').onclick = () => {
        if (window.App.Voice) {
          window.App.Voice.unlock();
          window.App.Voice.speak(fullText, true);
        }
      };

      const drillBtn = card.querySelector('.act-drill');
      if (drillBtn) {
        drillBtn.onclick = () => {
          if (window.App.jumpToHabitDrill) window.App.jumpToHabitDrill(habit);
        };
      }
    });
  }

  return { render };
})();
