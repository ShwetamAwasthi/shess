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

  function getPersona() {
    return V.getPersona ? V.getPersona() : (localStorage.getItem('shess_persona_v2') || 'desi');
  }

  function getProvider() {
    return localStorage.getItem('shess_provider_v2') || 'local';
  }

  function localExplain(sub, persona) {
    if (!sub) return '';
    if (window.App.Explainer) return window.App.Explainer.explainMove(sub, persona);
    return sub.text || '';
  }

  function getCachedAi(sub, persona) {
    if (!sub || !sub.aiText) return '';
    return sub.aiPersona === persona ? sub.aiText : '';
  }

  function syncAutoBtn() {
    const btn = $('btn-auto');
    if (!btn) return;
    btn.textContent = MODE_LABELS[autoMode];
    btn.classList.toggle('on', autoMode !== 'off');
    btn.title = autoMode === 'mistakes' ? 'Auto: Mistakes & Blunders only'
      : autoMode === 'all' ? 'Auto: Every move' : 'Auto: Off (tap Ask)';
  }

  function syncProviderUI() {
    const isLocal = $('ai-provider').value === 'local';
    $('ai-key').classList.toggle('hidden', isLocal);
  }

  $('ai-provider').value = getProvider();
  $('ai-key').value = localStorage.getItem('shess_api_key') || '';
  if ($('coach-persona')) $('coach-persona').value = getPersona();
  if ($('voice-select')) $('voice-select').value = localStorage.getItem('shess_voice_v2') || 'device';
  $('btn-voice').textContent = voiceOn ? 'Voice: ON' : 'Voice: OFF';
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
    if ($('bot-mouth')) $('bot-mouth').setAttribute('d', MOUTHS[mood]);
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
    const provider = getProvider();
    const key = (localStorage.getItem('shess_api_key') || '').trim();
    const localText = localExplain(sub, persona);

    if (provider === 'local' || !key) {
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
      sub.aiText = reply;
      sub.aiPersona = persona;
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
    if (sub.isBookmark) {
      setMood(sub.cls || 'idle');
      window.App.setBubble(sub.text);
      return;
    }

    const persona = getPersona();
    const cached = getCachedAi(sub, persona);
    const display = cached || localExplain(sub, persona);
    setMood(sub.cls);
    window.App.setBubble(display);

    const isErr = sub.cls === 'mistake' || sub.cls === 'blunder';
    const shouldAuto = autoMode === 'all' || (autoMode === 'mistakes' && isErr);
    if (!shouldAuto) return;

    const provider = getProvider();
    const hasKey = !!(localStorage.getItem('shess_api_key') || '').trim();
    if (cached || provider === 'local' || !hasKey) {
      V.speak(display);
    } else {
      const targetPly = st.ply;
      debounceTimer = setTimeout(() => { if (st.ply === targetPly) explainPly(targetPly, false); }, 380);
    }
  };

  function renderMemory() {
    if (!window.App.Memory) return;
    const mem = window.App.Memory.load();
    const ds = window.App.Memory.getDrillStats ? window.App.Memory.getDrillStats() : { total: 0, mastered: 0, due: 0 };
    const box = $('memory-panel');
    if (!mem.gameIds.length) { box.innerHTML = '<div class="mem-card">No games remembered yet. Load and Analyze a game first.</div>'; return; }
    const habits = window.App.Memory.topEntries(mem.habits, 5);
    const pieces = window.App.Memory.topEntries(mem.pieces, 4);
    box.innerHTML = `
      <div class="mem-card">
        <strong>Games Reviewed: ${mem.gameIds.length}</strong>
        <div style="color:#94a3b8;font-size:12px;margin-top:4px;">Opening: ${mem.phases.opening} • Mid: ${mem.phases.middlegame} • End: ${mem.phases.endgame} mistakes</div>
        <div style="color:#86efac;font-size:12px;margin-top:4px;">🎯 Personal Drills: ${ds.mastered}/${ds.total} mastered (${ds.due} due now)</div>
      </div>
      <div class="mem-card"><strong>Frequent Repeated Mistakes</strong>${habits.length ? habits.map(([k, v]) => `<div class="mem-row"><span>${k}</span><b>${v}x</b></div>`).join('') : '<div class="mem-row">No major blunders logged yet!</div>'}</div>
      <div class="mem-card"><strong>Most Blundered Pieces</strong>${pieces.map(([k, v]) => `<div class="mem-row"><span>${k}</span><b>${v}x</b></div>`).join('')}</div>
      <div class="row"><button id="btn-audit-habits" class="btn ai-btn full">Coach Me on My Habits</button><button id="btn-reset-mem" class="btn">Reset</button></div>
      <div class="mem-card"><strong>Recent Reviewed Games</strong>${mem.games.slice(0, 8).map((g) => `<div class="mem-row"><span>vs ${g.vs} (${g.result})${g.acc ? ` • ${g.acc}%` : ''}</span><span>${g.blunders}?? ${g.mistakes}?</span></div>`).join('')}</div>`;
    $('btn-reset-mem').onclick = () => { if (confirm('Clear all game memory?')) { window.App.Memory.clear(); renderMemory(); } };
    $('btn-audit-habits').onclick = () => { setDrawerTab('general'); sendGeneral('Audit my repeated mistakes and stats'); };
  }

  function renderQuickPrompts() {
    const bar = $('chat-quick');
    if (!bar || !window.App.Explainer) return;
    bar.innerHTML = window.App.Explainer.QUICK_PROMPTS
      .map((q) => `<button class="pz-chip" data-q="${q.text}">${q.label}</button>`).join('');
    bar.querySelectorAll('button').forEach((b) => {
      b.onclick = () => sendGeneral(b.dataset.q);
    });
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
    const provider = getProvider();
    const hasKey = !!(localStorage.getItem('shess_api_key') || '').trim();

    if (provider === 'local' || !hasKey) {
      const reply = window.App.Explainer
        ? window.App.Explainer.answerChat(text, st, persona)
        : 'Local coach ready.';
      generalLog.push({ role: 'user', text }, { role: 'assistant', text: reply });
      localStorage.setItem('shess_gen_log', JSON.stringify(generalLog.slice(-30)));
      renderChat();
      V.speak(reply);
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
    $('tab-memory').classList.toggle('active', t === 'memory');
    if ($('tab-saved')) $('tab-saved').classList.toggle('active', t === 'saved');
    $('tab-general').classList.toggle('active', t === 'general');
    $('memory-panel').classList.toggle('hidden', t !== 'memory');
    if ($('saved-panel')) $('saved-panel').classList.toggle('hidden', t !== 'saved');
    $('chat-area').classList.toggle('hidden', t !== 'general');
    if (t === 'memory') renderMemory();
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
  $('btn-auto').onclick = () => {
    autoMode = MODES[(MODES.indexOf(autoMode) + 1) % MODES.length];
    localStorage.setItem('shess_auto', autoMode);
    syncAutoBtn();
    if (autoMode === 'off') V.stop();
  };
  $('btn-explain-now').onclick = () => { V.unlock(); explainPly(st.ply, true); };
  $('btn-speak-now').onclick = $('bot-avatar').onclick = () => { V.unlock(); V.speak($('subtitle-text').textContent, true); };
  $('btn-coach').onclick = () => { $('coach-drawer').classList.remove('hidden'); setDrawerTab(drawerTab); };
  $('btn-close-coach').onclick = () => $('coach-drawer').classList.add('hidden');
  $('tab-memory').onclick = () => setDrawerTab('memory');
  if ($('tab-saved')) $('tab-saved').onclick = () => setDrawerTab('saved');
  $('tab-general').onclick = () => setDrawerTab('general');
  $('btn-settings').onclick = () => $('coach-settings').classList.toggle('hidden');
  $('btn-voice').onclick = () => { voiceOn = !voiceOn; localStorage.setItem('shess_voice', voiceOn ? 'on' : 'off'); $('btn-voice').textContent = voiceOn ? 'Voice: ON' : 'Voice: OFF'; if (!voiceOn) V.stop(); };
  ['coach-persona', 'voice-select'].forEach((id) => {
    if ($(id)) $(id).onchange = () => {
      savePrefs();
      if (id === 'coach-persona' && st.subtitles[st.ply] && !st.subtitles[st.ply].isBookmark) {
        const sub = st.subtitles[st.ply];
        window.App.setBubble(getCachedAi(sub, getPersona()) || localExplain(sub, getPersona()));
      }
    };
  });
  if ($('btn-test-voice')) $('btn-test-voice').onclick = () => { V.unlock(); savePrefs(); V.speak(V.TESTS[getPersona()] || V.TESTS.desi, true, true); };
  $('btn-save-key').onclick = () => { savePrefs(); $('coach-settings').classList.add('hidden'); };
  $('btn-clear-chat').onclick = () => { generalLog = []; localStorage.removeItem('shess_gen_log'); renderChat(); };
  $('btn-send-coach').onclick = () => { const t = $('coach-input').value.trim(); if (t) { $('coach-input').value = ''; sendGeneral(t); } };
  $('coach-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btn-send-coach').click(); });
})();
