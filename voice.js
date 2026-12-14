(function () {
  const $ = (id) => document.getElementById(id);
  const TTS_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-lite-tts:generateContent';
  const SILENT_WAV = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

  const PERSONAS = {
    desi: 'You are Shess, a witty Indian chess coach speaking ONLY in casual Hinglish (Hindi written in English letters mixed with everyday English, like "Bhai ye kya khel diya, seedha piece free mein de diya!"). Every single sentence MUST be in natural Hinglish—never write pure formal English. Keep chess move notation exact (e.g. Nf6, c5, O-O).',
    standard: 'You are Shess, a sharp, friendly chess coach speaking beside the board.',
    brutal: 'You are Shess, a brutally honest, no-nonsense chess coach. Zero sugarcoating: call out bad moves bluntly while staying strictly accurate to the engine.',
    hype: 'You are Shess, an electric chess tournament commentator calling every move with dramatic live-broadcast energy.'
  };
  const TESTS = {
    desi: 'Bhai ready ho? Aaj tere saare blunders ka poora hisaab hoga!',
    standard: 'Checkmate! Shess Bot is locked in and ready to review your games.',
    brutal: 'Stop hanging pieces for free and let us actually fix your chess.',
    hype: 'WHAT A BRILLIANT SACRIFICE! Shess Bot is live on the board!'
  };

  const player = new Audio();
  const cache = new Map();
  let unlocked = false, reqId = 0, guard = null, speakTimer = null;

  function getPersona() {
    return localStorage.getItem('shess_persona_v2') || 'desi';
  }

  function setSpeaking(on) {
    clearTimeout(guard);
    const av = $('bot-avatar');
    if (av) av.classList.toggle('speaking', !!on);
  }

  function unlock() {
    if (!unlocked) {
      unlocked = true;
      player.src = SILENT_WAV;
      player.play().catch(() => { unlocked = false; });
    }
  }

  function stop() {
    reqId++;
    clearTimeout(speakTimer);
    player.pause();
    player.currentTime = 0;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    $('bot-avatar')?.classList.remove('thinking');
    setSpeaking(false);
  }

  function pcmToWavUrl(b64, rate) {
    const bin = atob(b64), len = bin.length;
    const buf = new ArrayBuffer(44 + len), v = new DataView(buf), u = new Uint8Array(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + len, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate || 24000, true); v.setUint32(28, (rate || 24000) * 2, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, len, true);
    for (let i = 0; i < len; i++) u[44 + i] = bin.charCodeAt(i);
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  }

  function speakDevice(clean, persona) {
    if (!('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      window.speechSynthesis.resume();
      const u = new SpeechSynthesisUtterance(clean);
      const voices = window.speechSynthesis.getVoices();
      const want = persona === 'desi' ? /en[-_]IN/i : /^en[-_]US/i;
      const chosen = voices.find((v) => want.test(v.lang)) || voices.find((v) => /^en/i.test(v.lang));
      if (chosen) { u.voice = chosen; u.lang = chosen.lang; }
      else u.lang = persona === 'desi' ? 'en-IN' : 'en-US';
      u.onstart = () => setSpeaking(true);
      u.onend = u.onerror = () => setSpeaking(false);
      guard = setTimeout(() => setSpeaking(false), Math.max(4000, clean.length * 110));
      window.speechSynthesis.speak(u);
    } catch {}
  }

  async function fetchGeminiAudio(clean, voiceName, key, attempt) {
    const res = await fetch(`${TTS_URL}?key=${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: clean }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } }
        }
      })
    });
    if ((res.status === 429 || res.status === 503) && attempt < 1) {
      await new Promise((r) => setTimeout(r, 900));
      return fetchGeminiAudio(clean, voiceName, key, attempt + 1);
    }
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || `TTS error ${res.status}`);
    const inline = (data.candidates?.[0]?.content?.parts || []).find((p) => p.inlineData)?.inlineData;
    if (!inline || !inline.data) throw new Error('Empty audio response');
    const mime = inline.mimeType || 'audio/wav';
    return /wav|mp3|mpeg|ogg/i.test(mime) ? `data:${mime};base64,${inline.data}` : pcmToWavUrl(inline.data, 24000);
  }

  async function runSpeak(clean, myReq, isTest) {
    const voiceId = localStorage.getItem('shess_voice_id') || 'ai:Fenrir';
    const persona = getPersona();
    const provider = localStorage.getItem('shess_provider') || 'gemini';
    const key = (localStorage.getItem('shess_api_key') || '').trim();

    if (voiceId.startsWith('ai:')) {
      if (provider !== 'gemini' || !key) {
        const msg = !key ? 'Voice skipped: No API key saved (Menu -> Key).' : 'Voice skipped: AI voice requires Gemini provider.';
        if (window.App.setBubble) window.App.setBubble(msg);
        if (isTest) alert(msg);
        return;
      }
      const voiceName = voiceId.slice(3);
      const cacheKey = `${voiceName}|${clean}`;
      try {
        let url = cache.get(cacheKey);
        if (!url) {
          $('bot-avatar')?.classList.add('thinking');
          url = await fetchGeminiAudio(clean, voiceName, key, 0);
          cache.set(cacheKey, url);
        }
        $('bot-avatar')?.classList.remove('thinking');
        if (myReq !== reqId) return;
        player.onplay = () => setSpeaking(true);
        player.onended = player.onerror = () => setSpeaking(false);
        player.src = url;
        await player.play();
        return;
      } catch (err) {
        $('bot-avatar')?.classList.remove('thinking');
        if (myReq !== reqId) return;
        const msg = 'Voice error: ' + err.message;
        if (window.App.setBubble) window.App.setBubble(msg);
        if (isTest) alert(msg);
        return;
      }
    }
    speakDevice(clean, persona);
  }

  function speak(text, force, isTest) {
    const voiceOn = localStorage.getItem('shess_voice') !== 'off';
    if ((!voiceOn && !force) || !text) return;
    const clean = String(text).replace(/[*#`_$]/g, '').replace(/\.\.\./g, ' ').trim();
    if (!clean) return;

    stop();
    const myReq = ++reqId;
    const voiceId = localStorage.getItem('shess_voice_id') || 'ai:Fenrir';
    const isCached = voiceId.startsWith('ai:') && cache.has(`${voiceId.slice(3)}|${clean}`);
    if (isTest || isCached) {
      runSpeak(clean, myReq, isTest);
    } else {
      speakTimer = setTimeout(() => {
        if (myReq === reqId) runSpeak(clean, myReq, false);
      }, 250);
    }
  }

  window.App = window.App || {};
  window.App.unlockVoice = unlock;
  window.App.Voice = { speak, stop, unlock, getPersona, PERSONAS, TESTS };
})();
