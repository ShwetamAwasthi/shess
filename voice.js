(function () {
  const $ = (id) => document.getElementById(id);
  const TTS_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-lite-tts:generateContent';
  const SILENT_WAV = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
  const PIECE_WORDS = { K: 'King', Q: 'Queen', R: 'Rook', B: 'Bishop', N: 'Knight' };

  const PERSONAS = {
    desi: 'You are Shess, a witty Indian chess coach speaking ONLY in casual Hinglish (Hindi written in English letters mixed with everyday English). Keep chess move notation exact (e.g. Nf6, c5, O-O).',
    standard: 'You are Shess, a sharp, friendly chess coach speaking beside the board.',
    brutal: 'You are Shess, a brutally honest, no-nonsense chess coach. Zero sugarcoating while staying strictly accurate to the engine.',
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
  let unlocked = false, reqId = 0, guard = null, ttsCooldownUntil = 0;
  let cachedVoices = [];

  function refreshVoices() {
    if ('speechSynthesis' in window) {
      cachedVoices = window.speechSynthesis.getVoices() || [];
    }
  }
  refreshVoices();
  if ('speechSynthesis' in window && window.speechSynthesis.onvoiceschanged !== undefined) {
    window.speechSynthesis.onvoiceschanged = refreshVoices;
  }

  function getPersona() {
    return localStorage.getItem('shess_persona_v2') || 'desi';
  }

  function getVoiceId() {
    return localStorage.getItem('shess_voice_v2') || 'device';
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
      if ('speechSynthesis' in window) {
        try {
          refreshVoices();
          const u = new SpeechSynthesisUtterance('');
          u.volume = 0;
          window.speechSynthesis.speak(u);
        } catch {}
      }
    }
  }

  function stop() {
    reqId++;
    player.pause();
    player.currentTime = 0;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    $('bot-avatar')?.classList.remove('thinking');
    setSpeaking(false);
  }

  function humanizeChess(text) {
    return String(text || '')
      .replace(/[*#`_$]/g, '')
      .replace(/\bO-O-O\b/g, 'castles queenside')
      .replace(/\bO-O\b/g, 'castles kingside')
      .replace(/\+M(\d+)/g, 'mate in $1')
      .replace(/-M(\d+)/g, 'opponent mate in $1')
      .replace(/\b([KQRBN])([a-h]?[1-8]?)(x?)([a-h][1-8])(=([QRBN]))?([+#]?)\b/g, (_, pc, dis, cap, sq, _p, promo, chk) => {
        const parts = [PIECE_WORDS[pc]];
        if (dis) parts.push(dis);
        if (cap) parts.push('takes');
        parts.push(sq);
        if (promo) parts.push('promotes to ' + PIECE_WORDS[promo]);
        if (chk === '+') parts.push('check');
        if (chk === '#') parts.push('checkmate');
        return parts.join(' ');
      })
      .replace(/\b([a-h])x([a-h][1-8])(=([QRBN]))?([+#]?)\b/g, (_, f, sq, _p, promo, chk) => {
        let out = `${f} takes ${sq}`;
        if (promo) out += ' promotes to ' + PIECE_WORDS[promo];
        if (chk === '+') out += ' check';
        if (chk === '#') out += ' checkmate';
        return out;
      })
      .replace(/\.\.\./g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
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
      const voices = cachedVoices.length ? cachedVoices : (window.speechSynthesis.getVoices() || []);
      const u = new SpeechSynthesisUtterance(clean);
      const want = persona === 'desi' ? /en[-_]IN/i : /^en[-_]US/i;
      const chosen = voices.find((v) => want.test(v.lang) && v.localService)
        || voices.find((v) => want.test(v.lang))
        || voices.find((v) => /^en/i.test(v.lang));
      if (chosen) u.voice = chosen;
      u.lang = persona === 'desi' ? 'en-IN' : 'en-US';
      u.rate = persona === 'hype' ? 1.08 : 1.0;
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
    if (res.status === 429) {
      ttsCooldownUntil = Date.now() + 180000;
      throw new Error('Rate limit reached');
    }
    if (res.status === 503 && attempt < 1) {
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

  async function runAiSpeak(clean, myReq, isTest, voiceId, persona, key) {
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
    } catch {
      $('bot-avatar')?.classList.remove('thinking');
      if (myReq !== reqId) return;
      speakDevice(clean, persona);
    }
  }

  function speak(text, force, isTest) {
    const voiceOn = localStorage.getItem('shess_voice') !== 'off';
    if ((!voiceOn && !force) || !text) return;
    const clean = humanizeChess(text);
    if (!clean) return;

    stop();
    const myReq = ++reqId;
    const voiceId = getVoiceId();
    const persona = getPersona();
    const provider = localStorage.getItem('shess_provider_v2') || 'local';
    const key = (localStorage.getItem('shess_api_key') || '').trim();

    if (voiceId.startsWith('ai:') && provider === 'gemini' && key && (isTest || Date.now() >= ttsCooldownUntil)) {
      runAiSpeak(clean, myReq, isTest, voiceId, persona, key);
    } else {
      speakDevice(clean, persona);
    }
  }

  window.App = window.App || {};
  window.App.unlockVoice = unlock;
  window.App.Voice = { speak, stop, unlock, getPersona, getVoiceId, PERSONAS, TESTS };
})();
