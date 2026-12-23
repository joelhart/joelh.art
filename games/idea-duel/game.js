(function () {
  'use strict';

  const STORAGE_KEY = 'joelh_idea_duel_save_v1';
  const DEFAULT_DURATION_MINUTES = 5;
  const MIN_DURATION_MINUTES = 1;
  const MAX_DURATION_MINUTES = 30;
  const TIME_PRESETS = [1, 2, 3, 5, 10];
  const MAX_IDEA_LENGTH = 120;

  const CATEGORIES = [
    { key: 'originality', label: 'Originality', short: 'Orig', color: 'bg-amber-500', text: 'text-amber-400', max: 25 },
    { key: 'fun', label: 'Fun', short: 'Fun', color: 'bg-sky-400', text: 'text-sky-400', max: 25 },
    { key: 'boldness', label: 'Boldness', short: 'Bold', color: 'bg-fuchsia-400', text: 'text-fuchsia-400', max: 25 },
    { key: 'wouldDo', label: 'Would Do It', short: 'Do It', color: 'bg-emerald-400', text: 'text-emerald-400', max: 25 },
  ];

  const KB_ALPHA_ROWS = [
    ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
    ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
    ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
  ];

  const KB_SYM_ROWS = [
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
    ['-', '/', ':', ';', '(', ')', '$', '&', '+'],
    ['.', ',', '?', '!', "'", '"', '#'],
  ];

  const ICONS = {
    back: '<svg width="16" height="16" class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18"/></svg>',
    bulb: '<svg width="32" height="32" class="w-8 h-8 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M12 18v-5.25m0 0a6.01 6.01 0 001.5-.189m-1.5.189a6.01 6.01 0 01-1.5-.189m3.75 7.478a12.06 12.06 0 01-4.5 0m3.75 2.383a14.406 14.406 0 01-3 0M14.25 18v-.192c0-.983.658-1.823 1.508-2.316a7.5 7.5 0 10-7.517 0c.85.493 1.509 1.333 1.509 2.316V18"/></svg>',
    trophy: '<svg width="36" height="36" class="w-9 h-9 shrink-0" fill="currentColor" viewBox="0 0 576 512" aria-hidden="true"><path d="M400 0H176c-26.5 0-48.1 21.8-47.1 48.2c.2 5.3 .4 10.6 .7 15.8H24C10.7 64 0 74.7 0 88c0 92.6 33.5 157 78.5 200.7c44.3 43.1 98.3 64.8 138.1 75.8c23.4 6.5 39.4 26 39.4 45.6c0 20.9-17 37.9-37.9 37.9H192c-17.7 0-32 14.3-32 32s14.3 32 32 32H384c17.7 0 32-14.3 32-32s-14.3-32-32-32H357.9C337 448 320 431 320 410.1c0-19.6 15.9-39.2 39.4-45.6c39.9-11 93.9-32.7 138.2-75.8C542.5 245 576 180.6 576 88c0-13.3-10.7-24-24-24H446.4c.3-5.2 .5-10.4 .7-15.8C448.1 21.8 426.5 0 400 0zM48.9 112h84.4c9.1 90.1 29.2 150.3 51.9 190.6c-24.9-11-50.8-26.5-73.2-48.3c-32-31.1-58-76-63-142.3zM464.1 254.3c-22.4 21.8-48.3 37.3-73.2 48.3c22.7-40.3 42.8-100.5 51.9-190.6h84.4c-5.1 66.3-31.1 111.2-63 142.3z"/></svg>',
    backspace: '<svg width="16" height="16" class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9.75L14.25 12m0 0l2.25 2.25M14.25 12l2.25-2.25M14.25 12L12 14.25m-2.58 4.92l-6.375-6.375a1.125 1.125 0 010-1.59L9.42 4.83c.211-.211.498-.33.796-.33H19.5a2.25 2.25 0 012.25 2.25v10.5a2.25 2.25 0 01-2.25 2.25h-9.284c-.298 0-.585-.119-.796-.33z"/></svg>',
    check: '<svg width="14" height="14" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="3" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5"/></svg>',
    close: '<svg width="14" height="14" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>',
  };

  function defaultRatings() {
    return { originality: 13, fun: 13, boldness: 12, wouldDo: 12 };
  }

  function sumRatings(r) {
    if (!r) return 0;
    return (r.originality || 0) + (r.fun || 0) + (r.boldness || 0) + (r.wouldDo || 0);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function createEmptyPlayer(name) {
    return {
      name,
      ideas: [],       // Array<{ id: string, text: string, ratings: null | { originality, fun, boldness, wouldDo } }>
      draft: '',
      kbLayer: 'alpha', // 'alpha' | 'sym'
      donePhase1: false,
      showOwnIdeas: false,
      rankIndex: 0,
      donePhase2: false,
      workingRatings: defaultRatings(),
    };
  }

  let state = {
    phase: 'LOBBY', // LOBBY | COUNTDOWN | PHASE1 | NO_IDEAS | PHASE2 | RESULTS
    durationMinutes: DEFAULT_DURATION_MINUTES,
    durationMs: DEFAULT_DURATION_MINUTES * 60 * 1000,
    endTime: null,
    remainingMs: DEFAULT_DURATION_MINUTES * 60 * 1000,
    countdownNum: 3,
    nextId: 1,
    p1: createEmptyPlayer('Player 1'),
    p2: createEmptyPlayer('Player 2'),
  };

  let savedSession = null;
  let timerInterval = null;
  let countdownInterval = null;
  let confirmCallback = null;
  let confirmAltCallback = null;
  let activeDragPointers = new Map(); // pointerId -> { raterKey, catKey, trackEl }
  let activeKeyPointers = new Map(); // pointerId -> kbBtn

  function loadSavedSession() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.phase || parsed.phase === 'LOBBY' || parsed.phase === 'RESULTS') {
        return null;
      }
      if (!parsed.p1 || !parsed.p2 || !Array.isArray(parsed.p1.ideas) || !Array.isArray(parsed.p2.ideas)) {
        return null;
      }
      return parsed;
    } catch (_err) {
      return null;
    }
  }

  function saveState() {
    try {
      if (state.phase === 'LOBBY' || state.phase === 'COUNTDOWN') {
        return;
      }
      const snapshot = Object.assign({}, state);
      if (state.phase === 'PHASE1' && state.endTime) {
        snapshot.remainingMs = Math.max(0, state.endTime - Date.now());
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch (_err) {
      // Ignore storage quota errors
    }
  }

  function clearSavedState() {
    savedSession = null;
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (_err) {
      // Ignore
    }
  }

  function stopTimers() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    if (countdownInterval) {
      clearInterval(countdownInterval);
      countdownInterval = null;
    }
  }

  // Modal helpers
  function openConfirm(title, message, okLabel, onConfirm, options) {
    const opts = options || {};
    const modal = document.getElementById('confirm-modal');
    const okBtn = document.getElementById('confirm-ok');
    const altBtn = document.getElementById('confirm-alt');

    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-message').textContent = message;
    okBtn.textContent = okLabel || 'Confirm';
    okBtn.className = opts.okClass || 'flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs cursor-pointer transition-colors';

    if (opts.altLabel && typeof opts.onAlt === 'function') {
      altBtn.textContent = opts.altLabel;
      altBtn.classList.remove('hidden');
      confirmAltCallback = opts.onAlt;
    } else {
      altBtn.classList.add('hidden');
      confirmAltCallback = null;
    }

    confirmCallback = onConfirm;
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }

  function closeConfirm() {
    const modal = document.getElementById('confirm-modal');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    confirmCallback = null;
    confirmAltCallback = null;
  }

  function formatTime(ms) {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return min + ':' + String(sec).padStart(2, '0');
  }

  function opponentKey(pKey) {
    return pKey === 'p1' ? 'p2' : 'p1';
  }

  function clampDurationMinutes(min) {
    const num = Math.round(Number(min));
    if (!Number.isFinite(num)) return DEFAULT_DURATION_MINUTES;
    return Math.max(MIN_DURATION_MINUTES, Math.min(MAX_DURATION_MINUTES, num));
  }

  function startNewGame() {
    stopTimers();
    clearSavedState();

    const p1Input = document.getElementById('lobby-p1-name');
    const p2Input = document.getElementById('lobby-p2-name');
    const p1Name = (p1Input && p1Input.value.trim()) || state.p1.name || 'Player 1';
    const p2Name = (p2Input && p2Input.value.trim()) || state.p2.name || 'Player 2';
    const durationMinutes = clampDurationMinutes(state.durationMinutes);
    const durationMs = durationMinutes * 60 * 1000;

    state = {
      phase: 'COUNTDOWN',
      durationMinutes,
      durationMs,
      endTime: null,
      remainingMs: durationMs,
      countdownNum: 3,
      nextId: 1,
      p1: createEmptyPlayer(p1Name),
      p2: createEmptyPlayer(p2Name),
    };

    render();

    countdownInterval = setInterval(() => {
      state.countdownNum--;
      if (state.countdownNum <= 0) {
        clearInterval(countdownInterval);
        countdownInterval = null;
        beginPhase1(durationMs, durationMs);
      } else {
        render();
      }
    }, 850);
  }

  function resumeSavedGame() {
    if (!savedSession) return;
    stopTimers();
    state = savedSession;
    savedSession = null;
    const fallbackMs = clampDurationMinutes(state.durationMinutes) * 60 * 1000;
    if (!state.durationMinutes) state.durationMinutes = DEFAULT_DURATION_MINUTES;
    if (!state.durationMs) state.durationMs = fallbackMs;
    if (state.phase === 'PHASE1') {
      const rem = Math.max(1000, state.remainingMs || state.durationMs);
      beginPhase1(rem, state.durationMs);
    } else {
      render();
    }
  }

  function beginPhase1(remainingMs, totalDurationMs) {
    state.phase = 'PHASE1';
    state.durationMs = totalDurationMs || remainingMs;
    state.remainingMs = remainingMs;
    state.endTime = Date.now() + remainingMs;
    saveState();
    render();
    startPhase1Timer();
  }

  function startPhase1Timer() {
    if (timerInterval) clearInterval(timerInterval);
    timerInterval = setInterval(() => {
      const rem = Math.max(0, state.endTime - Date.now());
      state.remainingMs = rem;
      updateTimerDOM(rem);
      if (rem <= 0) {
        clearInterval(timerInterval);
        timerInterval = null;
        finishPhase1();
      }
    }, 200);
  }

  function updateTimerDOM(rem) {
    const label = formatTime(rem);
    const total = state.durationMs || DEFAULT_DURATION_MINUTES * 60 * 1000;
    const pct = Math.max(0, Math.min(100, (rem / total) * 100));
    const urgent = rem <= 15000;
    const warn = rem <= 60000 && !urgent;

    document.querySelectorAll('[data-timer-text]').forEach((el) => {
      el.textContent = label;
      el.classList.toggle('text-red-400', urgent);
      el.classList.toggle('animate-pulse', urgent);
      el.classList.toggle('text-amber-300', warn);
      el.classList.toggle('text-white', !urgent && !warn);
    });

    const bar = document.getElementById('phase1-progress-bar');
    if (bar) {
      bar.style.width = pct + '%';
      bar.classList.toggle('bg-red-500', urgent);
      bar.classList.toggle('bg-amber-400', !urgent);
    }
  }

  function submitDraft(pKey, fromTimerEnd) {
    const player = state[pKey];
    const text = player.draft.trim();
    if (!text) return false;

    player.ideas.push({
      id: 'i' + state.nextId++,
      text: text.slice(0, MAX_IDEA_LENGTH),
      ratings: null,
    });
    player.draft = '';
    if (!fromTimerEnd) {
      player.donePhase1 = false;
    }
    saveState();
    return true;
  }

  function handleKeyAction(pKey, key) {
    if (state.phase !== 'PHASE1') return;
    const player = state[pKey];

    if (key === 'LAYER') {
      player.kbLayer = player.kbLayer === 'alpha' ? 'sym' : 'alpha';
      updatePlayerPhase1Pane(pKey, false);
      return;
    }

    if (key === 'CLEAR') {
      player.draft = '';
      updatePlayerPhase1Pane(pKey, false);
      return;
    }

    if (key === 'BACKSPACE') {
      player.draft = player.draft.slice(0, -1);
      updatePlayerPhase1Pane(pKey, false);
      return;
    }

    if (key === 'SPACE') {
      if (player.draft.length > 0 && player.draft.length < MAX_IDEA_LENGTH) {
        player.draft += ' ';
        updatePlayerPhase1Pane(pKey, false);
      }
      return;
    }

    if (key === 'ENTER') {
      if (submitDraft(pKey, false)) {
        updatePlayerPhase1Pane(pKey, true);
        updateOpponentBadge(opponentKey(pKey));
      }
      return;
    }

    if (player.draft.length < MAX_IDEA_LENGTH) {
      // Friendly capitalization: uppercase start of idea, lowercase after unless symbol
      let ch = key;
      if (/^[A-Z]$/.test(ch)) {
        ch = player.draft.length === 0 ? ch : ch.toLowerCase();
      }
      player.draft += ch;
      if (player.donePhase1) player.donePhase1 = false;
      updatePlayerPhase1Pane(pKey, false);
    }
  }

  function updateOpponentBadge(pKey) {
    const opp = state[opponentKey(pKey)];
    const el = document.getElementById(pKey + '-opp-count');
    if (el) {
      el.textContent = 'Opp: ' + opp.ideas.length + (opp.donePhase1 ? ' · Done' : '');
    }
  }

  function updatePlayerPhase1Pane(pKey, justSubmitted) {
    const player = state[pKey];
    const draftEl = document.getElementById(pKey + '-draft-text');
    const placeholderEl = document.getElementById(pKey + '-draft-placeholder');
    const countEl = document.getElementById(pKey + '-own-count');
    const charEl = document.getElementById(pKey + '-char-count');
    const lastEl = document.getElementById(pKey + '-last-idea');
    const submitBtn = document.getElementById(pKey + '-submit-btn');
    const doneBtn = document.getElementById(pKey + '-done-btn');
    const kbContainer = document.getElementById(pKey + '-kb');

    if (draftEl) draftEl.textContent = player.draft;
    if (placeholderEl) placeholderEl.classList.toggle('hidden', player.draft.length > 0);
    if (charEl) charEl.textContent = player.draft.length + '/' + MAX_IDEA_LENGTH;
    if (countEl) countEl.textContent = player.ideas.length + (player.ideas.length === 1 ? ' idea' : ' ideas');

    if (lastEl) {
      if (player.ideas.length > 0) {
        const latest = player.ideas[player.ideas.length - 1];
        lastEl.innerHTML = '<span class="text-slate-500">Latest:</span> <span class="text-slate-200">' + escapeHtml(latest.text) + '</span>';
        if (justSubmitted) {
          lastEl.classList.remove('animate-idea-pop');
          void lastEl.offsetWidth;
          lastEl.classList.add('animate-idea-pop');
        }
      } else {
        lastEl.innerHTML = '<span class="text-slate-500 italic">Hidden from opponent until Phase 2</span>';
      }
    }

    if (submitBtn) {
      const hasText = player.draft.trim().length > 0;
      submitBtn.classList.toggle('opacity-50', !hasText);
    }

    if (doneBtn) {
      if (player.donePhase1) {
        doneBtn.textContent = 'Ready ✓';
        doneBtn.className = 'px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer bg-emerald-500 text-slate-950 transition-colors';
      } else {
        doneBtn.textContent = 'Done?';
        doneBtn.className = 'px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer bg-slate-800 text-slate-300 border border-slate-700 transition-colors';
      }
    }

    if (kbContainer && kbContainer.dataset.layer !== player.kbLayer) {
      kbContainer.dataset.layer = player.kbLayer;
      kbContainer.innerHTML = buildKeyboardInnerHTML(pKey, player.kbLayer);
    }

    if (player.showOwnIdeas) {
      const drawer = document.getElementById(pKey + '-own-drawer');
      if (drawer) drawer.innerHTML = buildOwnIdeasListHTML(pKey);
    }

    // Update opponent view of our badge too
    updateOpponentBadge(opponentKey(pKey));
  }

  function finishPhase1() {
    stopTimers();
    // Auto-save any non-empty draft still in either player's bar
    submitDraft('p1', true);
    submitDraft('p2', true);

    if (state.p1.ideas.length === 0 && state.p2.ideas.length === 0) {
      state.phase = 'NO_IDEAS';
      render();
      return;
    }

    // Prepare Phase 2
    ['p1', 'p2'].forEach((pKey) => {
      const opp = state[opponentKey(pKey)];
      state[pKey].rankIndex = 0;
      if (opp.ideas.length === 0) {
        state[pKey].donePhase2 = true;
      } else {
        state[pKey].donePhase2 = false;
        state[pKey].workingRatings = opp.ideas[0].ratings
          ? Object.assign({}, opp.ideas[0].ratings)
          : defaultRatings();
      }
    });

    state.phase = 'PHASE2';
    saveState();
    render();
  }

  function addExtraMinute() {
    beginPhase1(60 * 1000, 60 * 1000);
  }

  function togglePhase1Done(pKey) {
    if (state.phase !== 'PHASE1') return;
    state[pKey].donePhase1 = !state[pKey].donePhase1;
    saveState();
    updatePlayerPhase1Pane(pKey, false);

    if (state.p1.donePhase1 && state.p2.donePhase1) {
      finishPhase1();
    }
  }

  function toggleOwnIdeasDrawer(pKey) {
    state[pKey].showOwnIdeas = !state[pKey].showOwnIdeas;
    const overlay = document.getElementById(pKey + '-own-overlay');
    if (!overlay) return;
    if (state[pKey].showOwnIdeas) {
      const list = document.getElementById(pKey + '-own-drawer');
      if (list) list.innerHTML = buildOwnIdeasListHTML(pKey);
      overlay.classList.remove('hidden');
      overlay.classList.add('flex');
    } else {
      overlay.classList.add('hidden');
      overlay.classList.remove('flex');
    }
  }

  function deleteOwnIdea(pKey, ideaId) {
    if (state.phase !== 'PHASE1') return;
    const player = state[pKey];
    player.ideas = player.ideas.filter((it) => it.id !== ideaId);
    saveState();
    updatePlayerPhase1Pane(pKey, false);
  }

  // Phase 2 rating handlers
  function setWorkingRating(raterKey, catKey, value) {
    if (state.phase !== 'PHASE2') return;
    const clamped = Math.max(0, Math.min(25, Math.round(value)));
    state[raterKey].workingRatings[catKey] = clamped;

    const valEl = document.getElementById(raterKey + '-val-' + catKey);
    const fillEl = document.getElementById(raterKey + '-fill-' + catKey);
    const totalEl = document.getElementById(raterKey + '-total-score');

    if (valEl) valEl.textContent = String(clamped);
    if (fillEl) fillEl.style.width = ((clamped / 25) * 100) + '%';
    if (totalEl) totalEl.textContent = String(sumRatings(state[raterKey].workingRatings));
  }

  function lockCurrentScoreAndNext(raterKey) {
    if (state.phase !== 'PHASE2') return;
    const rater = state[raterKey];
    const opp = state[opponentKey(raterKey)];
    const idea = opp.ideas[rater.rankIndex];
    if (!idea) return;

    idea.ratings = Object.assign({}, rater.workingRatings);

    if (rater.rankIndex < opp.ideas.length - 1) {
      rater.rankIndex++;
      const nextIdea = opp.ideas[rater.rankIndex];
      rater.workingRatings = nextIdea.ratings
        ? Object.assign({}, nextIdea.ratings)
        : defaultRatings();
    } else {
      rater.donePhase2 = true;
    }

    saveState();
    checkResultsOrRenderPane(raterKey);
  }

  function goToRankIdea(raterKey, idx) {
    if (state.phase !== 'PHASE2') return;
    const rater = state[raterKey];
    const opp = state[opponentKey(raterKey)];
    if (idx < 0 || idx >= opp.ideas.length) return;

    // Save current edits onto current idea if it's already being worked on
    const currentIdea = opp.ideas[rater.rankIndex];
    if (!rater.donePhase2 && currentIdea) {
      currentIdea.ratings = Object.assign({}, rater.workingRatings);
    }

    rater.donePhase2 = false;
    rater.rankIndex = idx;
    const target = opp.ideas[idx];
    rater.workingRatings = target.ratings
      ? Object.assign({}, target.ratings)
      : defaultRatings();

    saveState();
    checkResultsOrRenderPane(raterKey);
  }

  function checkResultsOrRenderPane(raterKey) {
    if (state.p1.donePhase2 && state.p2.donePhase2) {
      state.phase = 'RESULTS';
      clearSavedState();
      render();
      return;
    }
    const pane = document.getElementById(raterKey + '-phase2-pane');
    if (pane) pane.innerHTML = buildPhase2PaneInnerHTML(raterKey);
    const otherKey = opponentKey(raterKey);
    const otherWaiting = document.getElementById(otherKey + '-wait-status');
    if (otherWaiting) {
      const oppOfRater = state[otherKey];
      const ratedCount = oppOfRater.ideas.filter((it) => it.ratings !== null).length;
      otherWaiting.textContent = state[raterKey].name + ': ' + ratedCount + '/' + oppOfRater.ideas.length + ' ranked';
    }
  }

  // Stats computation for Results screen
  function computePlayerStats(pKey) {
    const player = state[pKey];
    const scored = player.ideas.map((idea) => ({
      text: idea.text,
      ratings: idea.ratings || defaultRatings(),
      total: sumRatings(idea.ratings || defaultRatings()),
    }));
    scored.sort((a, b) => b.total - a.total);
    const count = scored.length;
    const sum = scored.reduce((acc, it) => acc + it.total, 0);
    const avg = count > 0 ? sum / count : 0;
    return {
      name: player.name,
      count,
      avg,
      avgLabel: count > 0 ? avg.toFixed(1) : '—',
      best: scored[0] || null,
      ideas: scored,
    };
  }

  // HTML builders
  function buildOwnIdeasListHTML(pKey) {
    const ideas = state[pKey].ideas;
    if (ideas.length === 0) {
      return '<div class="text-xs text-slate-500 text-center py-4">No ideas yet. Start typing!</div>';
    }
    return ideas
      .slice()
      .reverse()
      .map(
        (it) => `
        <div class="flex items-center justify-between gap-2 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs">
          <span class="text-slate-200 break-words flex-1">${escapeHtml(it.text)}</span>
          <button type="button" data-action="delete-idea" data-player="${pKey}" data-idea-id="${it.id}" class="p-1 text-slate-500 hover:text-red-400 cursor-pointer shrink-0" aria-label="Remove idea">${ICONS.close}</button>
        </div>`
      )
      .join('');
  }

  function buildKeyboardInnerHTML(pKey, layer) {
    const rows = layer === 'alpha' ? KB_ALPHA_ROWS : KB_SYM_ROWS;
    const isP1 = pKey === 'p1';
    const submitColor = isP1
      ? 'bg-amber-500 text-slate-950 border-amber-400'
      : 'bg-sky-400 text-slate-950 border-sky-300';

    const keyBase = 'kb-key touch-none select-none [-webkit-touch-callout:none] transition-[transform,filter,background-color,border-color] duration-75';

    const rowHtml = (keys) =>
      keys
        .map(
          (k) => `
          <button type="button" data-kb-key="${escapeHtml(k)}" data-player="${pKey}"
            class="${keyBase} flex-1 h-9 sm:h-10 rounded-lg bg-slate-800 border border-slate-700/80 text-white font-semibold text-sm sm:text-base flex items-center justify-center shadow-sm">
            ${escapeHtml(k)}
          </button>`
        )
        .join('');

    return `
      <div class="flex gap-1 touch-none">${rowHtml(rows[0])}</div>
      <div class="flex gap-1 touch-none ${layer === 'alpha' ? 'px-3' : 'px-1'}">${rowHtml(rows[1])}</div>
      <div class="flex gap-1 touch-none">
        <button type="button" data-kb-key="LAYER" data-player="${pKey}"
          class="${keyBase} kb-key-alt w-11 sm:w-12 h-9 sm:h-10 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 font-bold text-xs flex items-center justify-center shrink-0">
          ${layer === 'alpha' ? '123' : 'ABC'}
        </button>
        <div class="flex-1 flex gap-1 touch-none">${rowHtml(rows[2])}</div>
        <button type="button" data-kb-key="BACKSPACE" data-player="${pKey}"
          class="${keyBase} kb-key-alt w-11 sm:w-12 h-9 sm:h-10 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 flex items-center justify-center shrink-0" aria-label="Backspace">
          ${ICONS.backspace}
        </button>
      </div>
      <div class="flex gap-1.5 touch-none pt-0.5">
        <button type="button" data-kb-key="CLEAR" data-player="${pKey}"
          class="${keyBase} kb-key-alt w-12 sm:w-14 h-11 sm:h-12 rounded-xl bg-slate-900 border border-slate-700 text-slate-400 font-semibold text-xs flex items-center justify-center shrink-0">
          Clear
        </button>
        <button type="button" data-kb-key="SPACE" data-player="${pKey}"
          class="${keyBase} flex-1 h-11 sm:h-12 rounded-xl bg-slate-800 border border-slate-700/80 text-slate-300 font-semibold text-xs tracking-wide flex items-center justify-center shadow-sm">
          space
        </button>
        <button type="button" id="${pKey}-submit-btn" data-kb-key="ENTER" data-player="${pKey}"
          class="${keyBase} kb-key-submit w-[72px] sm:w-24 h-11 sm:h-12 rounded-xl border ${submitColor} font-extrabold text-xs flex items-center justify-center shrink-0 shadow ${state[pKey].draft.trim() ? '' : 'opacity-50'}">
          Add ↵
        </button>
      </div>
    `;
  }

  function buildPhase1PaneHTML(pKey) {
    const player = state[pKey];
    const opp = state[opponentKey(pKey)];
    const isP2 = pKey === 'p2';
    const accentBadge = isP2
      ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
      : 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    const inputBorder = isP2 ? 'border-sky-500/40' : 'border-amber-500/40';
    const cursorClass = isP2 ? 'idea-cursor idea-cursor-p2' : 'idea-cursor';

    return `
      <section class="player-pane touch-none select-none [-webkit-touch-callout:none] ${isP2 ? 'rotate-180 pb-[max(2.25rem,calc(env(safe-area-inset-top)+1rem))]' : 'pb-[max(0.75rem,calc(env(safe-area-inset-bottom)+0.25rem))]'} flex-1 min-h-0 flex flex-col justify-end gap-1.5 bg-slate-950 px-2.5 pt-2 relative overflow-hidden">
        <!-- Player top strip -->
        <div class="flex items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="px-2 py-0.5 rounded-full text-[11px] font-bold border ${accentBadge} truncate max-w-[110px]">${escapeHtml(player.name)}</span>
            <button type="button" data-action="toggle-own" data-player="${pKey}" id="${pKey}-own-count"
              class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-800 text-slate-200 border border-slate-700 cursor-pointer hover:bg-slate-700">
              ${player.ideas.length} ${player.ideas.length === 1 ? 'idea' : 'ideas'}
            </button>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <span id="${pKey}-opp-count" class="text-[10px] font-medium text-slate-500">
              Opp: ${opp.ideas.length}${opp.donePhase1 ? ' · Done' : ''}
            </span>
            <button type="button" id="${pKey}-done-btn" data-action="toggle-done" data-player="${pKey}"
              class="px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${player.donePhase1 ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300 border border-slate-700'}">
              ${player.donePhase1 ? 'Ready ✓' : 'Done?'}
            </button>
          </div>
        </div>

        <!-- Latest submitted preview (only own) -->
        <div id="${pKey}-last-idea" class="text-[11px] truncate px-1 text-center shrink-0">
          ${player.ideas.length > 0
            ? '<span class="text-slate-500">Latest:</span> <span class="text-slate-200">' + escapeHtml(player.ideas[player.ideas.length - 1].text) + '</span>'
            : '<span class="text-slate-500 italic">Hidden from opponent until Phase 2</span>'}
        </div>

        <!-- Input bar -->
        <div class="bg-slate-900 border ${inputBorder} rounded-xl px-3 py-2 flex items-center justify-between gap-2 min-h-[42px] shrink-0">
          <div class="text-sm font-medium text-white truncate flex-1 leading-tight">
            <span id="${pKey}-draft-placeholder" class="text-slate-500 ${player.draft ? 'hidden' : ''}">Type an idea…</span><span id="${pKey}-draft-text">${escapeHtml(player.draft)}</span><span class="${cursorClass}"></span>
          </div>
          <span id="${pKey}-char-count" class="text-[10px] text-slate-500 font-mono shrink-0">${player.draft.length}/${MAX_IDEA_LENGTH}</span>
        </div>

        <!-- Custom multi-touch keyboard -->
        <div id="${pKey}-kb" data-layer="${player.kbLayer}" class="flex flex-col gap-1 shrink-0 pt-0.5 touch-none select-none [-webkit-touch-callout:none]">
          ${buildKeyboardInnerHTML(pKey, player.kbLayer)}
        </div>

        <!-- Own ideas drawer overlay -->
        <div id="${pKey}-own-overlay" class="${player.showOwnIdeas ? 'flex' : 'hidden'} absolute inset-0 bg-slate-950/95 backdrop-blur-sm z-20 flex-col p-3 gap-2">
          <div class="flex items-center justify-between shrink-0">
            <span class="text-xs font-bold uppercase tracking-wider text-slate-300">${escapeHtml(player.name)}'s Ideas (${player.ideas.length})</span>
            <button type="button" data-action="toggle-own" data-player="${pKey}" class="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 text-xs font-bold cursor-pointer">Close</button>
          </div>
          <div id="${pKey}-own-drawer" class="flex-1 overflow-y-auto space-y-1.5 scrollable-touch">
            ${buildOwnIdeasListHTML(pKey)}
          </div>
        </div>
      </section>
    `;
  }

  function buildPhase2PaneInnerHTML(raterKey) {
    const rater = state[raterKey];
    const opp = state[opponentKey(raterKey)];
    const isP2 = raterKey === 'p2';
    const accentText = isP2 ? 'text-sky-400' : 'text-amber-400';
    const accentBadge = isP2
      ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
      : 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    const primaryBtn = isP2
      ? 'bg-sky-400 hover:bg-sky-300 text-slate-950'
      : 'bg-amber-500 hover:bg-amber-400 text-slate-950';

    if (rater.donePhase2) {
      const oppRated = state[raterKey].ideas.filter((it) => it.ratings !== null).length;
      const oppTotal = state[raterKey].ideas.length;
      return `
        <div class="flex-1 flex flex-col items-center justify-center text-center gap-3 px-4">
          <div class="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center justify-center">
            ${ICONS.check}
          </div>
          <h3 class="text-lg font-extrabold text-white">${escapeHtml(rater.name)}: All Ranked!</h3>
          <p id="${raterKey}-wait-status" class="text-xs text-slate-400">
            ${opp.ideas.length === 0
              ? 'No opponent ideas to rank.'
              : escapeHtml(opp.name) + ': ' + oppRated + '/' + oppTotal + ' ranked'}
          </p>
          ${opp.ideas.length > 0
            ? `<button type="button" data-action="rank-goto" data-player="${raterKey}" data-index="${opp.ideas.length - 1}"
                 class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 cursor-pointer">
                 Review Scores
               </button>`
            : ''}
        </div>
      `;
    }

    const idea = opp.ideas[rater.rankIndex];
    const r = rater.workingRatings;
    const total = sumRatings(r);
    const isLast = rater.rankIndex === opp.ideas.length - 1;

    return `
      <!-- Header -->
      <div class="flex items-center justify-between gap-2 shrink-0">
        <div class="flex items-center gap-1.5 min-w-0">
          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${accentBadge} truncate max-w-[100px]">${escapeHtml(rater.name)}</span>
          <span class="text-[11px] font-semibold text-slate-400">Ranking ${escapeHtml(opp.name)} (${rater.rankIndex + 1}/${opp.ideas.length})</span>
        </div>
        <div class="px-2.5 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-xs font-extrabold ${accentText} shrink-0">
          <span id="${raterKey}-total-score">${total}</span>/100
        </div>
      </div>

      <!-- Idea Card -->
      <div class="bg-slate-900 border border-slate-800 rounded-2xl px-3.5 py-2.5 flex items-center justify-center text-center min-h-[54px] shrink-0">
        <p class="text-sm sm:text-base font-bold text-white leading-snug break-words">“${escapeHtml(idea.text)}”</p>
      </div>

      <!-- 4 Score Bars (0-25 each) -->
      <div class="flex-1 min-h-0 flex flex-col justify-center gap-2">
        ${CATEGORIES.map((cat) => {
          const val = r[cat.key];
          const pct = (val / cat.max) * 100;
          return `
            <div class="flex items-center gap-2.5">
              <div class="w-20 shrink-0 text-[11px] font-semibold text-slate-300 leading-none">${cat.label}</div>
              <div data-rank-track="1" data-player="${raterKey}" data-cat="${cat.key}"
                class="rank-track touch-none cursor-pointer flex-1 h-7 rounded-xl bg-slate-900 border border-slate-800 relative overflow-hidden flex items-center">
                <div id="${raterKey}-fill-${cat.key}" class="${cat.color} h-full rounded-xl transition-[width] duration-75" style="width:${pct}%"></div>
              </div>
              <div id="${raterKey}-val-${cat.key}" class="w-7 text-right font-mono font-extrabold text-xs ${cat.text} shrink-0">${val}</div>
            </div>
          `;
        }).join('')}
      </div>

      <!-- Nav Dots & Action Buttons -->
      <div class="flex items-center justify-between gap-2 shrink-0">
        <button type="button" data-action="rank-goto" data-player="${raterKey}" data-index="${rater.rankIndex - 1}"
          ${rater.rankIndex === 0 ? 'disabled' : ''}
          class="px-3.5 py-2.5 rounded-xl bg-slate-800 text-slate-200 font-bold text-xs border border-slate-700 ${rater.rankIndex === 0 ? 'opacity-30 cursor-not-allowed' : 'cursor-pointer hover:bg-slate-700'}">
          Back
        </button>
        <div class="flex items-center gap-1 overflow-hidden">
          ${opp.ideas
            .slice(0, 12)
            .map(
              (it, i) => `
              <button type="button" data-action="rank-goto" data-player="${raterKey}" data-index="${i}"
                class="w-2 h-2 rounded-full cursor-pointer ${i === rater.rankIndex ? (isP2 ? 'bg-sky-400 scale-125' : 'bg-amber-400 scale-125') : it.ratings !== null ? 'bg-emerald-500/80' : 'bg-slate-700'}"
                aria-label="Idea ${i + 1}"></button>`
            )
            .join('')}
        </div>
        <button type="button" data-action="rank-lock" data-player="${raterKey}"
          class="px-4 py-2.5 rounded-xl font-extrabold text-xs cursor-pointer shadow-lg transition-transform active:scale-95 ${primaryBtn}">
          ${isLast ? 'Finish Ranking' : 'Lock & Next'}
        </button>
      </div>
    `;
  }

  function render() {
    const app = document.getElementById('app');

    if (state.phase === 'LOBBY') {
      const mins = clampDurationMinutes(state.durationMinutes);
      state.durationMinutes = mins;
      const resumeBlock = savedSession
        ? `
          <div class="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 mb-5 flex items-center justify-between gap-3">
            <div class="text-left min-w-0">
              <div class="text-xs font-bold text-amber-400">Unfinished Game Saved</div>
              <div class="text-[11px] text-slate-300 truncate">
                ${escapeHtml(savedSession.p1.name)} vs ${escapeHtml(savedSession.p2.name)} · ${savedSession.phase === 'PHASE2' ? 'Phase 2 Ranking' : formatTime(savedSession.remainingMs) + ' left'}
              </div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button type="button" id="lobby-discard-btn" class="px-2.5 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold cursor-pointer">Discard</button>
              <button type="button" id="lobby-resume-btn" class="px-3.5 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-extrabold cursor-pointer">Resume</button>
            </div>
          </div>`
        : '';

      const presetButtons = TIME_PRESETS.map((p) => {
        const active = p === mins;
        return `<button type="button" data-time-preset="${p}" class="flex-1 py-1.5 rounded-lg text-xs font-bold cursor-pointer border transition-colors ${active ? 'bg-amber-500 text-slate-950 border-amber-400' : 'bg-slate-950 text-slate-300 border-slate-800 hover:bg-slate-800'}">${p}m</button>`;
      }).join('');

      app.innerHTML = `
        <div class="flex-1 flex flex-col max-w-md mx-auto w-full p-5 justify-between overflow-y-auto scrollable-touch touch-pan-y safe-top safe-bottom">
          <div class="flex items-center justify-between shrink-0">
            <a href="../" class="inline-flex items-center gap-1.5 text-amber-400 text-sm font-semibold hover:text-amber-300">
              ${ICONS.back}
              <span>Games</span>
            </a>
            <span class="text-[11px] font-bold uppercase tracking-widest text-slate-500">2P Same Phone</span>
          </div>

          <div class="my-auto py-5 text-center">
            <div class="w-16 h-16 mx-auto rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center mb-4 shadow-xl">
              ${ICONS.bulb}
            </div>
            <h1 class="text-3xl sm:text-4xl font-extrabold text-white tracking-tight mb-2">Idea Duel</h1>
            <p id="lobby-desc" class="text-sm text-slate-400 max-w-xs mx-auto mb-5">
              Sit across from each other with one phone. ${mins} ${mins === 1 ? 'minute' : 'minutes'} to type any ideas simultaneously, then rank each other out of 100. Best average score wins!
            </p>

            ${resumeBlock}

            <!-- Split-screen orientation preview + round timer -->
            <div class="bg-slate-900 border border-slate-800 rounded-3xl p-4 mb-5 space-y-3 text-left">
              <div class="flex items-center gap-3">
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30 shrink-0">TOP ↻</span>
                <input id="lobby-p2-name" type="text" maxlength="16" value="${escapeHtml(state.p2.name)}"
                  class="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400"
                  style="touch-action:auto; user-select:text; -webkit-user-select:text;"
                  placeholder="Player 2 (Top)" />
              </div>
              <div class="border-t border-dashed border-slate-800 my-1"></div>
              <div class="flex items-center gap-3">
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 shrink-0">BTM ↓</span>
                <input id="lobby-p1-name" type="text" maxlength="16" value="${escapeHtml(state.p1.name)}"
                  class="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                  style="touch-action:auto; user-select:text; -webkit-user-select:text;"
                  placeholder="Player 1 (Bottom)" />
              </div>
              <div class="border-t border-slate-800 pt-3">
                <div class="flex items-center justify-between mb-2">
                  <span class="text-[11px] font-bold uppercase tracking-wider text-slate-400">Round Time</span>
                  <div class="flex items-center gap-1.5">
                    <button type="button" id="time-dec-btn" class="w-7 h-7 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 font-bold text-sm cursor-pointer hover:bg-slate-800 flex items-center justify-center" aria-label="Decrease minutes">−</button>
                    <span id="lobby-time-label" class="w-14 text-center font-mono font-extrabold text-sm text-amber-400">${mins} min</span>
                    <button type="button" id="time-inc-btn" class="w-7 h-7 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 font-bold text-sm cursor-pointer hover:bg-slate-800 flex items-center justify-center" aria-label="Increase minutes">+</button>
                  </div>
                </div>
                <div id="lobby-time-presets" class="flex gap-1.5">
                  ${presetButtons}
                </div>
              </div>
            </div>

            <div class="grid grid-cols-3 gap-2 text-[11px] text-slate-400 mb-5">
              <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-2.5">
                <div id="lobby-summary-time" class="font-bold text-amber-400 mb-0.5">${mins}:00</div>
                <div>Brainstorm</div>
              </div>
              <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-2.5">
                <div class="font-bold text-sky-400 mb-0.5">Hidden</div>
                <div>Until Phase 2</div>
              </div>
              <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-2.5">
                <div class="font-bold text-emerald-400 mb-0.5">Avg / 100</div>
                <div>Highest Wins</div>
              </div>
            </div>

            <button id="lobby-start-btn" type="button" class="w-full py-4 rounded-2xl bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-slate-950 font-extrabold text-base shadow-lg shadow-amber-500/20 cursor-pointer transition-all">
              Start ${mins}-Minute Duel
            </button>
          </div>
          <div class="h-2"></div>
        </div>
      `;

      function updateLobbyTimeUI(nextMins) {
        const clamped = clampDurationMinutes(nextMins);
        state.durationMinutes = clamped;
        state.durationMs = clamped * 60 * 1000;
        state.remainingMs = state.durationMs;

        const desc = document.getElementById('lobby-desc');
        if (desc) {
          desc.textContent = `Sit across from each other with one phone. ${clamped} ${clamped === 1 ? 'minute' : 'minutes'} to type any ideas simultaneously, then rank each other out of 100. Best average score wins!`;
        }
        const label = document.getElementById('lobby-time-label');
        if (label) label.textContent = `${clamped} min`;
        const summary = document.getElementById('lobby-summary-time');
        if (summary) summary.textContent = `${clamped}:00`;
        const startBtn = document.getElementById('lobby-start-btn');
        if (startBtn) startBtn.textContent = `Start ${clamped}-Minute Duel`;

        document.querySelectorAll('[data-time-preset]').forEach((btn) => {
          const active = Number(btn.dataset.timePreset) === clamped;
          btn.className = `flex-1 py-1.5 rounded-lg text-xs font-bold cursor-pointer border transition-colors ${active ? 'bg-amber-500 text-slate-950 border-amber-400' : 'bg-slate-950 text-slate-300 border-slate-800 hover:bg-slate-800'}`;
        });
      }

      document.getElementById('time-dec-btn').addEventListener('click', () => updateLobbyTimeUI(state.durationMinutes - 1));
      document.getElementById('time-inc-btn').addEventListener('click', () => updateLobbyTimeUI(state.durationMinutes + 1));
      document.querySelectorAll('[data-time-preset]').forEach((btn) => {
        btn.addEventListener('click', () => updateLobbyTimeUI(Number(btn.dataset.timePreset)));
      });

      document.getElementById('lobby-start-btn').addEventListener('click', startNewGame);
      const resumeBtn = document.getElementById('lobby-resume-btn');
      if (resumeBtn) resumeBtn.addEventListener('click', resumeSavedGame);
      const discardBtn = document.getElementById('lobby-discard-btn');
      if (discardBtn) {
        discardBtn.addEventListener('click', () => {
          openConfirm('Discard Saved Game?', 'The unfinished session will be permanently deleted.', 'Discard', () => {
            clearSavedState();
            closeConfirm();
            render();
          });
        });
      }
      return;
    }

    if (state.phase === 'COUNTDOWN') {
      const countdownTimeLabel = formatTime(state.durationMs || DEFAULT_DURATION_MINUTES * 60 * 1000);
      app.innerHTML = `
        <div class="flex-1 flex flex-col justify-between bg-slate-950 p-6">
          <div class="rotate-180 flex-1 flex flex-col items-center justify-center text-center">
            <span class="text-xs font-bold uppercase tracking-widest text-sky-400 mb-2">${escapeHtml(state.p2.name)} · Sit Here</span>
            <div class="text-7xl font-black text-white">${state.countdownNum}</div>
            <p class="text-xs text-slate-400 mt-2">Type ideas upside down — ${countdownTimeLabel} timer</p>
          </div>
          <div class="h-px bg-slate-800 w-full"></div>
          <div class="flex-1 flex flex-col items-center justify-center text-center">
            <span class="text-xs font-bold uppercase tracking-widest text-amber-400 mb-2">${escapeHtml(state.p1.name)} · Sit Here</span>
            <div class="text-7xl font-black text-white">${state.countdownNum}</div>
            <p class="text-xs text-slate-400 mt-2">Type ideas simultaneously — ${countdownTimeLabel} timer</p>
          </div>
        </div>
      `;
      return;
    }

    if (state.phase === 'PHASE1') {
      const total = state.durationMs || DEFAULT_DURATION_MINUTES * 60 * 1000;
      const pct = Math.max(0, Math.min(100, (state.remainingMs / total) * 100));
      const label = formatTime(state.remainingMs);

      app.innerHTML = `
        <div class="w-full h-full flex flex-col overflow-hidden bg-slate-950">
          ${buildPhase1PaneHTML('p2')}

          <!-- Shared center timer divider -->
          <div class="relative h-10 bg-slate-900 border-y border-slate-800 flex items-center justify-between px-3 shrink-0 z-10 overflow-hidden">
            <div id="phase1-progress-bar" class="absolute left-0 top-0 bottom-0 bg-amber-400/20 pointer-events-none" style="width:${pct}%"></div>
            <div class="relative flex items-center gap-2">
              <span data-timer-text class="rotate-180 font-mono font-extrabold text-sm text-white">${label}</span>
              <span class="rotate-180 text-[9px] uppercase tracking-wider text-sky-400 font-bold">Phase 1</span>
            </div>
            <button type="button" id="center-menu-btn" class="relative px-2.5 py-1 rounded-lg bg-slate-800/90 border border-slate-700 text-[10px] font-bold text-slate-300 cursor-pointer hover:bg-slate-700">
              End / Quit
            </button>
            <div class="relative flex items-center gap-2">
              <span class="text-[9px] uppercase tracking-wider text-amber-400 font-bold">Phase 1</span>
              <span data-timer-text class="font-mono font-extrabold text-sm text-white">${label}</span>
            </div>
          </div>

          ${buildPhase1PaneHTML('p1')}
        </div>
      `;

      document.getElementById('center-menu-btn').addEventListener('click', () => {
        openConfirm(
          'Phase 1 Options',
          'Jump straight to Phase 2 ranking with ideas submitted so far, or quit to the lobby.',
          'Rank Now',
          () => {
            closeConfirm();
            finishPhase1();
          },
          {
            okClass: 'flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer transition-colors',
            altLabel: 'Quit',
            onAlt: () => {
              stopTimers();
              clearSavedState();
              state.phase = 'LOBBY';
              closeConfirm();
              render();
            },
          }
        );
      });
      return;
    }

    if (state.phase === 'NO_IDEAS') {
      app.innerHTML = `
        <div class="flex-1 flex flex-col items-center justify-center text-center p-6 max-w-sm mx-auto">
          <div class="w-16 h-16 rounded-2xl bg-slate-900 border border-slate-800 text-amber-400 flex items-center justify-center mb-4">
            ${ICONS.bulb}
          </div>
          <h2 class="text-2xl font-extrabold text-white mb-2">No Ideas Yet!</h2>
          <p class="text-sm text-slate-400 mb-6">Time ran out before either player submitted an idea. Add one extra minute to keep going.</p>
          <div class="flex flex-col gap-2.5 w-full">
            <button type="button" id="no-ideas-add-btn" class="w-full py-3.5 rounded-xl bg-amber-500 text-slate-950 font-extrabold text-sm cursor-pointer">Add 1 Minute</button>
            <button type="button" id="no-ideas-lobby-btn" class="w-full py-3 rounded-xl bg-slate-800 text-slate-200 font-semibold text-sm cursor-pointer">Back to Lobby</button>
          </div>
        </div>
      `;
      document.getElementById('no-ideas-add-btn').addEventListener('click', addExtraMinute);
      document.getElementById('no-ideas-lobby-btn').addEventListener('click', () => {
        clearSavedState();
        state.phase = 'LOBBY';
        render();
      });
      return;
    }

    if (state.phase === 'PHASE2') {
      app.innerHTML = `
        <div class="w-full h-full flex flex-col overflow-hidden bg-slate-950">
          <section id="p2-phase2-pane" class="player-pane touch-none rotate-180 pb-[max(1.5rem,calc(env(safe-area-inset-top)+0.75rem))] flex-1 min-h-0 flex flex-col justify-between gap-2 px-3 pt-2.5">
            ${buildPhase2PaneInnerHTML('p2')}
          </section>

          <div class="h-9 bg-slate-900 border-y border-slate-800 flex items-center justify-between px-3 shrink-0 z-10">
            <span class="rotate-180 text-[10px] font-bold uppercase tracking-wider text-sky-400">Rank Ideas</span>
            <button type="button" id="phase2-quit-btn" class="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-300 cursor-pointer hover:bg-slate-700">
              Quit
            </button>
            <span class="text-[10px] font-bold uppercase tracking-wider text-amber-400">Rank Ideas</span>
          </div>

          <section id="p1-phase2-pane" class="player-pane touch-none pb-[max(0.75rem,calc(env(safe-area-inset-bottom)+0.25rem))] flex-1 min-h-0 flex flex-col justify-between gap-2 px-3 pt-2.5">
            ${buildPhase2PaneInnerHTML('p1')}
          </section>
        </div>
      `;

      document.getElementById('phase2-quit-btn').addEventListener('click', () => {
        openConfirm('Quit Match?', 'Your ideas and rankings for this round will be cleared.', 'Quit', () => {
          stopTimers();
          clearSavedState();
          state.phase = 'LOBBY';
          closeConfirm();
          render();
        });
      });
      return;
    }

    if (state.phase === 'RESULTS') {
      const s1 = computePlayerStats('p1');
      const s2 = computePlayerStats('p2');

      let bannerTitle = "It's a Tie!";
      let winnerKey = null;
      if (s1.count > 0 && s2.count === 0) {
        winnerKey = 'p1';
        bannerTitle = s1.name + ' Wins!';
      } else if (s2.count > 0 && s1.count === 0) {
        winnerKey = 'p2';
        bannerTitle = s2.name + ' Wins!';
      } else if (Math.abs(s1.avg - s2.avg) > 0.001) {
        winnerKey = s1.avg > s2.avg ? 'p1' : 'p2';
        bannerTitle = (winnerKey === 'p1' ? s1.name : s2.name) + ' Wins!';
      }

      const allIdeas = []
        .concat(s1.ideas.map((it) => Object.assign({ owner: s1.name, isP2: false }, it)))
        .concat(s2.ideas.map((it) => Object.assign({ owner: s2.name, isP2: true }, it)))
        .sort((a, b) => b.total - a.total);

      app.innerHTML = `
        <div class="flex-1 flex flex-col max-w-xl mx-auto w-full p-5 overflow-y-auto scrollable-touch safe-top safe-bottom">
          <div class="text-center pt-2 pb-5">
            <div class="w-16 h-16 mx-auto rounded-3xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center mb-3 shadow-xl">
              ${ICONS.trophy}
            </div>
            <span class="text-[11px] font-bold uppercase tracking-widest text-slate-400">Winner by Best Average Score</span>
            <h1 class="text-3xl sm:text-4xl font-extrabold text-white mt-1">${escapeHtml(bannerTitle)}</h1>
          </div>

          <!-- Score cards -->
          <div class="grid grid-cols-2 gap-3 mb-5">
            ${[
              { key: 'p1', stats: s1, accent: 'text-amber-400', winBorder: 'border-amber-500 bg-amber-500/10' },
              { key: 'p2', stats: s2, accent: 'text-sky-400', winBorder: 'border-sky-400 bg-sky-500/10' },
            ]
              .map(({ key, stats, accent, winBorder }) => {
                const isWinner = winnerKey === key;
                return `
                  <div class="rounded-2xl border p-4 text-center ${isWinner ? winBorder : 'border-slate-800 bg-slate-900'}">
                    <div class="text-xs font-bold uppercase tracking-wider ${accent} truncate">${escapeHtml(stats.name)}${isWinner ? ' ★' : ''}</div>
                    <div class="text-3xl font-black text-white mt-1">${stats.avgLabel}</div>
                    <div class="text-[11px] text-slate-400">avg / 100 · ${stats.count} ${stats.count === 1 ? 'idea' : 'ideas'}</div>
                    ${stats.best
                      ? `<div class="mt-3 pt-2.5 border-t border-slate-800/80 text-[11px] text-slate-300">
                           <div class="text-slate-500 uppercase font-bold text-[9px] tracking-wider">Top Idea (${stats.best.total})</div>
                           <div class="truncate font-semibold mt-0.5">“${escapeHtml(stats.best.text)}”</div>
                         </div>`
                      : '<div class="mt-3 pt-2.5 border-t border-slate-800/80 text-[11px] text-slate-500 italic">No ideas submitted</div>'}
                  </div>
                `;
              })
              .join('')}
          </div>

          <!-- Full leaderboard -->
          <div class="bg-slate-900 border border-slate-800 rounded-3xl p-4 mb-5">
            <h2 class="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">All Ranked Ideas (${allIdeas.length})</h2>
            <div class="space-y-2.5">
              ${allIdeas
                .map(
                  (it, idx) => `
                  <div class="bg-slate-950/70 border border-slate-800/80 rounded-2xl p-3">
                    <div class="flex items-start justify-between gap-2">
                      <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-1.5 mb-0.5">
                          <span class="text-[10px] font-bold text-slate-500">#${idx + 1}</span>
                          <span class="text-[10px] font-bold ${it.isP2 ? 'text-sky-400' : 'text-amber-400'}">${escapeHtml(it.owner)}</span>
                        </div>
                        <p class="text-sm font-semibold text-white break-words">${escapeHtml(it.text)}</p>
                      </div>
                      <div class="px-2.5 py-1 rounded-xl bg-slate-900 border border-slate-800 font-mono font-extrabold text-sm ${it.isP2 ? 'text-sky-300' : 'text-amber-300'} shrink-0">
                        ${it.total}
                      </div>
                    </div>
                    <div class="flex items-center gap-2 mt-2 text-[10px] text-slate-400 flex-wrap">
                      <span>Orig: <strong class="text-amber-300">${it.ratings.originality}</strong></span>
                      <span>Fun: <strong class="text-sky-300">${it.ratings.fun}</strong></span>
                      <span>Bold: <strong class="text-fuchsia-300">${it.ratings.boldness}</strong></span>
                      <span>Do It: <strong class="text-emerald-300">${it.ratings.wouldDo}</strong></span>
                    </div>
                  </div>`
                )
                .join('')}
            </div>
          </div>

          <div class="flex gap-3 pb-4 shrink-0">
            <a href="../" class="flex-1 py-3.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm text-center border border-slate-700">
              Back to Games
            </a>
            <button type="button" id="results-play-again" class="flex-1 py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-sm shadow-lg shadow-amber-500/20 cursor-pointer">
              Play Again
            </button>
          </div>
        </div>
      `;

      document.getElementById('results-play-again').addEventListener('click', () => {
        clearSavedState();
        state.phase = 'LOBBY';
        render();
      });
    }
  }

  // Compute score (0-25) from pointer position respecting rotated Player 2 half
  function updateTrackFromPointer(drag, clientX) {
    const rect = drag.trackEl.getBoundingClientRect();
    if (rect.width <= 0) return;
    let ratio;
    if (drag.raterKey === 'p2') {
      // Top half is rotated 180deg so right-to-left visually is 0 -> 25
      ratio = (rect.right - clientX) / rect.width;
    } else {
      ratio = (clientX - rect.left) / rect.width;
    }
    ratio = Math.max(0, Math.min(1, ratio));
    setWorkingRating(drag.raterKey, drag.catKey, Math.round(ratio * 25));
  }

  function setKeyPressedVisual(btn, pressed) {
    if (!btn) return;
    btn.classList.toggle('is-pressed', pressed);
    btn.classList.toggle('scale-95', pressed);
    btn.classList.toggle('brightness-125', pressed);
  }

  function pressKeyPointer(pointerId, kbBtn) {
    if (activeKeyPointers.has(pointerId)) {
      releaseKeyPointer(pointerId);
    }
    activeKeyPointers.set(pointerId, kbBtn);
    setKeyPressedVisual(kbBtn, true);
  }

  function releaseKeyPointer(pointerId) {
    const kbBtn = activeKeyPointers.get(pointerId);
    if (!kbBtn) return;
    activeKeyPointers.delete(pointerId);
    // Keep visual pressed if another simultaneous pointer is still holding the same key
    for (const activeBtn of activeKeyPointers.values()) {
      if (activeBtn === kbBtn) return;
    }
    setKeyPressedVisual(kbBtn, false);
  }

  function clearAllActivePointers() {
    activeDragPointers.clear();
    for (const kbBtn of activeKeyPointers.values()) {
      setKeyPressedVisual(kbBtn, false);
    }
    activeKeyPointers.clear();
  }

  // Delegated multi-touch pointer events (iPhone Safari + desktop)
  function bindGlobalEvents() {
    const app = document.getElementById('app');

    // Prevent iOS Safari double-tap zoom, callout, selection, and gesture stealing on game controls
    function preventSafariTouchInterference(e) {
      if (state.phase !== 'PHASE1' && state.phase !== 'PHASE2') return;
      if (e.target.closest('[data-kb-key]') || e.target.closest('[data-rank-track]')) {
        e.preventDefault();
      }
    }

    app.addEventListener('touchstart', preventSafariTouchInterference, { passive: false });
    app.addEventListener('touchmove', preventSafariTouchInterference, { passive: false });

    app.addEventListener('contextmenu', (e) => {
      if ((state.phase === 'PHASE1' || state.phase === 'PHASE2') && (e.target.closest('[data-kb-key]') || e.target.closest('[data-rank-track]'))) {
        e.preventDefault();
      }
    });

    app.addEventListener('selectstart', (e) => {
      if ((state.phase === 'PHASE1' || state.phase === 'PHASE2') && !e.target.closest('input, textarea')) {
        e.preventDefault();
      }
    });

    document.addEventListener('gesturestart', (e) => {
      if (state.phase === 'PHASE1' || state.phase === 'PHASE2') {
        e.preventDefault();
      }
    });

    app.addEventListener('pointerdown', (e) => {
      // Ignore non-primary mouse buttons (allow all touch/pen pointerIds simultaneously)
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      // Custom keyboard keys (true multi-touch per pointerId for simultaneous 2P typing)
      const kbBtn = e.target.closest('[data-kb-key]');
      if (kbBtn && state.phase === 'PHASE1') {
        e.preventDefault();
        pressKeyPointer(e.pointerId, kbBtn);
        handleKeyAction(kbBtn.dataset.player, kbBtn.dataset.kbKey);
        return;
      }

      // Phase 2 multi-touch score bars
      const track = e.target.closest('[data-rank-track]');
      if (track && state.phase === 'PHASE2') {
        e.preventDefault();
        const drag = {
          raterKey: track.dataset.player,
          catKey: track.dataset.cat,
          trackEl: track,
        };
        activeDragPointers.set(e.pointerId, drag);
        try {
          track.setPointerCapture(e.pointerId);
        } catch (_err) {
          // Ignore browsers without capture support
        }
        updateTrackFromPointer(drag, e.clientX);
        return;
      }
    });

    app.addEventListener('pointermove', (e) => {
      const drag = activeDragPointers.get(e.pointerId);
      if (!drag) return;
      e.preventDefault();
      updateTrackFromPointer(drag, e.clientX);
    });

    function endPointer(e) {
      if (activeDragPointers.has(e.pointerId)) {
        activeDragPointers.delete(e.pointerId);
      }
      if (activeKeyPointers.has(e.pointerId)) {
        releaseKeyPointer(e.pointerId);
      }
    }

    app.addEventListener('pointerup', endPointer);
    app.addEventListener('pointercancel', endPointer);
    window.addEventListener('pointerup', endPointer);
    window.addEventListener('pointercancel', endPointer);
    window.addEventListener('blur', clearAllActivePointers);

    app.addEventListener('click', (e) => {
      const actionBtn = e.target.closest('[data-action]');
      if (!actionBtn) return;
      const action = actionBtn.dataset.action;
      const pKey = actionBtn.dataset.player;

      if (action === 'toggle-done') {
        togglePhase1Done(pKey);
      } else if (action === 'toggle-own') {
        toggleOwnIdeasDrawer(pKey);
      } else if (action === 'delete-idea') {
        deleteOwnIdea(pKey, actionBtn.dataset.ideaId);
      } else if (action === 'rank-lock') {
        lockCurrentScoreAndNext(pKey);
      } else if (action === 'rank-goto') {
        goToRankIdea(pKey, Number(actionBtn.dataset.index));
      }
    });

    // Desktop physical keyboard convenience for Player 1 in Phase 1
    window.addEventListener('keydown', (e) => {
      if (state.phase !== 'PHASE1') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Backspace') {
        e.preventDefault();
        handleKeyAction('p1', 'BACKSPACE');
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleKeyAction('p1', 'ENTER');
      } else if (e.key === ' ') {
        e.preventDefault();
        handleKeyAction('p1', 'SPACE');
      } else if (e.key.length === 1 && !e.repeat) {
        e.preventDefault();
        handleKeyAction('p1', e.key);
      }
    });

    document.getElementById('confirm-cancel').addEventListener('click', closeConfirm);
    document.getElementById('confirm-alt').addEventListener('click', () => {
      const fn = confirmAltCallback;
      confirmAltCallback = null;
      if (typeof fn === 'function') fn();
      else closeConfirm();
    });
    document.getElementById('confirm-ok').addEventListener('click', () => {
      const fn = confirmCallback;
      confirmCallback = null;
      if (typeof fn === 'function') fn();
      else closeConfirm();
    });
    document.getElementById('confirm-modal').addEventListener('click', (e) => {
      if (e.target.id === 'confirm-modal') closeConfirm();
    });

    // Save timer snapshot when leaving or hiding tab
    window.addEventListener('pagehide', saveState);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) saveState();
    });
  }

  function init() {
    savedSession = loadSavedSession();
    bindGlobalEvents();
    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
