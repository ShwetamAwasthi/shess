(function () {
  const $ = (id) => document.getElementById(id);
  const st = window.App.state;
  const V = window.App.Voice || {
    speak: () => {}, stop: () => {}, unlock: () => {}, getPersona: () => 'desi',
    PERSONAS: { desi: 'You are Shess, a witty Indian chess coach speaking casual Hinglish.' },
    TESTS: { desi: 'Bhai ready ho? Shess Bot taiyaar hai.' }
  };

  let drawerTab = 'memory';
  let voiceOn = localStorage.getItem('shess_voice') !== 'off';
  let generalLog = JSON.parse(localStorage.getItem('shess_gen_log') || '[]');
  let debounceTimer = null;

  const MODES = ['mistakes', 'all', 'off'];
  const MODE_LABELS = { mistakes: 'Auto!', all: 'All', off: 'Off' };
  const savedAuto = localStorage.getItem('shess_auto');
  let autoMode = MODES.includes(savedAuto) ? savedAuto : (savedAuto === 'off' ? 'off' : 'mistakes');

  const MOUTHS = {
    idle: 'M24 43 Q32 46 40 43', best: 'M22 41 Q32 51 42 41', good: 'M24 42 Q32 48 40 42',
    inaccuracy: 'M24 44 L40 44', mistake: 'M24 47 Q32 41 40 47',
    blunder: 'M27 45 A5 5 0 1 0 37 45 A5 5 0 1 0 27 45'
  };

  function esc(s) {
    return String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  function getPersona() { return V.getPersona ? V.getPersona() : (localStorage.getItem('shess_persona_v2') || 'desi'); }
  function getProvider() { return localStorage.getItem('shess_provider_v2') || 'local'; }
  function localExplain(sub, persona) {
    if (!sub) return '';
    return window.App.Explainer ? window.App.Explainer.explainMove(sub, persona) : (sub.text || '');
  }
  function getCachedAi(sub, persona) { return sub && sub.aiText && sub.aiPersona === persona ? sub.aiText : ''; }

  function syncAutoBtn() {
    const btn = $('btn-auto');
    if (!btn) return;
    btn.textContent = MODE_LABELS[autoMode];
    btn.classList.toggle('on', autoMode !== 'off');
    btn.title = autoMode === 'mistakes' ? 'Auto: Mistakes & Blunders only'
      : autoMode === 'all' ? 'Auto: Every move' : 'Auto: Off (tap Ask)';
  }

  function syncProviderUI() {
    $('ai-key').classList.toggle('hidden',$('ai-provider').value === 'local');
  }

    $('ai-provider').value = getProvider();
  $('ai-key').value = localStorage.getItem('shess_api_key') || '';
  if ($('coach-persona')) $('coach-persona').value = getPersona();
  if ($('voice-select')) $('voice-select').value = localStorage.getItem('shess_voice_v2') || 'device';
  $('btn-voice').textContent = voiceOn ? '\uD83D\uDD0A' : '\uD83D\uDD07';
  syncAutoBtn();
  syncProviderUI();


  window.App.setBubble = function (text) {
    const safe = String(text || '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    $('subtitle-text').innerHTML = safe
      .replace(/\$([^$\n]+?)\$/g, '<strong>$1</strong>')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  };

  function setMood(cls) {
    const mood = MOUTHS[cls] ? cls : 'idle';
    const av = $('bot-avatar');
    av.classList.remove('mood-idle', 'mood-best', 'mood-good', 'mood-inaccuracy', 'mood-mistake', 'mood-blunder');
    void av.offsetWidth;
    av.classList.add('mood-' + mood);
    if ($('bot-mouth'))$('bot-mouth').setAttribute('d', MOUTHS[mood]);
  }

  async function callLLM(sysPrompt, history) {
    const provider = getProvider();
    const key = (localStorage.getItem('shess_api_key') || '').trim();
    if (provider === 'local' || !key) throw new Error('LOCAL_MODE');
    if (provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(key)}`;
      const res = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: sysPrompt }] },
          contents: history.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.text }] }))
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Gemini API error');
      return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || 'No response.';
    }
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        messages: [{ role: 'system', content: sysPrompt }, ...history.map((m) => ({ role: m.role, content: m.text }))]
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || 'Groq API error');
    return data.choices?.[0]?.message?.content?.trim() || 'No response.';
  }
  window.App.callLLM = callLLM;

  async function explainPly(ply, force) {
    const sub = st.subtitles[ply];
    if (!sub || sub.isBookmark) return;
    const persona = getPersona();
    const key = (localStorage.getItem('shess_api_key') || '').trim();
    const localText = localExplain(sub, persona);

    if (getProvider() === 'local' || !key) {
      window.App.setBubble(localText);
      V.speak(localText, !!force);
      return;
    }

    const cached = getCachedAi(sub, persona);
    if (cached && !force) { window.App.setBubble(cached); V.speak(cached); return; }

    const repeat = window.App.Memory ? window.App.Memory.matchRepeat(sub) : '';
    const profile = window.App.Memory ? window.App.Memory.getPromptProfile() : '';
    const side = sub.color === 'w' ? 'White' : 'Black';

    $('bot-avatar').classList.add('thinking');
    window.App.setBubble(`${localText} (${persona === 'desi' ? 'Shess Bot soch raha hai...' : 'Thinking...'})`);
    const sys = [
      V.PERSONAS[persona] || V.PERSONAS.desi,
      'In 2 short sentences max: (1) explain why the played move got its grade, (2) state the best move here and why it works.',
      persona === 'desi' ? 'STRICT LANGUAGE RULE: Write the entire subtitle in natural Hinglish. Do NOT reply in plain English.' : '',
      'Write moves in plain text only—never use LaTeX or $ symbols.',
      repeat ? `REPEAT HABIT ALERT: ${repeat}. Call them out on repeating this!` : '',
      profile,
      `Move ${sub.moveNum} (${side}): Played ${sub.playedSan} [${sub.label}], Eval ${sub.evalBefore} -> ${sub.evalAfter}`,
      `Best move: ${sub.bestSan} | Best line: ${sub.bestLine || sub.bestSan} | Refutation: ${sub.refutation || 'N/A'}`
    ].filter(Boolean).join('\n');

    try {
      const userAsk = persona === 'desi' ? 'Bhai is move ko Hinglish mein explain kar.' : 'Coach me on this move.';
      const reply = await callLLM(sys, [{ role: 'user', text: userAsk }]);
      sub.aiText = reply; sub.aiPersona = persona;
      window.App.saveAnalysisCache();
      if (st.ply === ply) { window.App.setBubble(reply); V.speak(reply); }
    } catch {
      if (st.ply === ply) { window.App.setBubble(localText); V.speak(localText); }
    } finally {
      $('bot-avatar').classList.remove('thinking');
    }
  }

  window.App.onPlyChange = function () {
    clearTimeout(debounceTimer);
    V.stop();
    $('bot-avatar').classList.remove('thinking');
    if (window.App.Library) window.App.Library.syncBookmarkBtn();

    const sub = st.subtitles[st.ply];
    if (!sub) { setMood('idle'); return; }
    if (sub.isBookmark) { setMood(sub.cls || 'idle'); window.App.setBubble(sub.text); return; }

    const persona = getPersona();
    const cached = getCachedAi(sub, persona);
    const display = cached || localExplain(sub, persona);
    setMood(sub.cls);
    window.App.setBubble(display);

    const isErr = sub.cls === 'mistake' || sub.cls === 'blunder';
    const shouldAuto = autoMode === 'all' || (autoMode === 'mistakes' && isErr);
    if (!shouldAuto) return;

    const hasKey = !!(localStorage.getItem('shess_api_key') || '').trim();
    if (cached || getProvider() === 'local' || !hasKey) V.speak(display);
    else {
      const targetPly = st.ply;
      debounceTimer = setTimeout(() => { if (st.ply === targetPly) explainPly(targetPly, false); }, 380);
    }
  };
  function jumpToHabitDrill(habit) {
    $('coach-drawer')?.classList.add('hidden');
    $('tab-mode-puzzles')?.click();
    const drillTab = $('pz-sub-drills');
    if (drillTab && !drillTab.classList.contains('ai-btn')) drillTab.click();
    const chips = document.querySelectorAll('#puzzle-view .pz-chip');
    const match = Array.from(chips).find((c) => c.dataset.habit === habit);
    if (match) match.click();
  }
  window.App.jumpToHabitDrill = jumpToHabitDrill;

  function renderTrendPill(t) {
    if (!t) return '';
    if (t.status === 'improving') return '<span class="tr-pill good">↓ Fixing</span>';
    if (t.status === 'worse') return '<span class="tr-pill bad">↑ Rising</span>';
    return '<span class="tr-pill flat">→ Steady</span>';
  }

  function renderMemory() {
    if (!window.App.Memory) return;
    const mem = window.App.Memory.load();
    const ds = window.App.Memory.getDrillStats ? window.App.Memory.getDrillStats() : { total: 0, mastered: 0, due: 0 };
    const tr = window.App.Memory.getTrends ? window.App.Memory.getTrends() : null;
    const box = $('memory-panel');
    if (!mem.gameIds.length) {
      box.innerHTML = '<div class="mem-card">No games remembered yet. Load and Analyze a game first — or open the <b>Lessons</b> tab to practice starter endgames vs Stockfish.</div>';
      return;
    }

    const habits = window.App.Memory.topEntries(mem.habits, 5);
    const pieces = window.App.Memory.topEntries(mem.pieces, 4);
    const accVal = tr && tr.recentAcc !== null ? tr.recentAcc.toFixed(1) + '%' : (tr && tr.avgAcc !== null ? tr.avgAcc.toFixed(1) + '%' : '—');
    const errVal = tr && tr.recentErr !== null ? tr.recentErr.toFixed(1) : (tr && tr.avgErr !== null ? tr.avgErr.toFixed(1) : '—');
    const accBadge = tr && tr.accDelta !== null ? `<span class="tr-pill ${tr.accDelta >= 0 ? 'good' : 'bad'}">${tr.accDelta >= 0 ? '+' : ''}${tr.accDelta}%</span>` : '';
    const errBadge = tr && tr.errDelta !== null ? `<span class="tr-pill ${tr.errDelta <= 0 ? 'good' : 'bad'}">${tr.errDelta > 0 ? '+' : ''}${tr.errDelta}</span>` : '';

    const sparkBars = tr && tr.spark.some((g) => typeof g.acc === 'number')
      ? `<div class="tr-spark">${tr.spark.map((g) => {
          const val = typeof g.acc === 'number' ? g.acc : 50;
          const col = val >= 80 ? '#22c55e' : val >= 65 ? '#38bdf8' : val >= 50 ? '#f59e0b' : '#ef4444';
          return `<div class="tr-bar-col" title="vs ${esc(g.vs)}: ${g.acc != null ? g.acc + '%' : 'N/A'} (${g.errs} err)"><div class="tr-bar" style="height:${Math.max(14, Math.round(val))}%;background:${col}"></div><span>${g.acc != null ? Math.round(g.acc) : '–'}</span></div>`;
        }).join('')}</div>`
      : '';

    const drillHabits = new Set((mem.drills || []).map((d) => d.habit));

    box.innerHTML = `
      <div class="mem-card">
        <div class="tr-head"><strong>📈 Progress Tracker (${mem.gameIds.length} games)</strong><span class="pz-sub">${tr && tr.win ? `Last ${tr.win} vs Prev ${tr.win}` : 'Analyze 2+ games for trends'}</span></div>
        <div class="tr-grid">
          <div class="tr-stat"><div class="pz-sub">Accuracy</div><div class="tr-val">${accVal} ${accBadge}</div></div>
          <div class="tr-stat"><div class="pz-sub">Errors/Game</div><div class="tr-val">${errVal} ${errBadge}</div></div>
          <div class="tr-stat"><div class="pz-sub">Drills Fixed</div><div class="tr-val">${ds.mastered}/${ds.total}</div></div>
        </div>
        ${sparkBars}
        <div class="pz-sub" style="margin-top:6px;">Phase Leaks — Open: ${mem.phases.opening} • Mid: ${mem.phases.middlegame} • End: ${mem.phases.endgame}</div>
      </div>
      <div class="mem-card">
        <strong>Weakness Trends</strong>
        ${habits.length ? habits.map(([k, v]) => `<div class="mem-row"><span class="tr-hab-name">${esc(k)} <b>(${v}x)</b> ${renderTrendPill(tr && tr.habitTrends[k])}</span>${drillHabits.has(k) ? `<button class="mini-btn tr-drill-btn" data-habit="${esc(k)}">🎯 Drill</button>` : ''}</div>`).join('') : '<div class="mem-row">No major blunders logged yet!</div>'}
      </div>
      <div class="row"><button id="btn-open-lessons" class="btn accent full">📚 Fix #1 Leak Lesson</button><button id="btn-audit-habits" class="btn ai-btn full">📈 Progress Audit</button></div>
      <div class="mem-card"><strong>Most Blundered Pieces</strong>${pieces.map(([k, v]) => `<div class="mem-row"><span>${esc(k)}</span><b>${v}x</b></div>`).join('')}</div>
      <div class="mem-card">
        <div class="tr-head"><strong>Recent Reviewed Games</strong><button id="btn-reset-mem" class="mini-btn">Reset</button></div>
        ${mem.games.slice(0, 8).map((g) => `<div class="mem-row"><span>vs ${esc(g.vs)} (${esc(g.result)})${g.acc != null ? ` • ${g.acc}%` : ''}</span><span>${g.blunders}?? ${g.mistakes}?</span></div>`).join('')}
      </div>
    `;

    box.querySelectorAll('.tr-drill-btn').forEach((b) => { b.onclick = () => jumpToHabitDrill(b.dataset.habit); });
    $('btn-open-lessons').onclick = () => setDrawerTab('lessons');
    $('btn-reset-mem').onclick = () => { if (confirm('Clear all game memory?')) { window.App.Memory.clear(); renderMemory(); } };
    $('btn-audit-habits').onclick = () => { setDrawerTab('general'); sendGeneral('Am I improving? Show my progress trend'); };
  }

  function renderQuickPrompts() {
    const bar = $('chat-quick');
    if (!bar || !window.App.Explainer) return;
    bar.innerHTML = window.App.Explainer.QUICK_PROMPTS.map((q) => `<button class="pz-chip" data-q="${esc(q.text)}">${esc(q.label)}</button>`).join('');
    bar.querySelectorAll('button').forEach((b) => { b.onclick = () => sendGeneral(b.dataset.q); });
  }

  function renderChat() {
    renderQuickPrompts();
    const box = $('coach-messages'); box.innerHTML = '';
    if (!generalLog.length) {
      box.innerHTML = `<div class="msg assistant">${getPersona() === 'desi' ? 'Shess Bot ready hai bhai! Zero API key mode ON — neeche quick buttons dabao ya kuch bhi pooch!' : 'Shess Bot ready (key-free local mode). Tap a quick prompt below or ask anything!'}</div>`;
      return;
    }
    generalLog.forEach((m, idx) => {
      const div = document.createElement('div'); div.className = 'msg ' + m.role;
      const body = document.createElement('div'); body.textContent = m.text;
      div.appendChild(body);
      if (m.role === 'assistant' && !m.text.endsWith('...')) {
        const bar = document.createElement('div'); bar.className = 'msg-bar';
        const spk = document.createElement('button'); spk.className = 'msg-act'; spk.textContent = '🔊';
        spk.onclick = () => { V.unlock(); V.speak(m.text, true); };
        bar.appendChild(spk);
        if (window.App.Library) {
          const lid = 'chat:' + m.text.slice(0, 60);
          const prevUser = idx > 0 && generalLog[idx - 1].role === 'user' ? generalLog[idx - 1].text : 'Coach Lesson';
          const sv = document.createElement('button'); sv.className = 'msg-act';
          const syncSv = () => {
            const on = window.App.Library.isSaved(lid);
            sv.textContent = on ? '★ Saved' : '☆ Save';
            sv.classList.toggle('saved', on);
          };
          syncSv();
          sv.onclick = () => { window.App.Library.toggleLesson(lid, prevUser, m.text, 'Lesson'); syncSv(); };
          bar.appendChild(sv);
        }
        div.appendChild(bar);
      }
      box.appendChild(div);
    });
    box.scrollTop = box.scrollHeight;
  }

  async function sendGeneral(text) {
    V.unlock();
    const persona = getPersona();
    const hasKey = !!(localStorage.getItem('shess_api_key') || '').trim();
    if (getProvider() === 'local' || !hasKey) {
      const reply = window.App.Explainer ? window.App.Explainer.answerChat(text, st, persona) : 'Local coach ready.';
      generalLog.push({ role: 'user', text }, { role: 'assistant', text: reply });
      localStorage.setItem('shess_gen_log', JSON.stringify(generalLog.slice(-30)));
      renderChat(); V.speak(reply);
      return;
    }
    generalLog.push({ role: 'user', text }, { role: 'assistant', text: persona === 'desi' ? 'Soch raha hoon...' : 'Thinking...' });
    renderChat();
    const p = V.PERSONAS[persona] || V.PERSONAS.desi;
    const langRule = persona === 'desi' ? '\nReply strictly in casual Hinglish.' : '';
    try {
      const reply = await callLLM(`${p}${langRule}\n${window.App.Memory ? window.App.Memory.getPromptProfile() : ''}`, generalLog.slice(0, -1).slice(-8));
      generalLog[generalLog.length - 1].text = reply;
      localStorage.setItem('shess_gen_log', JSON.stringify(generalLog.slice(-30)));
      renderChat(); V.speak(reply);
    } catch {
      const fallback = window.App.Explainer ? window.App.Explainer.answerChat(text, st, persona) : 'Offline mode active.';
      generalLog[generalLog.length - 1].text = fallback;
      localStorage.setItem('shess_gen_log', JSON.stringify(generalLog.slice(-30)));
      renderChat(); V.speak(fallback);
    }
  }

  function setDrawerTab(t) {
    drawerTab = t;
    ['memory', 'lessons', 'saved', 'general'].forEach((k) => { $('tab-' + k)?.classList.toggle('active', t === k); });
    $('memory-panel').classList.toggle('hidden', t !== 'memory');
    $('lessons-panel')?.classList.toggle('hidden', t !== 'lessons');
    $('saved-panel')?.classList.toggle('hidden', t !== 'saved');
    $('chat-area').classList.toggle('hidden', t !== 'general');
    if (t === 'memory') renderMemory();
    else if (t === 'lessons' && window.App.Lessons) window.App.Lessons.render($('lessons-panel'));
    else if (t === 'saved' && window.App.Library) window.App.Library.render($('saved-panel'));
    else renderChat();
  }

  function savePrefs() {
    localStorage.setItem('shess_provider_v2', $('ai-provider').value);
    localStorage.setItem('shess_api_key', $('ai-key').value.trim());
    if ($('coach-persona')) localStorage.setItem('shess_persona_v2', $('coach-persona').value);
    if ($('voice-select')) localStorage.setItem('shess_voice_v2', $('voice-select').value);
    syncProviderUI();
  }

  $('ai-provider').onchange = savePrefs;
  $('btn-auto').onclick = () => { autoMode = MODES[(MODES.indexOf(autoMode) + 1) % MODES.length]; localStorage.setItem('shess_auto', autoMode); syncAutoBtn(); if (autoMode === 'off') V.stop(); };
  $('btn-explain-now').onclick = () => { V.unlock(); explainPly(st.ply, true); };
  $('btn-speak-now').onclick = $('bot-avatar').onclick = () => { V.unlock(); V.speak($('subtitle-text').textContent, true); };
  $('btn-coach').onclick = () => { $('coach-drawer').classList.remove('hidden'); setDrawerTab(drawerTab); };
  $('btn-close-coach').onclick = () => $('coach-drawer').classList.add('hidden');
  $('tab-memory').onclick = () => setDrawerTab('memory');
  if ($('tab-lessons')) $('tab-lessons').onclick = () => setDrawerTab('lessons');
  if ($('tab-saved')) $('tab-saved').onclick = () => setDrawerTab('saved');
  $('tab-general').onclick = () => setDrawerTab('general');
  $('btn-settings').onclick = () => $('coach-settings').classList.toggle('hidden');
  $('btn-voice').onclick = () => { voiceOn = !voiceOn; localStorage.setItem('shess_voice', voiceOn ? 'on' : 'off'); $('btn-voice').textContent = voiceOn ? '🔊' : '🔇'; if (!voiceOn) V.stop(); };
  ['coach-persona', 'voice-select'].forEach((id) => {
    if ($(id)) $(id).onchange = () => {
      savePrefs();
      if (id === 'coach-persona') {
        if (st.subtitles[st.ply] && !st.subtitles[st.ply].isBookmark) {
          const sub = st.subtitles[st.ply];
          window.App.setBubble(getCachedAi(sub, getPersona()) || localExplain(sub, getPersona()));
        }
        if (drawerTab === 'lessons' && window.App.Lessons) window.App.Lessons.render($('lessons-panel'));
      }
    };
  });
  if ($('btn-test-voice')) $('btn-test-voice').onclick = () => { V.unlock(); savePrefs(); V.speak(V.TESTS[getPersona()] || V.TESTS.desi, true, true); };
  $('btn-save-key').onclick = () => { savePrefs(); $('coach-settings').classList.add('hidden'); };
  $('btn-clear-chat').onclick = () => { generalLog = []; localStorage.removeItem('shess_gen_log'); renderChat(); };
  $('btn-send-coach').onclick = () => { const t = $('coach-input').value.trim(); if (t) { $('coach-input').value = ''; sendGeneral(t); } };
  $('coach-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btn-send-coach').click(); });
})();
