(function () {
  'use strict';

  const PREFS_KEY = 'joelh_noel_beat_prefs_v1';
  const SCORES_KEY = 'joelh_noel_beat_scores_v1';

  // Lane colors from each player's own left-to-right perspective
  const LANES = [
    { name: 'Red',   hex: '#ff3b5c', rgb: '255, 59, 92',  glow: 'rgba(255, 59, 92, 0.55)' },
    { name: 'Green', hex: '#22e58b', rgb: '34, 229, 139', glow: 'rgba(34, 229, 139, 0.55)' },
    { name: 'Blue',  hex: '#38b6ff', rgb: '56, 182, 255', glow: 'rgba(56, 182, 255, 0.55)' },
    { name: 'Gold',  hex: '#fbbf24', rgb: '251, 191, 36', glow: 'rgba(251, 191, 36, 0.55)' },
  ];

  const ICONS = {
    back: '<svg width="16" height="16" class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18"/></svg>',
    play: '<svg width="16" height="16" class="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.14v13.72a1 1 0 001.5.86l11-6.86a1 1 0 000-1.72l-11-6.86A1 1 0 008 5.14z"/></svg>',
    stop: '<svg width="14" height="14" class="w-3.5 h-3.5 shrink-0" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
    pause: '<svg width="16" height="16" class="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
    volOn: '<svg width="18" height="18" class="w-[18px] h-[18px] shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5L6 9H2v6h4l5 4V5z"/><path stroke-linecap="round" stroke-linejoin="round" d="M15.5 8.5a5 5 0 010 7M18.8 5.2a9 9 0 010 13.6"/></svg>',
    volOff: '<svg width="18" height="18" class="w-[18px] h-[18px] shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5L6 9H2v6h4l5 4V5z"/><path stroke-linecap="round" stroke-linejoin="round" d="M22 9l-6 6M16 9l6 6"/></svg>',
    star: '<svg width="26" height="26" class="w-[26px] h-[26px] shrink-0" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.3 6.9L21.5 12l-7.2 3.1L12 22l-2.3-6.9L2.5 12l7.2-3.1L12 2z"/></svg>',
  };

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : fallback;
    } catch (_err) {
      return fallback;
    }
  }

  function saveJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_err) {
      // Ignore storage quota errors
    }
  }

  // Preferences & Best scores
  const prefs = Object.assign(
    {
      songId: 'jingle-bells',
      difficulty: 'medium',
      volume: 0.8,
      muted: false,
    },
    loadJson(PREFS_KEY, {})
  );
  let bestScores = loadJson(SCORES_KEY, {});

  function getBestKey(songId, diffId) {
    return songId + ':' + diffId;
  }

  function getBestScore(songId, diffId) {
    return bestScores[getBestKey(songId, diffId)] || null;
  }

  function saveBestScore(songId, diffId, score, accuracy) {
    const key = getBestKey(songId, diffId);
    const existing = bestScores[key];
    if (!existing || score > existing.score || (score === existing.score && accuracy > existing.accuracy)) {
      bestScores[key] = { score, accuracy: Number(accuracy.toFixed(1)) };
      saveJson(SCORES_KEY, bestScores);
      return true;
    }
    return false;
  }

  function savePrefs() {
    saveJson(PREFS_KEY, prefs);
  }

  function createPlayerState() {
    return {
      score: 0,
      combo: 0,
      maxCombo: 0,
      perfect: 0,
      great: 0,
      good: 0,
      miss: 0,
      notes: [],           // Independent copy of timestamped notes with .judged flag
      laneFlash: [0, 0, 0, 0],
      laneHeld: [0, 0, 0, 0], // count of active pointers holding each lane
      hitRing: [0, 0, 0, 0],
      feedback: null,      // { label, color, age, maxAge }
      comboPop: 0,
    };
  }

  // App state
  let screen = 'HOME'; // HOME | SONG_SELECT | COUNTDOWN | PLAYING | PAUSED | RESULTS
  let activeSongData = null;
  let players = { p1: createPlayerState(), p2: createPlayerState() };
  let lastResults = null;
  let countdownStep = 3;
  let countdownTimer = null;
  let rafId = null;
  let lastFrameTs = 0;

  // Pointer tracking (independent per pointerId across both players & lanes)
  const activePointers = new Map(); // pointerId -> { player: 'p1'|'p2', lane: 0..3 }

  // Visual particles & falling snow
  const snowflakes = [];
  const particles = [];

  // Cached layout geometry
  let canvas = null;
  let ctx = null;
  let uiLayer = null;
  let vpW = 390;
  let vpH = 844;
  let dpr = 1;
  let safeInsets = { top: 0, bottom: 0, left: 0, right: 0 };

  function readSafeInsets() {
    const probe = document.getElementById('safe-area-probe');
    if (!probe) {
      safeInsets = { top: 0, bottom: 0, left: 0, right: 0 };
      return;
    }
    const cs = window.getComputedStyle(probe);
    safeInsets = {
      top: parseFloat(cs.paddingTop) || 0,
      bottom: parseFloat(cs.paddingBottom) || 0,
      left: parseFloat(cs.paddingLeft) || 0,
      right: parseFloat(cs.paddingRight) || 0,
    };
  }

  function resizeCanvas() {
    if (!canvas || !ctx) return;
    readSafeInsets();
    vpW = window.innerWidth;
    vpH = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(vpW * dpr));
    canvas.height = Math.max(1, Math.floor(vpH * dpr));
    canvas.style.width = vpW + 'px';
    canvas.style.height = vpH + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function initSnow() {
    snowflakes.length = 0;
    const count = 42;
    for (let i = 0; i < count; i++) {
      snowflakes.push({
        x: Math.random(),
        y: Math.random(),
        r: 0.9 + Math.random() * 2.1,
        vy: 0.018 + Math.random() * 0.042,
        vx: (Math.random() - 0.5) * 0.014,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.14 + Math.random() * 0.32,
      });
    }
  }

  function spawnHitParticles(playerKey, lane, laneRect, colorHex, count) {
    const cx = laneRect.x + laneRect.w * 0.5;
    const cy = laneRect.hitY;
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI + Math.random() * Math.PI; // upward burst from hit line in player space
      const speed = 55 + Math.random() * 190;
      particles.push({
        playerKey,
        x: cx + (Math.random() - 0.5) * laneRect.w * 0.45,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r: 1.8 + Math.random() * 3.0,
        color: i % 3 === 0 ? '#ffffff' : colorHex,
        age: 0,
        life: 0.32 + Math.random() * 0.24,
      });
    }
  }

  // Shared geometry for one half-screen player board (in player-local coordinates)
  // x: [0 .. vpW], y: [0 .. halfH] where y = 0 is the center divider and y = halfH is the player's outer edge
  function getPlayfieldGeometry(playerKey) {
    const halfH = vpH * 0.5;
    const edgeInset = playerKey === 'p2'
      ? Math.max(20, safeInsets.top + 8)
      : Math.max(16, safeInsets.bottom + 8);
    const sidePad = Math.max(10, Math.max(safeInsets.left, safeInsets.right) + 6);
    const maxBoardW = Math.min(vpW - sidePad * 2, 460);
    const boardX = (vpW - maxBoardW) * 0.5;
    const laneW = maxBoardW / 4;
    const centerBarHalf = 15; // half of center progress strip height
    const hitOffsetFromEdge = edgeInset + Math.max(54, Math.min(76, halfH * 0.17));
    const hitY = halfH - hitOffsetFromEdge;
    const topY = centerBarHalf + 4;
    return {
      halfH,
      edgeInset,
      boardX,
      boardW: maxBoardW,
      laneW,
      topY,
      hitY,
      travelDist: Math.max(120, hitY - topY),
    };
  }

  function mapPointToPlayerLane(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const halfH = vpH * 0.5;
    const isP2 = y < halfH;
    const player = isP2 ? 'p2' : 'p1';
    const g = getPlayfieldGeometry(player);

    // Clamp slightly outside edges to outer lanes so thumb taps never miss
    let rawLane = Math.floor((x - g.boardX) / g.laneW);
    rawLane = Math.max(0, Math.min(3, rawLane));

    // Player 2 is rotated 180 degrees, so their left-to-right is right-to-left on screen
    const lane = isP2 ? 3 - rawLane : rawLane;
    return { player, lane };
  }

  function getAccuracy(p) {
    const total = p.notes.length;
    if (total === 0) return 0;
    const weighted = p.perfect * 1.0 + p.great * 0.75 + p.good * 0.5;
    return (weighted / total) * 100;
  }

  function triggerJudgment(playerKey, lane, judgment) {
    const p = players[playerKey];
    const g = getPlayfieldGeometry(playerKey);
    const laneRect = { x: g.boardX + lane * g.laneW, w: g.laneW, hitY: g.hitY };

    if (judgment === 'perfect') {
      p.score += 100;
      p.combo += 1;
      p.perfect += 1;
      p.comboPop = 1;
      p.hitRing[lane] = 1;
      p.feedback = { label: 'PERFECT', color: '#fbbf24', age: 0, maxAge: 0.48 };
      spawnHitParticles(playerKey, lane, laneRect, LANES[lane].hex, 14);
      window.NoelAudio.playHitFeedback('perfect');
    } else if (judgment === 'great') {
      p.score += 75;
      p.combo += 1;
      p.great += 1;
      p.comboPop = 0.8;
      p.hitRing[lane] = 0.85;
      p.feedback = { label: 'GREAT', color: '#22e58b', age: 0, maxAge: 0.44 };
      spawnHitParticles(playerKey, lane, laneRect, LANES[lane].hex, 9);
      window.NoelAudio.playHitFeedback('great');
    } else if (judgment === 'good') {
      p.score += 50;
      p.combo += 1;
      p.good += 1;
      p.comboPop = 0.5;
      p.hitRing[lane] = 0.6;
      p.feedback = { label: 'GOOD', color: '#38b6ff', age: 0, maxAge: 0.4 };
      spawnHitParticles(playerKey, lane, laneRect, LANES[lane].hex, 5);
      window.NoelAudio.playHitFeedback('good');
    } else {
      p.combo = 0;
      p.miss += 1;
      p.feedback = { label: 'MISS', color: '#ff3b5c', age: 0, maxAge: 0.42 };
      window.NoelAudio.playHitFeedback('miss');
    }

    if (p.combo > p.maxCombo) {
      p.maxCombo = p.combo;
    }
  }

  function judgeLaneTap(playerKey, lane) {
    if (screen !== 'PLAYING' || !activeSongData) return;
    const p = players[playerKey];
    p.laneFlash[lane] = 1;

    const songTime = window.NoelAudio.getSongTime();
    const w = activeSongData.windows;

    let bestNote = null;
    let bestAbs = Infinity;

    for (let i = 0; i < p.notes.length; i++) {
      const n = p.notes[i];
      if (n.judged || n.lane !== lane) continue;
      const diff = n.time - songTime;
      // Notes are sorted chronologically: break early once far in future
      if (diff > w.good + 0.05) break;
      const abs = Math.abs(diff);
      if (abs <= w.good && abs < bestAbs) {
        bestAbs = abs;
        bestNote = n;
      }
    }

    if (!bestNote) {
      // Empty tap gives subtle visual feedback without unfairly breaking combo on stray edge taps
      return;
    }

    bestNote.judged = true;
    if (bestAbs <= w.perfect) {
      triggerJudgment(playerKey, lane, 'perfect');
    } else if (bestAbs <= w.great) {
      triggerJudgment(playerKey, lane, 'great');
    } else {
      triggerJudgment(playerKey, lane, 'good');
    }
  }

  function processMissedNotes(songTime) {
    if (!activeSongData) return;
    const missCut = activeSongData.windows.good + 0.03;
    ['p1', 'p2'].forEach((playerKey) => {
      const p = players[playerKey];
      for (let i = 0; i < p.notes.length; i++) {
        const n = p.notes[i];
        if (n.judged) continue;
        if (n.time > songTime - missCut) break;
        n.judged = true;
        triggerJudgment(playerKey, n.lane, 'miss');
      }
    });
  }

  // Rendering helpers
  function drawSnow(dt, timeSec) {
    ctx.save();
    for (let i = 0; i < snowflakes.length; i++) {
      const s = snowflakes[i];
      s.y += s.vy * dt;
      s.x += (s.vx + Math.sin(timeSec * 0.7 + s.phase) * 0.006) * dt;
      if (s.y > 1.03) {
        s.y = -0.03;
        s.x = Math.random();
      }
      if (s.x < -0.03) s.x = 1.03;
      if (s.x > 1.03) s.x = -0.03;
      ctx.globalAlpha = s.alpha;
      ctx.fillStyle = '#e8f5ee';
      ctx.beginPath();
      ctx.arc(s.x * vpW, s.y * vpH, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawRoundedRect(x, y, w, h, r) {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function drawPlayerHalf(playerKey, songTime, dt, beatPulse) {
    const p = players[playerKey];
    const g = getPlayfieldGeometry(playerKey);
    const isP2 = playerKey === 'p2';
    const approach = activeSongData ? activeSongData.approachSec : 1.45;

    ctx.save();
    if (isP2) {
      ctx.translate(vpW, g.halfH);
      ctx.rotate(Math.PI);
    } else {
      ctx.translate(0, g.halfH);
    }

    // Lane tracks background
    for (let l = 0; l < 4; l++) {
      const lx = g.boardX + l * g.laneW;
      const lane = LANES[l];
      const held = p.laneHeld[l] > 0;

      // Subtle vertical tint fading toward hit line
      const grad = ctx.createLinearGradient(0, g.topY, 0, g.halfH);
      grad.addColorStop(0, `rgba(${lane.rgb}, 0.015)`);
      grad.addColorStop(0.7, `rgba(${lane.rgb}, ${held ? 0.14 : 0.04})`);
      grad.addColorStop(1, `rgba(${lane.rgb}, ${held ? 0.24 : 0.08})`);
      ctx.fillStyle = grad;
      ctx.fillRect(lx, g.topY, g.laneW, g.halfH - g.topY);

      // Tap flash beam
      if (p.laneFlash[l] > 0.01) {
        const fg = ctx.createLinearGradient(0, g.topY, 0, g.hitY + 18);
        fg.addColorStop(0, `rgba(${lane.rgb}, 0)`);
        fg.addColorStop(0.55, `rgba(${lane.rgb}, ${p.laneFlash[l] * 0.16})`);
        fg.addColorStop(1, `rgba(${lane.rgb}, ${p.laneFlash[l] * 0.42})`);
        ctx.fillStyle = fg;
        ctx.fillRect(lx + 1, g.topY, g.laneW - 2, g.hitY + 18 - g.topY);
      }

      // Crisp hairline lane divider
      ctx.strokeStyle = 'rgba(220, 240, 230, 0.09)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(lx + 0.5, g.topY);
      ctx.lineTo(lx + 0.5, g.halfH);
      ctx.stroke();
    }
    // Rightmost lane divider
    ctx.strokeStyle = 'rgba(220, 240, 230, 0.09)';
    ctx.beginPath();
    ctx.moveTo(g.boardX + g.boardW - 0.5, g.topY);
    ctx.lineTo(g.boardX + g.boardW - 0.5, g.halfH);
    ctx.stroke();

    // Subtle beat guide line pulsing gently across lanes
    const hitGlowAlpha = 0.24 + beatPulse * 0.22;
    ctx.strokeStyle = `rgba(255, 255, 255, ${hitGlowAlpha})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(g.boardX, g.hitY);
    ctx.lineTo(g.boardX + g.boardW, g.hitY);
    ctx.stroke();

    // Animated hit zone targets (large neon rings)
    for (let l = 0; l < 4; l++) {
      const cx = g.boardX + l * g.laneW + g.laneW * 0.5;
      const lane = LANES[l];
      const padW = Math.min(g.laneW - 12, 74);
      const padH = 22;
      const active = p.laneHeld[l] > 0 || p.laneFlash[l] > 0.25;

      // Hit ring pulse on successful tap
      if (p.hitRing[l] > 0.02) {
        const expand = (1 - p.hitRing[l]) * 26;
        ctx.save();
        ctx.strokeStyle = lane.hex;
        ctx.globalAlpha = p.hitRing[l] * 0.85;
        ctx.lineWidth = 2.5;
        drawRoundedRect(cx - padW * 0.5 - expand * 0.5, g.hitY - padH * 0.5 - expand * 0.4, padW + expand, padH + expand * 0.8, 12);
        ctx.stroke();
        ctx.restore();
      }

      // Main hit receptor bar
      ctx.save();
      drawRoundedRect(cx - padW * 0.5, g.hitY - padH * 0.5, padW, padH, 9);
      ctx.fillStyle = active ? `rgba(${lane.rgb}, 0.34)` : `rgba(${lane.rgb}, 0.1)`;
      ctx.fill();
      ctx.strokeStyle = active ? '#ffffff' : lane.hex;
      ctx.lineWidth = active ? 2.5 : 1.75;
      ctx.shadowColor = lane.hex;
      ctx.shadowBlur = active ? 16 : 6;
      ctx.stroke();
      ctx.restore();

      // Subtle touch strip below hit line for thumb comfort
      ctx.fillStyle = active ? `rgba(${lane.rgb}, 0.22)` : `rgba(${lane.rgb}, 0.05)`;
      drawRoundedRect(g.boardX + l * g.laneW + 5, g.hitY + padH * 0.5 + 8, g.laneW - 10, Math.max(24, g.halfH - (g.hitY + padH * 0.5 + 8) - g.edgeInset + 2), 10);
      ctx.fill();
    }

    // Falling white glowing notes synced strictly to AudioContext clock
    const noteH = 18;
    const noteW = Math.min(g.laneW - 14, 70);
    for (let i = 0; i < p.notes.length; i++) {
      const n = p.notes[i];
      if (n.judged) continue;
      const dtToHit = n.time - songTime;
      if (dtToHit > approach + 0.05) break;
      if (dtToHit < -0.26) continue;

      const progress = 1 - dtToHit / approach;
      const ny = g.topY + progress * g.travelDist;
      const lane = LANES[n.lane];
      const cx = g.boardX + n.lane * g.laneW + g.laneW * 0.5;
      const scaleX = 0.88 + Math.min(1, progress) * 0.12;
      const w = noteW * scaleX;

      ctx.save();
      // Subtle colored neon halo
      ctx.shadowColor = n.accent ? '#ffffff' : lane.hex;
      ctx.shadowBlur = n.accent ? 20 : 14;
      drawRoundedRect(cx - w * 0.5, ny - noteH * 0.5, w, noteH, 8);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      // Thin neon colored rim matching lane
      ctx.shadowBlur = 0;
      ctx.strokeStyle = lane.hex;
      ctx.lineWidth = n.accent ? 3 : 2.2;
      ctx.stroke();

      // Crisp inner highlight bar
      ctx.fillStyle = `rgba(${lane.rgb}, 0.25)`;
      drawRoundedRect(cx - w * 0.3, ny - 2.5, w * 0.6, 5, 2.5);
      ctx.fill();
      ctx.restore();
    }

    // Hit particles
    for (let i = 0; i < particles.length; i++) {
      const pt = particles[i];
      if (pt.playerKey !== playerKey) continue;
      const alpha = Math.max(0, 1 - pt.age / pt.life);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.shadowColor = pt.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r * alpha, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Score & Combo HUD (clean, large, tabular-numeral typography, unobtrusive near top-of-half)
    const hudY = g.topY + 26;
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.font = '700 22px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(String(p.score).padStart(5, '0'), g.boardX + 8, hudY);

    ctx.textAlign = 'left';
    ctx.font = '600 10px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillStyle = isP2 ? '#38b6ff' : '#fbbf24';
    ctx.fillText(isP2 ? 'PLAYER 2' : 'PLAYER 1', g.boardX + 8, hudY - 17);

    // Combo on right
    if (p.combo >= 2) {
      const pop = 1 + p.comboPop * 0.24;
      ctx.save();
      ctx.translate(g.boardX + g.boardW - 8, hudY);
      ctx.scale(pop, pop);
      ctx.textAlign = 'right';
      ctx.font = '800 22px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillStyle = p.combo >= 15 ? '#fbbf24' : '#22e58b';
      ctx.fillText(p.combo + 'x', 0, 0);
      ctx.font = '600 9px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
      ctx.fillText('COMBO', 0, -16);
      ctx.restore();
    } else {
      ctx.textAlign = 'right';
      ctx.font = '600 11px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillStyle = 'rgba(203, 213, 225, 0.55)';
      ctx.fillText(getAccuracy(p).toFixed(0) + '%', g.boardX + g.boardW - 8, hudY);
    }
    ctx.restore();

    // Floating judgment label above hit line
    if (p.feedback && p.feedback.age < p.feedback.maxAge) {
      const prog = p.feedback.age / p.feedback.maxAge;
      const alpha = prog < 0.7 ? 1 : 1 - (prog - 0.7) / 0.3;
      const lift = prog * 18;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 18px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillStyle = p.feedback.color;
      ctx.shadowColor = p.feedback.color;
      ctx.shadowBlur = 14;
      ctx.fillText(p.feedback.label, g.boardX + g.boardW * 0.5, g.hitY - 46 - lift);
      ctx.restore();
    }

    // Decay visual timers
    for (let l = 0; l < 4; l++) {
      p.laneFlash[l] = Math.max(0, p.laneFlash[l] - dt * 4.8);
      p.hitRing[l] = Math.max(0, p.hitRing[l] - dt * 3.4);
    }
    p.comboPop = Math.max(0, p.comboPop - dt * 5);
    if (p.feedback) {
      p.feedback.age += dt;
    }

    ctx.restore();
  }

  function renderFrame(ts) {
    if (!lastFrameTs) lastFrameTs = ts;
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastFrameTs) / 1000));
    lastFrameTs = ts;

    // Rich near-black evergreen backdrop with subtle radial depth
    const bgGrad = ctx.createRadialGradient(vpW * 0.5, vpH * 0.5, 40, vpW * 0.5, vpH * 0.5, Math.max(vpW, vpH) * 0.75);
    bgGrad.addColorStop(0, '#091d15');
    bgGrad.addColorStop(0.55, '#05110c');
    bgGrad.addColorStop(1, '#020604');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, vpW, vpH);

    // Subtle falling snow on all screens
    drawSnow(dt, ts * 0.001);

    if (screen === 'PLAYING' || screen === 'PAUSED') {
      const songTime = window.NoelAudio.getSongTime();

      // Update & expire particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.age += dt;
        if (pt.age >= pt.life) {
          particles.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.94;
        pt.vy *= 0.94;
      }

      if (screen === 'PLAYING' && activeSongData) {
        processMissedNotes(songTime);
      }

      // Compute beat pulse synced to music
      let beatPulse = 0;
      if (activeSongData) {
        const beatPos = (songTime - activeSongData.leadInSec) / activeSongData.secPerBeat;
        if (beatPos >= 0) {
          const frac = beatPos - Math.floor(beatPos);
          beatPulse = Math.max(0, 1 - frac * 2.8);
        }
      }

      drawPlayerHalf('p2', songTime, screen === 'PLAYING' ? dt : 0, beatPulse);
      drawPlayerHalf('p1', songTime, screen === 'PLAYING' ? dt : 0, beatPulse);

      // Update shared center progress bar
      if (activeSongData) {
        const pct = Math.max(0, Math.min(100, (songTime / activeSongData.durationSec) * 100));
        const fill = document.getElementById('song-progress-fill');
        if (fill) fill.style.width = pct.toFixed(2) + '%';

        if (screen === 'PLAYING' && songTime >= activeSongData.durationSec) {
          finishSong();
        }
      }
    }

    rafId = window.requestAnimationFrame(renderFrame);
  }

  // Screen rendering (DOM overlays)
  function renderVolumeInline() {
    const icon = prefs.muted || prefs.volume <= 0.001 ? ICONS.volOff : ICONS.volOn;
    return `
      <div class="flex items-center gap-2.5">
        <button type="button" data-action="toggle-mute" aria-label="${prefs.muted ? 'Unmute' : 'Mute'}"
          class="w-10 h-10 rounded-xl flex items-center justify-center text-slate-200 bg-white/5 hover:bg-white/10 active:scale-95 transition cursor-pointer shrink-0">
          ${icon}
        </button>
        <input type="range" min="0" max="100" step="1" value="${Math.round((prefs.muted ? 0 : prefs.volume) * 100)}"
          data-action="volume-slider" aria-label="Volume"
          class="w-24 accent-amber-400 cursor-pointer h-1.5" />
      </div>
    `;
  }

  function renderUI() {
    if (!uiLayer) return;

    if (screen === 'HOME') {
      uiLayer.className = 'fixed inset-0 z-10 flex flex-col pointer-events-auto';
      uiLayer.innerHTML = `
        <div class="flex-1 flex flex-col max-w-lg mx-auto w-full px-6 justify-between pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <div class="flex items-center justify-between h-12">
            <a href="../" class="inline-flex items-center gap-2 text-sm font-medium text-emerald-200/80 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 min-h-[44px]">
              ${ICONS.back}
              <span>Games</span>
            </a>
            <button type="button" data-action="toggle-mute" aria-label="${prefs.muted ? 'Unmute' : 'Mute'}"
              class="w-11 h-11 rounded-xl flex items-center justify-center text-slate-200 hover:text-amber-300 bg-white/5 hover:bg-white/10 transition cursor-pointer">
              ${prefs.muted ? ICONS.volOff : ICONS.volOn}
            </button>
          </div>

          <div class="my-auto text-center py-8">
            <div class="inline-flex items-center justify-center text-amber-400 mb-6" style="filter: drop-shadow(0 0 22px rgba(251,191,36,0.45));">
              ${ICONS.star}
            </div>
            <h1 class="text-5xl sm:text-6xl font-extrabold tracking-tight text-white mb-4" style="text-wrap:balance;">
              Noel Beat
            </h1>
            <p class="text-base text-emerald-100/70 max-w-xs mx-auto mb-10 leading-relaxed">
              Two-player Christmas rhythm duel on one phone. Sit face to face and tap to the carols.
            </p>

            <!-- Subtle 4-color neon motif echoing the 4 rhythm lanes -->
            <div class="flex items-center justify-center gap-3 mb-10" aria-hidden="true">
              <span class="w-8 h-1.5 rounded-full bg-[#ff3b5c] shadow-[0_0_12px_rgba(255,59,92,0.75)]"></span>
              <span class="w-8 h-1.5 rounded-full bg-[#22e58b] shadow-[0_0_12px_rgba(34,229,139,0.75)]"></span>
              <span class="w-8 h-1.5 rounded-full bg-[#38b6ff] shadow-[0_0_12px_rgba(56,182,255,0.75)]"></span>
              <span class="w-8 h-1.5 rounded-full bg-[#fbbf24] shadow-[0_0_12px_rgba(251,191,36,0.75)]"></span>
            </div>

            <button type="button" id="home-play-btn"
              class="w-full max-w-xs mx-auto py-4 px-8 rounded-2xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-[#040b08] font-extrabold text-lg tracking-tight shadow-[0_10px_32px_rgba(251,191,36,0.28)] transition cursor-pointer">
              Play
            </button>
          </div>

          <div class="text-center text-xs text-emerald-100/45 tracking-wide">
            6 traditional carols · Easy, Medium &amp; Hard · Offline ready
          </div>
        </div>
      `;
      document.getElementById('home-play-btn').addEventListener('click', () => {
        window.NoelAudio.unlock();
        screen = 'SONG_SELECT';
        renderUI();
      });
      return;
    }

    if (screen === 'SONG_SELECT') {
      uiLayer.className = 'fixed inset-0 z-10 flex flex-col pointer-events-auto';
      const diffs = ['easy', 'medium', 'hard'];
      const previewingId = window.NoelAudio.previewSongId;

      const songRows = window.NoelSongs.SONGS.map((song) => {
        const selected = song.id === prefs.songId;
        const est = window.NoelSongs.formatDuration(window.NoelSongs.estimateDurationSec(song, prefs.difficulty));
        const best = getBestScore(song.id, prefs.difficulty);
        const isPrev = previewingId === song.id;

        return `
          <div class="flex items-center gap-3 py-3.5 px-3 border-b border-emerald-200/10 transition-colors rounded-xl ${selected ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'}">
            <button type="button" data-select-song="${song.id}" class="flex-1 text-left min-w-0 cursor-pointer">
              <div class="flex items-center gap-2">
                <span class="text-[15px] font-bold truncate ${selected ? 'text-amber-300' : 'text-white'}">${escapeHtml(song.title)}</span>
              </div>
              <div class="text-xs text-emerald-100/55 mt-0.5 tabular-nums flex items-center gap-1.5 flex-wrap">
                <span>${escapeHtml(song.meta)}</span>
                <span aria-hidden="true">·</span>
                <span>${est}</span>
                ${best ? `<span aria-hidden="true">·</span><span class="text-amber-300/90">Best ${best.score}</span>` : ''}
              </div>
            </button>
            <button type="button" data-preview-song="${song.id}" aria-label="${isPrev ? 'Stop preview' : 'Preview ' + song.title}"
              class="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition cursor-pointer ${isPrev ? 'bg-[#ff3b5c] text-white' : 'bg-white/5 text-emerald-100/80 hover:bg-white/10'}">
              ${isPrev ? ICONS.stop : ICONS.play}
            </button>
          </div>
        `;
      }).join('');

      const activeSong = window.NoelSongs.SONGS.find((s) => s.id === prefs.songId) || window.NoelSongs.SONGS[0];

      uiLayer.innerHTML = `
        <div class="flex-1 flex flex-col max-w-lg mx-auto w-full px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.9rem,env(safe-area-inset-bottom))] overflow-hidden">
          <!-- Header -->
          <div class="flex items-center justify-between gap-3 h-12 shrink-0 mb-2">
            <button type="button" id="select-back-btn" class="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-200/80 hover:text-amber-300 transition-colors cursor-pointer min-h-[44px] shrink-0">
              ${ICONS.back}
              <span>Back</span>
            </button>
            ${renderVolumeInline()}
          </div>

          <h2 class="text-2xl font-extrabold text-white tracking-tight mb-3 px-1 shrink-0">Choose a Carol</h2>

          <!-- Difficulty segmented control -->
          <div class="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/[0.06] shrink-0 mb-3" role="tablist" aria-label="Difficulty">
            ${diffs.map((d) => {
              const active = prefs.difficulty === d;
              const label = window.NoelSongs.DIFFICULTY_CONFIG[d].label;
              const accent = d === 'easy' ? 'bg-[#22e58b] text-[#040b08]' : d === 'medium' ? 'bg-[#38b6ff] text-[#040b08]' : 'bg-[#ff3b5c] text-white';
              return `<button type="button" data-select-diff="${d}" class="py-2 rounded-lg text-sm font-bold transition cursor-pointer ${active ? accent : 'text-emerald-100/70 hover:text-white'}">${label}</button>`;
            }).join('')}
          </div>

          <!-- Scrollable song list -->
          <div class="flex-1 overflow-y-auto overscroll-contain touch-pan-y pr-0.5 min-h-0">
            ${songRows}
          </div>

          <!-- Pinned bottom start action -->
          <div class="pt-3 shrink-0">
            <button type="button" id="start-song-btn"
              class="w-full py-4 px-6 rounded-2xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-[#040b08] font-extrabold text-base tracking-tight shadow-[0_10px_28px_rgba(251,191,36,0.25)] transition cursor-pointer truncate">
              Play ${escapeHtml(activeSong.title)}
            </button>
          </div>
        </div>
      `;

      document.getElementById('select-back-btn').addEventListener('click', () => {
        window.NoelAudio.stopPreview();
        screen = 'HOME';
        renderUI();
      });
      document.querySelectorAll('[data-select-song]').forEach((btn) => {
        btn.addEventListener('click', () => {
          prefs.songId = btn.dataset.selectSong;
          savePrefs();
          renderUI();
        });
      });
      document.querySelectorAll('[data-select-diff]').forEach((btn) => {
        btn.addEventListener('click', () => {
          prefs.difficulty = btn.dataset.selectDiff;
          savePrefs();
          renderUI();
        });
      });
      document.querySelectorAll('[data-preview-song]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.previewSong;
          prefs.songId = id;
          savePrefs();
          if (window.NoelAudio.previewSongId === id) {
            window.NoelAudio.stopPreview();
            renderUI();
          } else {
            window.NoelAudio.playPreview(id, () => {
              if (screen === 'SONG_SELECT') renderUI();
            });
            renderUI();
          }
        });
      });
      document.getElementById('start-song-btn').addEventListener('click', beginCountdown);
      return;
    }

    if (screen === 'COUNTDOWN') {
      uiLayer.className = 'fixed inset-0 z-10 flex flex-col pointer-events-none';
      const label = countdownStep > 0 ? String(countdownStep) : 'GO';
      const songTitle = activeSongData ? activeSongData.song.title : '';
      uiLayer.innerHTML = `
        <div class="flex-1 flex flex-col">
          <div class="flex-1 flex flex-col items-center justify-center rotate-180 text-center px-6">
            <div class="text-xs font-bold tracking-[0.2em] text-[#38b6ff] mb-2">PLAYER 2</div>
            <div class="text-7xl font-black text-white tabular-nums" style="text-shadow: 0 0 28px rgba(251,191,36,0.55);">${label}</div>
            <div class="text-xs text-emerald-100/60 mt-3">${escapeHtml(songTitle)} · ${escapeHtml(window.NoelSongs.DIFFICULTY_CONFIG[prefs.difficulty].label)}</div>
          </div>
          <div class="h-px bg-emerald-200/15 w-full"></div>
          <div class="flex-1 flex flex-col items-center justify-center text-center px-6">
            <div class="text-xs font-bold tracking-[0.2em] text-amber-400 mb-2">PLAYER 1</div>
            <div class="text-7xl font-black text-white tabular-nums" style="text-shadow: 0 0 28px rgba(251,191,36,0.55);">${label}</div>
            <div class="text-xs text-emerald-100/60 mt-3">${escapeHtml(songTitle)} · ${escapeHtml(window.NoelSongs.DIFFICULTY_CONFIG[prefs.difficulty].label)}</div>
          </div>
        </div>
      `;
      return;
    }

    if (screen === 'PLAYING' || screen === 'PAUSED') {
      uiLayer.className = 'fixed inset-0 z-10 flex flex-col justify-center pointer-events-none';
      const pauseOverlay = screen === 'PAUSED'
        ? `
          <div class="fixed inset-0 z-30 bg-[#020604]/85 backdrop-blur-md flex items-center justify-center p-6 pointer-events-auto">
            <div class="w-full max-w-xs text-center space-y-5">
              <div>
                <h3 class="text-2xl font-extrabold text-white tracking-tight">Paused</h3>
                <p class="text-xs text-emerald-100/60 mt-1">${escapeHtml(activeSongData ? activeSongData.song.title : '')} · ${escapeHtml(window.NoelSongs.DIFFICULTY_CONFIG[prefs.difficulty].label)}</p>
              </div>
              <div class="flex justify-center">
                ${renderVolumeInline()}
              </div>
              <div class="space-y-2.5">
                <button type="button" id="pause-resume-btn" class="w-full py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#040b08] font-extrabold text-sm cursor-pointer transition">Resume</button>
                <button type="button" id="pause-restart-btn" class="w-full py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-sm cursor-pointer transition">Restart</button>
                <button type="button" id="pause-songs-btn" class="w-full py-3 rounded-xl bg-white/5 hover:bg-white/10 text-emerald-100/80 font-medium text-sm cursor-pointer transition">Song Select</button>
              </div>
            </div>
          </div>
        `
        : '';

      uiLayer.innerHTML = `
        <!-- Center progress track & pause trigger (never blocks lanes) -->
        <div class="relative w-full h-[30px] flex items-center justify-center bg-[#040b08]/95 border-y border-emerald-200/15 pointer-events-none">
          <div id="song-progress-fill" class="absolute left-0 top-0 bottom-0 bg-gradient-to-r from-[#ff3b5c] via-[#fbbf24] to-[#22e58b] opacity-85" style="width:0%"></div>
          <div class="relative flex items-center gap-3">
            <span class="text-[10px] font-bold tracking-wider text-white/85 drop-shadow rotate-180 hidden sm:inline">P2</span>
            <button type="button" id="hud-pause-btn" aria-label="Pause"
              class="pointer-events-auto h-6 px-3.5 rounded-full bg-[#040b08]/90 border border-white/25 text-white flex items-center gap-1.5 text-[10px] font-bold tracking-wide cursor-pointer active:scale-95 transition">
              ${ICONS.pause}
              <span>Pause</span>
            </button>
            <span class="text-[10px] font-bold tracking-wider text-white/85 drop-shadow hidden sm:inline">P1</span>
          </div>
        </div>
        ${pauseOverlay}
      `;

      const pauseBtn = document.getElementById('hud-pause-btn');
      if (pauseBtn) pauseBtn.addEventListener('click', togglePause);

      if (screen === 'PAUSED') {
        document.getElementById('pause-resume-btn').addEventListener('click', resumeGame);
        document.getElementById('pause-restart-btn').addEventListener('click', beginCountdown);
        document.getElementById('pause-songs-btn').addEventListener('click', () => {
          window.NoelAudio.stopAll();
          screen = 'SONG_SELECT';
          renderUI();
        });
      }
      return;
    }

    if (screen === 'RESULTS' && lastResults) {
      uiLayer.className = 'fixed inset-0 z-10 flex flex-col pointer-events-auto overflow-y-auto';
      const { p1, p2, winnerText, songTitle, diffLabel, newBestP1, newBestP2 } = lastResults;

      const statCard = (title, accentClass, stats, isWin, isNewBest) => `
        <div class="flex-1 rounded-2xl p-4 border ${isWin ? 'bg-white/[0.08] border-amber-400/50' : 'bg-white/[0.04] border-emerald-200/10'}">
          <div class="text-xs font-bold tracking-wider ${accentClass} mb-1">${title}${isWin ? ' · Winner' : ''}</div>
          <div class="text-3xl font-extrabold text-white tabular-nums">${stats.score.toLocaleString()}</div>
          ${isNewBest ? '<div class="text-[11px] font-semibold text-amber-300 mt-0.5">New best</div>' : '<div class="text-[11px] text-transparent mt-0.5 select-none">.</div>'}
          <div class="mt-3 pt-3 border-t border-white/10 space-y-1.5 text-xs tabular-nums">
            <div class="flex justify-between"><span class="text-emerald-100/60">Accuracy</span><span class="font-bold text-white">${stats.accuracy.toFixed(1)}%</span></div>
            <div class="flex justify-between"><span class="text-emerald-100/60">Max combo</span><span class="font-bold text-white">${stats.maxCombo}x</span></div>
            <div class="flex justify-between"><span class="text-amber-300">Perfect</span><span class="font-semibold text-white">${stats.perfect}</span></div>
            <div class="flex justify-between"><span class="text-[#22e58b]">Great</span><span class="font-semibold text-white">${stats.great}</span></div>
            <div class="flex justify-between"><span class="text-[#38b6ff]">Good</span><span class="font-semibold text-white">${stats.good}</span></div>
            <div class="flex justify-between"><span class="text-[#ff3b5c]">Miss</span><span class="font-semibold text-white">${stats.miss}</span></div>
          </div>
        </div>
      `;

      uiLayer.innerHTML = `
        <div class="flex-1 flex flex-col max-w-lg mx-auto w-full px-5 justify-between pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div class="text-center pt-4">
            <div class="inline-flex text-amber-400 mb-3" style="filter: drop-shadow(0 0 18px rgba(251,191,36,0.45));">
              ${ICONS.star}
            </div>
            <h2 class="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">${escapeHtml(winnerText)}</h2>
            <p class="text-xs text-emerald-100/60 mt-1.5">${escapeHtml(songTitle)} · ${escapeHtml(diffLabel)}</p>
          </div>

          <div class="flex gap-3 my-6">
            ${statCard('Player 2', 'text-[#38b6ff]', p2, winnerText === 'Player 2 Wins', newBestP2)}
            ${statCard('Player 1', 'text-amber-400', p1, winnerText === 'Player 1 Wins', newBestP1)}
          </div>

          <div class="space-y-2.5">
            <button type="button" id="results-rematch-btn"
              class="w-full py-4 rounded-2xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-[#040b08] font-extrabold text-base transition cursor-pointer shadow-[0_10px_28px_rgba(251,191,36,0.22)]">
              Rematch
            </button>
            <button type="button" id="results-songs-btn"
              class="w-full py-3.5 rounded-2xl bg-white/[0.07] hover:bg-white/[0.12] text-white font-semibold text-sm transition cursor-pointer">
              Choose Another Song
            </button>
          </div>
        </div>
      `;

      document.getElementById('results-rematch-btn').addEventListener('click', beginCountdown);
      document.getElementById('results-songs-btn').addEventListener('click', () => {
        screen = 'SONG_SELECT';
        renderUI();
      });
    }
  }

  // Game flow
  function clearCountdown() {
    if (countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
  }

  async function beginCountdown() {
    clearCountdown();
    window.NoelAudio.stopAll();
    await window.NoelAudio.unlock();
    window.NoelAudio.setVolume(prefs.volume);
    window.NoelAudio.setMuted(prefs.muted);

    activeSongData = window.NoelSongs.buildSongData(prefs.songId, prefs.difficulty);
    players.p1 = createPlayerState();
    players.p2 = createPlayerState();
    players.p1.notes = activeSongData.chartNotes.map((n) => ({ id: n.id, time: n.time, lane: n.lane, accent: n.accent, judged: false }));
    players.p2.notes = activeSongData.chartNotes.map((n) => ({ id: n.id, time: n.time, lane: n.lane, accent: n.accent, judged: false }));
    particles.length = 0;
    activePointers.clear();

    screen = 'COUNTDOWN';
    countdownStep = 3;
    renderUI();
    window.NoelAudio.playCountdownTick(false);

    countdownTimer = setInterval(() => {
      countdownStep -= 1;
      if (countdownStep > 0) {
        window.NoelAudio.playCountdownTick(false);
        renderUI();
      } else if (countdownStep === 0) {
        window.NoelAudio.playCountdownTick(true);
        renderUI();
      } else {
        clearCountdown();
        startPlaying();
      }
    }, 680);
  }

  function startPlaying() {
    screen = 'PLAYING';
    window.NoelAudio.startSong(activeSongData);
    renderUI();
  }

  function togglePause() {
    if (screen === 'PLAYING') {
      screen = 'PAUSED';
      activePointers.clear();
      players.p1.laneHeld = [0, 0, 0, 0];
      players.p2.laneHeld = [0, 0, 0, 0];
      window.NoelAudio.pauseSong();
      renderUI();
    } else if (screen === 'PAUSED') {
      resumeGame();
    }
  }

  function resumeGame() {
    if (screen !== 'PAUSED') return;
    screen = 'PLAYING';
    window.NoelAudio.resumeSong();
    renderUI();
  }

  function finishSong() {
    window.NoelAudio.stopSong();
    activePointers.clear();

    const p1Acc = getAccuracy(players.p1);
    const p2Acc = getAccuracy(players.p2);
    const newBestP1 = saveBestScore(activeSongData.song.id, activeSongData.difficulty.id, players.p1.score, p1Acc);
    const newBestP2 = saveBestScore(activeSongData.song.id, activeSongData.difficulty.id, players.p2.score, p2Acc);

    let winnerText = 'Tie Game';
    if (players.p1.score > players.p2.score) {
      winnerText = 'Player 1 Wins';
    } else if (players.p2.score > players.p1.score) {
      winnerText = 'Player 2 Wins';
    } else if (p1Acc > p2Acc) {
      winnerText = 'Player 1 Wins';
    } else if (p2Acc > p1Acc) {
      winnerText = 'Player 2 Wins';
    }

    lastResults = {
      songTitle: activeSongData.song.title,
      diffLabel: activeSongData.difficulty.label,
      winnerText,
      newBestP1,
      newBestP2,
      p1: {
        score: players.p1.score,
        accuracy: p1Acc,
        maxCombo: players.p1.maxCombo,
        perfect: players.p1.perfect,
        great: players.p1.great,
        good: players.p1.good,
        miss: players.p1.miss,
      },
      p2: {
        score: players.p2.score,
        accuracy: p2Acc,
        maxCombo: players.p2.maxCombo,
        perfect: players.p2.perfect,
        great: players.p2.great,
        good: players.p2.good,
        miss: players.p2.miss,
      },
    };

    screen = 'RESULTS';
    renderUI();
  }

  // Pointer & iPhone multi-touch event wiring
  function releasePointer(pointerId) {
    const info = activePointers.get(pointerId);
    if (!info) return;
    activePointers.delete(pointerId);
    const p = players[info.player];
    if (p && p.laneHeld[info.lane] > 0) {
      p.laneHeld[info.lane] -= 1;
    }
  }

  function bindEvents() {
    window.addEventListener('resize', resizeCanvas);
    window.addEventListener('orientationchange', () => setTimeout(resizeCanvas, 80));

    // Prevent iOS Safari zoom, scrolling, and long-press callouts on gameplay canvas
    function stopTouchDefault(e) {
      if (screen === 'PLAYING' || screen === 'COUNTDOWN') {
        e.preventDefault();
      }
    }
    canvas.addEventListener('touchstart', stopTouchDefault, { passive: false });
    canvas.addEventListener('touchmove', stopTouchDefault, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('gesturestart', (e) => {
      if (screen === 'PLAYING' || screen === 'COUNTDOWN') e.preventDefault();
    });
    document.addEventListener('selectstart', (e) => {
      if (screen === 'PLAYING' || screen === 'COUNTDOWN') e.preventDefault();
    });

    // Multi-touch Pointer Events API (independent pointerId per finger!)
    canvas.addEventListener('pointerdown', (e) => {
      if (screen !== 'PLAYING') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();

      try {
        canvas.setPointerCapture(e.pointerId);
      } catch (_err) {
        // Safe fallback on browsers without capture
      }

      const { player, lane } = mapPointToPlayerLane(e.clientX, e.clientY);
      activePointers.set(e.pointerId, { player, lane });
      players[player].laneHeld[lane] += 1;
      judgeLaneTap(player, lane);
    });

    function onPointerEnd(e) {
      releasePointer(e.pointerId);
    }

    canvas.addEventListener('pointerup', onPointerEnd);
    canvas.addEventListener('pointercancel', onPointerEnd);
    window.addEventListener('pointerup', onPointerEnd);
    window.addEventListener('pointercancel', onPointerEnd);

    // Volume & mute delegation across UI screens
    uiLayer.addEventListener('click', (e) => {
      const muteBtn = e.target.closest('[data-action="toggle-mute"]');
      if (muteBtn) {
        prefs.muted = !prefs.muted;
        window.NoelAudio.setMuted(prefs.muted);
        savePrefs();
        renderUI();
      }
    });

    uiLayer.addEventListener('input', (e) => {
      const slider = e.target.closest('[data-action="volume-slider"]');
      if (slider) {
        const val = Math.max(0, Math.min(1, Number(slider.value) / 100));
        prefs.volume = val;
        prefs.muted = val <= 0.001;
        window.NoelAudio.setVolume(val);
        window.NoelAudio.setMuted(prefs.muted);
        savePrefs();
      }
    });

    // Optional desktop keyboard support (P1: D F J K, P2: Q W E R, Space/Esc: Pause)
    const p1Keys = { d: 0, f: 1, j: 2, k: 3 };
    const p2Keys = { q: 0, w: 1, e: 2, r: 3 };
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.key === 'Escape' && (screen === 'PLAYING' || screen === 'PAUSED')) {
        togglePause();
        return;
      }
      if (screen !== 'PLAYING') return;
      const k = e.key.toLowerCase();
      if (k in p1Keys) {
        const lane = p1Keys[k];
        players.p1.laneHeld[lane] += 1;
        judgeLaneTap('p1', lane);
      } else if (k in p2Keys) {
        const lane = p2Keys[k];
        players.p2.laneHeld[lane] += 1;
        judgeLaneTap('p2', lane);
      }
    });
    window.addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      if (k in p1Keys && players.p1.laneHeld[p1Keys[k]] > 0) {
        players.p1.laneHeld[p1Keys[k]] -= 1;
      } else if (k in p2Keys && players.p2.laneHeld[p2Keys[k]] > 0) {
        players.p2.laneHeld[p2Keys[k]] -= 1;
      }
    });

    // Auto-pause cleanly when tab hidden or phone locked so audio & notes never drift
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && screen === 'PLAYING') {
        togglePause();
      }
    });
    window.addEventListener('pagehide', () => {
      if (screen === 'PLAYING') {
        togglePause();
      }
      window.NoelAudio.stopPreview();
    });
  }

  function init() {
    canvas = document.getElementById('game-canvas');
    ctx = canvas.getContext('2d');
    uiLayer = document.getElementById('ui-layer');

    window.NoelAudio.setVolume(prefs.volume);
    window.NoelAudio.setMuted(prefs.muted);

    initSnow();
    resizeCanvas();
    bindEvents();
    renderUI();
    rafId = window.requestAnimationFrame(renderFrame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
