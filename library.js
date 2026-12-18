window.App = window.App || {};

window.App.Library = (function () {
  const KEY = 'shess_library_v1';
  const TAGS = ['All', 'Endgame', 'Tactics', 'Opening', 'Lesson', 'Position'];
  let activeTag = 'All';

  const $ = (id) => document.getElementById(id);

  function esc(s) {
    return String(s || '').replace(/[&<>"]/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]
    ));
  }

  function load() {
    try {
      const arr = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function save(items) {
    localStorage.setItem(KEY, JSON.stringify(items.slice(0, 120)));
  }

  function fenKey(fen) {
    return String(fen || '').split(' ').slice(0, 4).join(' ');
  }

  function inferTag(habit, sub) {
    const h = String(habit || '').toLowerCase();
    if (h.includes('endgame')) return 'Endgame';
    if (h.includes('opening')) return 'Opening';
    if (h.includes('mate') || h.includes('blunder') || h.includes('capture') || h.includes('hung')) return 'Tactics';
    if (sub && sub.moveNum <= 10) return 'Opening';
    if (sub && sub.moveNum >= 26) return 'Endgame';
    return 'Position';
  }

  function currentPosId() {
    const st = window.App.state;
    const fen = st.fens && st.fens[st.ply];
    return fen ? 'pos:' + fenKey(fen) : '';
  }

  function isSaved(id) {
    return !!id && load().some((x) => x.id === id);
  }

  function syncBookmarkBtn() {
    const btn = $('btn-bookmark');
    if (!btn) return;
    const saved = isSaved(currentPosId());
    btn.textContent = saved ? '★' : '☆';
    btn.classList.toggle('saved', saved);
    btn.title = saved ? 'Remove bookmark' : 'Bookmark this position';
  }

  function toggleCurrentPosition() {
    const st = window.App.state;
    const fen = st.fens && st.fens[st.ply];
    if (!fen) return;
    const id = 'pos:' + fenKey(fen);
    const items = load();
    const idx = items.findIndex((x) => x.id === id);

    if (idx >= 0) {
      items.splice(idx, 1);
      save(items);
      syncBookmarkBtn();
      refreshIfOpen();
      return false;
    }

    const sub = st.subtitles && st.subtitles[st.ply];
    const mv = st.ply > 0 ? st.moves[st.ply - 1] : null;
    const habit = sub && window.App.Memory ? window.App.Memory.classifyHabit(sub) : '';
    const vs = st.orientation === 'black' ? st.headers.White : st.headers.Black;
    const moveLabel = sub ? `Move ${sub.moveNum} (${sub.playedSan})` : (mv ? `Move ${Math.ceil(st.ply / 2)} (${mv.san})` : 'Position');
    const title = vs && vs !== 'White' && vs !== 'Black' ? `${moveLabel} • vs ${vs}` : moveLabel;
    const text = (sub && (sub.aiText || sub.text)) || $('subtitle-text')?.textContent || 'Saved position.';

    items.unshift({
      id,
      type: 'position',
      tag: inferTag(habit, sub),
      title,
      fen,
      orientation: st.orientation || 'white',
      arrows: sub ? (sub.arrows || []) : [],
      cls: sub ? sub.cls : 'idle',
      label: sub ? sub.label : 'Saved',
      evalAfter: sub ? sub.evalAfter : '',
      winWhite: sub ? sub.winWhite : 50,
      habit,
      text: String(text).trim(),
      note: '',
      done: false,
      date: new Date().toLocaleDateString()
    });
    save(items);
    syncBookmarkBtn();
    refreshIfOpen();
    return true;
  }

  function toggleLesson(id, title, text, tag) {
    const items = load();
    const idx = items.findIndex((x) => x.id === id);
    if (idx >= 0) {
      items.splice(idx, 1);
      save(items);
      refreshIfOpen();
      return false;
    }
    items.unshift({
      id,
      type: 'lesson',
      tag: tag || 'Lesson',
      title: String(title || 'Coach Lesson').slice(0, 64),
      text: String(text || '').trim(),
      note: '',
      done: false,
      date: new Date().toLocaleDateString()
    });
    save(items);
    refreshIfOpen();
    return true;
  }

  function addCustomNote() {
    const title = prompt('Lesson / Note title (e.g. "Rook behind passed pawn"):');
    if (!title || !title.trim()) return;
    const text = prompt('Write your key takeaway or rule:');
    if (!text || !text.trim()) return;
    const tagRaw = prompt('Category: Endgame, Tactics, Opening, or Lesson?', 'Lesson') || 'Lesson';
    const tag = TAGS.find((t) => t.toLowerCase() === tagRaw.trim().toLowerCase() && t !== 'All') || 'Lesson';
    toggleLesson('note:' + Date.now(), title.trim(), text.trim(), tag);
  }

  function loadOnBoard(item) {
    if (!item || !item.fen) return;
    const tabA = $('tab-mode-analysis');
    if (tabA && !tabA.classList.contains('active')) tabA.click();
    if (window.App.exitPlayMode) window.App.exitPlayMode(true);

    const st = window.App.state;
    st.fens = [item.fen];
    st.moves = [];
    st.ply = 0;
    st.orientation = item.orientation || (item.fen.split(' ')[1] === 'b' ? 'black' : 'white');
    st.headers = { White: 'Saved Position', Black: item.tag || 'Bookmark', Result: '*' };
    st.accuracy = null;
    st.subtitles = [{
      isBookmark: true,
      cls: item.cls || 'good',
      label: item.label || 'Saved',
      evalAfter: item.evalAfter || '',
      winWhite: typeof item.winWhite === 'number' ? item.winWhite : 50,
      arrows: item.arrows || [],
      text: item.note ? `${item.text} | Note: ${item.note}` : item.text
    }];

    $('btn-analyze').disabled = true;
    $('btn-analyze').textContent = 'Saved ★';
    if (window.App.buildMoveStrip) window.App.buildMoveStrip();
    if (window.App.renderPosition) window.App.renderPosition();
    $('coach-drawer')?.classList.add('hidden');
  }

  function refreshIfOpen() {
    const box = $('saved-panel');
    if (box && !box.classList.contains('hidden')) render(box);
  }

  function render(box) {
    if (!box) return;
    const all = load();
    const filtered = activeTag === 'All' ? all : all.filter((x) => x.tag === activeTag);
    const learnedCount = all.filter((x) => x.done).length;

    const chips = TAGS.map((t) => {
      const cnt = t === 'All' ? all.length : all.filter((x) => x.tag === t).length;
      if (t !== 'All' && cnt === 0 && activeTag !== t) return '';
      return `<button class="pz-chip ${activeTag === t ? 'on' : ''}" data-tag="${t}">${t} (${cnt})</button>`;
    }).join('');

    box.innerHTML = `
      <div class="lib-top">
        <div class="pz-sub"><b>${all.length}</b> saved • <b>${learnedCount}</b> learned</div>
        <button id="btn-new-note" class="btn ai-btn">+ Add Note</button>
      </div>
      <div class="pz-chips">${chips}</div>
      ${filtered.length ? filtered.map((item) => `
        <div class="lib-card ${item.done ? 'done' : ''}" data-id="${esc(item.id)}">
          <div class="lib-head">
            <span class="lib-tag">${esc(item.tag)}</span>
            <span class="lib-date">${esc(item.date || '')}</span>
          </div>
          <div class="lib-title">${esc(item.title)}</div>
          <div class="lib-text">${esc(item.text)}</div>${item.note ? `<div class="lib-note">📝 ${esc(item.note)}</div>` : ''}
          <div class="lib-actions">
            ${item.fen ? '<button class="mini-btn act-board">♟ Board</button>' : '<button class="mini-btn act-speak">🔊 Listen</button>'}
            <button class="mini-btn act-note">📝 Note</button>
            <button class="mini-btn act-done">${item.done ? '✓ Learned' : '○ Learn'}</button>
            <button class="mini-btn act-del">🗑</button>
          </div>
        </div>
      `).join('') : `
        <div class="mem-card">
          <strong>Nothing saved here yet</strong>
          <div class="pz-sub" style="margin-top:4px;">Tap <b>☆</b> on any move in Analysis, save a reply in <b>Bot Chat</b>, or tap <b>+ Add Note</b> above.</div>
        </div>
      `}
    `;

    $('btn-new-note').onclick = addCustomNote;
    box.querySelectorAll('.pz-chip').forEach((btn) => {
      btn.onclick = () => { activeTag = btn.dataset.tag || 'All'; render(box); };
    });

    box.querySelectorAll('.lib-card').forEach((card) => {
      const id = card.dataset.id;
      const item = all.find((x) => x.id === id);
      if (!item) return;

      const bBoard = card.querySelector('.act-board');
      if (bBoard) bBoard.onclick = () => loadOnBoard(item);

      const bSpeak = card.querySelector('.act-speak');
      if (bSpeak) bSpeak.onclick = () => {
        if (window.App.Voice) { window.App.Voice.unlock(); window.App.Voice.speak(item.text, true); }
      };

      card.querySelector('.act-note').onclick = () => {
        const next = prompt('Personal study note:', item.note || '');
        if (next === null) return;
        const list = load();
        const t = list.find((x) => x.id === id);
        if (t) { t.note = next.trim(); save(list); render(box); }
      };

      card.querySelector('.act-done').onclick = () => {
        const list = load();
        const t = list.find((x) => x.id === id);
        if (t) { t.done = !t.done; save(list); render(box); }
      };

      card.querySelector('.act-del').onclick = () => {
        save(load().filter((x) => x.id !== id));
        syncBookmarkBtn();
        render(box);
      };
    });
  }

  const bmBtn = $('btn-bookmark');
  if (bmBtn) {
    bmBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      toggleCurrentPosition();
    });
  }
  syncBookmarkBtn();

  return { load, isSaved, syncBookmarkBtn, toggleCurrentPosition, toggleLesson, render };
})();
