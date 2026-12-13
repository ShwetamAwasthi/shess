(function () {
  const $ = (id) => document.getElementById(id);
  const st = window.App.state;

  let drawerTab = 'memory';
  let voiceOn = localStorage.getItem('shess_voice') !== 'off';
  let autoOn = localStorage.getItem('shess_auto') !== 'off';
  let generalLog = JSON.parse(localStorage.getItem('shess_gen_log') || '[]');
  let debounceTimer = null, speakGuard = null;

  const MOUTHS = {
    idle: 'M24 43 Q32 46 40 43',
    best: 'M22 41 Q32 51 42 41',
    good: 'M24 42 Q32 48 40 42',
    inaccuracy: 'M24 44 L40 44',
    mistake: 'M24 47 Q32 41 40 47',
    blunder: 'M27 45 A5 5 0 1 0 37 45 A5 5 0 1 0 27 45'
  };
  const STYLES = {
    normal: { pitch: 1.0, rate: 1.05 },
    deep: { pitch: 0.72, rate: 0.96 },
    hype: { pitch: 1.18, rate: 1.18 },
    calm: { pitch: 0.88, rate: 0.92 },
    robot: { pitch: 0.58, rate: 1.08 }
  };

  $('ai-provider').value = localStorage.getItem('shess_provider') || 'gemini';
  $('ai-key').value = localStorage.getItem('shess_api_key') || '';
  if ($('voice-style')) $('voice-style').value = localStorage.getItem('shess_voice_style') || 'normal';
  $('btn-voice').textContent = voiceOn ? 'Voice: ON' : 'Voice: OFF';
  $('btn-auto').classList.toggle('on', autoOn);

  function populateVoices() {
    const sel = $('voice-select');
    if (!sel || !('speechSynthesis' in window)) return;
    const all = window.speechSynthesis.getVoices();
    if (!all.length) return;
    const en = all.filter((v) => v.lang && v.lang.toLowerCase().startsWith('en'));
    const list = en.length ? en : all;
    const saved = localStorage.getItem('shess_voice_uri') || '';
    sel.innerHTML = '<option value="">Auto English Voice</option>';
    list.forEach((v) => {
      const opt = document.createElement('option');
      opt.value = v.voiceURI;
      opt.textContent = `${v.name.replace(/Google\s*/i, '')} (${v.lang})`;
      if (v.voiceURI === saved) opt.selected = true;
      sel.appendChild(opt);
    });
  }
  if ('speechSynthesis' in window) {
    populateVoices();
    window.speechSynthesis.onvoiceschanged = populateVoices;
  }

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

  window.App.unlockVoice = function () {
    if (!voiceOn || !('speechSynthesis' in window)) return;
    try { const u = new SpeechSynthesisUtterance(''); u.volume = 0; window.speechSynthesis.speak(u); } catch {}
  };

  function speak(text, force) {
    if ((!voiceOn && !force) || !('speechSynthesis' in window) || !text) return;
    try {
      clearTimeout(speakGuard);
      window.speechSynthesis.cancel();
      window.speechSynthesis.resume();
      const u = new SpeechSynthesisUtterance(text.replace(/[*#`_$]/g, '').replace(/\.\.\./g, ' '));
      const style = STYLES[localStorage.getItem('shess_voice_style') || 'normal'] || STYLES.normal;
      u.pitch = style.pitch; u.rate = style.rate;
      const voices = window.speechSynthesis.getVoices();
      const savedUri = localStorage.getItem('shess_voice_uri') || '';
      const chosen = voices.find((v) => v.voiceURI === savedUri) || voices.find((v) => v.lang && v.lang.startsWith('en'));
      if (chosen) { u.voice = chosen; u.lang = chosen.lang; } else u.lang = 'en-US';
      const stopAnim = () => { clearTimeout(speakGuard); $('bot-avatar').classList.remove('speaking'); };
      u.onstart = () => $('bot-avatar').classList.add('speaking');
      u.onend = u.onerror = stopAnim;
      speakGuard = setTimeout(stopAnim, Math.max(4000, text.length * 110));
      window.speechSynthesis.speak(u);
    } catch {}
  }

  async function callLLM(sysPrompt, history) {
    const provider = localStorage.getItem('shess_provider') || 'gemini';
    const key = (localStorage.getItem('shess_api_key') || '').trim();
    if (!key) throw new Error('Tap Menu -> Key to add your free API key.');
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

  async function explainPly(ply, force) {
    const sub = st.subtitles[ply];
    if (!sub) return;
    if (sub.aiText && !force) { window.App.setBubble(sub.aiText); speak(sub.aiText); return; }
    const repeat = window.App.Memory ? window.App.Memory.matchRepeat(sub) : '';
    const profile = window.App.Memory ? window.App.Memory.getPromptProfile() : '';
    const side = sub.color === 'w' ? 'White' : 'Black';

    $('bot-avatar').classList.add('thinking');
    window.App.setBubble(`${sub.text} (Shess Bot thinking...)`);
    const sys = [
      'You are Shess, a sharp, friendly chess coach avatar speaking beside the board.',
      'In 2 short sentences max: (1) explain why the played move got its grade, (2) state what the best move here is and why it works.',
      'Write moves in plain text only—never use LaTeX or $ symbols.',
      repeat ? `REPEAT HABIT ALERT: The player repeated this mistake pattern: ${repeat}. Explicitly warn them they keep making this mistake!` : '',
      profile,
      `Move ${sub.moveNum} (${side}): Played ${sub.playedSan} [${sub.label}], Eval ${sub.evalBefore} -> ${sub.evalAfter}`,
      `Best move: ${sub.bestSan} | Best line: ${sub.bestLine || sub.bestSan} | Refutation: ${sub.refutation || 'N/A'}`
    ].filter(Boolean).join('\n');

    try {
      const reply = await callLLM(sys, [{ role: 'user', text: 'Coach me on this move.' }]);
      sub.aiText = reply;
      window.App.saveAnalysisCache();
      if (st.ply === ply) { window.App.setBubble(reply); speak(reply); }
    } catch (err) {
      if (st.ply === ply) window.App.setBubble(`${sub.text} (${err.message})`);
    } finally {
      $('bot-avatar').classList.remove('thinking');
    }
  }

  window.App.onPlyChange = function () {
    clearTimeout(debounceTimer);
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    $('bot-avatar').classList.remove('speaking', 'thinking');
    const sub = st.subtitles[st.ply];
    if (!sub) { setMood('idle'); return; }
    setMood(sub.cls);
    window.App.setBubble(sub.aiText || sub.text);
    if (sub.aiText) { if (autoOn) speak(sub.aiText); }
    else if (autoOn && localStorage.getItem('shess_api_key')) {
      const targetPly = st.ply;
      debounceTimer = setTimeout(() => { if (st.ply === targetPly) explainPly(targetPly, false); }, 380);
    }
  };

  function renderMemory() {
    const mem = window.App.Memory.load();
    const box = $('memory-panel');
    if (!mem.gameIds.length) { box.innerHTML = '<div class="mem-card">No games remembered yet. Load and Analyze a game first.</div>'; return; }
    const habits = window.App.Memory.topEntries(mem.habits, 5);
    const pieces = window.App.Memory.topEntries(mem.pieces, 4);
    box.innerHTML = `
      <div class="mem-card"><strong>Games Reviewed: ${mem.gameIds.length}</strong><div style="color:#94a3b8;font-size:12px;margin-top:4px;">Opening: ${mem.phases.opening} • Mid: ${mem.phases.middlegame} • End: ${mem.phases.endgame} mistakes</div></div>
      <div class="mem-card"><strong>Frequent Repeated Mistakes</strong>${habits.length ? habits.map(([k, v]) => `<div class="mem-row"><span>${k}</span><b>${v}x</b></div>`).join('') : '<div class="mem-row">No major blunders logged yet!</div>'}</div>
      <div class="mem-card"><strong>Most Blundered Pieces</strong>${pieces.map(([k, v]) => `<div class="mem-row"><span>${k}</span><b>${v}x</b></div>`).join('')}</div>
      <div class="row"><button id="btn-audit-habits" class="btn ai-btn full">Coach Me on My Habits</button><button id="btn-reset-mem" class="btn">Reset</button></div>
      <div class="mem-card"><strong>Recent Reviewed Games</strong>${mem.games.slice(0, 8).map((g) => `<div class="mem-row"><span>vs ${g.vs} (${g.result})</span><span>${g.blunders}?? ${g.mistakes}?</span></div>`).join('')}</div>`;
    $('btn-reset-mem').onclick = () => { if (confirm('Clear all game memory?')) { window.App.Memory.clear(); renderMemory(); } };
    $('btn-audit-habits').onclick = () => { setDrawerTab('general'); sendGeneral('Review my chess memory profile and tell me my top 2 repeated mistakes and how to fix them.'); };
  }

  function renderChat() {
    const box = $('coach-messages'); box.innerHTML = '';
    if (!generalLog.length) { box.innerHTML = '<div class="msg assistant">Shess Bot ready. Ask anything—or tap "Coach Me on My Habits" in Memory.</div>'; return; }
    generalLog.forEach((m) => {
      const div = document.createElement('div'); div.className = 'msg ' + m.role; div.textContent = m.text;
      if (m.role === 'assistant') div.onclick = () => speak(m.text);
      box.appendChild(div);
    });
    box.scrollTop = box.scrollHeight;
  }

  async function sendGeneral(text) {
    window.App.unlockVoice();
    generalLog.push({ role: 'user', text }, { role: 'assistant', text: 'Thinking...' });
    renderChat();
    try {
      const reply = await callLLM(`You are Shess, a concise chess coach.\n${window.App.Memory.getPromptProfile()}`, generalLog.slice(0, -1).slice(-8));
      generalLog[generalLog.length - 1].text = reply;
      localStorage.setItem('shess_gen_log', JSON.stringify(generalLog.slice(-30)));
      renderChat(); speak(reply);
    } catch (err) { generalLog[generalLog.length - 1].text = 'Error: ' + err.message; renderChat(); }
  }

  function setDrawerTab(t) {
    drawerTab = t;
    $('tab-memory').classList.toggle('active', t === 'memory');
    $('tab-general').classList.toggle('active', t === 'general');
    $('memory-panel').classList.toggle('hidden', t !== 'memory');
    $('chat-area').classList.toggle('hidden', t !== 'general');
    if (t === 'memory') renderMemory(); else renderChat();
  }

  $('btn-auto').onclick = () => { autoOn = !autoOn; localStorage.setItem('shess_auto', autoOn ? 'on' : 'off'); $('btn-auto').classList.toggle('on', autoOn); };
  $('btn-explain-now').onclick = () => { window.App.unlockVoice(); explainPly(st.ply, true); };
  $('btn-speak-now').onclick = $('bot-avatar').onclick = () => { window.App.unlockVoice(); speak($('subtitle-text').textContent); };
  $('btn-coach').onclick = () => { populateVoices(); $('coach-drawer').classList.remove('hidden'); if (!localStorage.getItem('shess_api_key')) $('coach-settings').classList.remove('hidden'); setDrawerTab(drawerTab); };
  $('btn-close-coach').onclick = () => $('coach-drawer').classList.add('hidden');
  $('tab-memory').onclick = () => setDrawerTab('memory');
  $('tab-general').onclick = () => setDrawerTab('general');
  $('btn-settings').onclick = () => { populateVoices(); $('coach-settings').classList.toggle('hidden'); };
  $('btn-voice').onclick = () => { voiceOn = !voiceOn; localStorage.setItem('shess_voice', voiceOn ? 'on' : 'off'); $('btn-voice').textContent = voiceOn ? 'Voice: ON' : 'Voice: OFF'; if (!voiceOn && 'speechSynthesis' in window) window.speechSynthesis.cancel(); };
  if ($('voice-select')) $('voice-select').onchange = () => localStorage.setItem('shess_voice_uri', $('voice-select').value);
  if ($('voice-style')) $('voice-style').onchange = () => localStorage.setItem('shess_voice_style', $('voice-style').value);
  if ($('btn-test-voice')) $('btn-test-voice').onclick = () => { localStorage.setItem('shess_voice_uri', $('voice-select').value); localStorage.setItem('shess_voice_style', $('voice-style').value); speak('Checkmate! Shess Bot is ready to roast your blunders.', true); };
  $('btn-save-key').onclick = () => { localStorage.setItem('shess_provider', $('ai-provider').value); localStorage.setItem('shess_api_key', $('ai-key').value.trim()); if ($('voice-select')) localStorage.setItem('shess_voice_uri', $('voice-select').value); if ($('voice-style')) localStorage.setItem('shess_voice_style', $('voice-style').value); $('coach-settings').classList.add('hidden'); };
  $('btn-clear-chat').onclick = () => { generalLog = []; localStorage.removeItem('shess_gen_log'); renderChat(); };
  $('btn-send-coach').onclick = () => { const t = $('coach-input').value.trim(); if (t) { $('coach-input').value = ''; sendGeneral(t); } };
  $('coach-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btn-send-coach').click(); });
})();
