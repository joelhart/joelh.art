(function (global) {
  'use strict';

  const NOTE_INDEX = {
    C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5,
    'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11,
  };

  function noteToMidi(name) {
    if (!name || name === 'R') return null;
    const match = /^([A-G][#b]?)(-?\d)$/.exec(name);
    if (!match) return null;
    const semitone = NOTE_INDEX[match[1]];
    const octave = Number(match[2]);
    return (octave + 1) * 12 + semitone;
  }

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function noteToFreq(name) {
    const midi = noteToMidi(name);
    return midi === null ? null : midiToFreq(midi);
  }

  const DIFFICULTY_CONFIG = {
    easy: {
      id: 'easy',
      label: 'Easy',
      approachSec: 1.9,
      perfect: 0.095,
      great: 0.165,
      good: 0.23,
      minGapBeats: 1.0,
      allowChords: false,
      extraPulse: false,
    },
    medium: {
      id: 'medium',
      label: 'Medium',
      approachSec: 1.45,
      perfect: 0.068,
      great: 0.125,
      good: 0.185,
      minGapBeats: 0.5,
      allowChords: false,
      extraPulse: true,
    },
    hard: {
      id: 'hard',
      label: 'Hard',
      approachSec: 1.15,
      perfect: 0.05,
      great: 0.095,
      good: 0.145,
      minGapBeats: 0.25,
      allowChords: true,
      extraPulse: true,
    },
  };

  // Helper to expand sequential notes: [note, dur] -> [beat, note, dur]
  function seq(startBeat, items) {
    let beat = startBeat;
    const out = [];
    for (let i = 0; i < items.length; i++) {
      const [note, dur] = items[i];
      if (note && note !== 'R') {
        out.push([Number(beat.toFixed(4)), note, dur]);
      }
      beat += dur;
    }
    return out;
  }

  // Helper for simple alternating bass/chord patterns per measure
  function bassBars(startBeat, barBeats, bars) {
    const out = [];
    let b = startBeat;
    for (let i = 0; i < bars.length; i++) {
      const spec = bars[i];
      if (Array.isArray(spec)) {
        // array of [note, offset, dur]
        for (let j = 0; j < spec.length; j++) {
          out.push([Number((b + spec[j][1]).toFixed(4)), spec[j][0], spec[j][2]]);
        }
      } else {
        out.push([Number(b.toFixed(4)), spec, barBeats * 0.9]);
      }
      b += barBeats;
    }
    return out;
  }

  // 1. Jingle Bells (G major, 4/4) — Verse + Chorus + Chorus
  function createJingleBells() {
    const melody = seq(0, [
      // Verse: Dashing through the snow...
      ['D4', 0.5], ['B4', 0.5], ['A4', 0.5], ['G4', 0.5], ['D4', 1.5], ['D4', 0.5],
      ['D4', 0.5], ['B4', 0.5], ['A4', 0.5], ['G4', 0.5], ['E4', 2],
      ['E4', 0.5], ['C5', 0.5], ['B4', 0.5], ['A4', 0.5], ['F#4', 2],
      ['D5', 0.5], ['D5', 0.5], ['C5', 0.5], ['A4', 0.5], ['B4', 2],
      ['D4', 0.5], ['B4', 0.5], ['A4', 0.5], ['G4', 0.5], ['D4', 2],
      ['D4', 0.5], ['B4', 0.5], ['A4', 0.5], ['G4', 0.5], ['E4', 1.5], ['E4', 0.5],
      ['E4', 0.5], ['C5', 0.5], ['B4', 0.5], ['A4', 0.5], ['D5', 0.5], ['D5', 0.5], ['D5', 0.5], ['D5', 0.5],
      ['E5', 0.5], ['D5', 0.5], ['C5', 0.5], ['A4', 0.5], ['G4', 1.5], ['R', 0.5],
      // Chorus: Jingle bells...
      ['B4', 0.5], ['B4', 0.5], ['B4', 1], ['B4', 0.5], ['B4', 0.5], ['B4', 1],
      ['B4', 0.5], ['D5', 0.5], ['G4', 0.75], ['A4', 0.25], ['B4', 2],
      ['C5', 0.5], ['C5', 0.5], ['C5', 0.75], ['C5', 0.25], ['C5', 0.5], ['B4', 0.5], ['B4', 0.5], ['B4', 0.25], ['B4', 0.25],
      ['B4', 0.5], ['A4', 0.5], ['A4', 0.5], ['B4', 0.5], ['A4', 1], ['D5', 1],
      ['B4', 0.5], ['B4', 0.5], ['B4', 1], ['B4', 0.5], ['B4', 0.5], ['B4', 1],
      ['B4', 0.5], ['D5', 0.5], ['G4', 0.75], ['A4', 0.25], ['B4', 2],
      ['C5', 0.5], ['C5', 0.5], ['C5', 0.75], ['C5', 0.25], ['C5', 0.5], ['B4', 0.5], ['B4', 0.5], ['B4', 0.5],
      ['D5', 0.5], ['D5', 0.5], ['C5', 0.5], ['A4', 0.5], ['G4', 2],
    ]);

    const bass = bassBars(0, 4, [
      [['G2', 0, 1.5], ['D3', 2, 1.5]],
      [['G2', 0, 1.5], ['C3', 2, 1.5]],
      [['C3', 0, 1.5], ['D3', 2, 1.5]],
      [['D3', 0, 1.5], ['G2', 2, 1.5]],
      [['G2', 0, 1.5], ['D3', 2, 1.5]],
      [['G2', 0, 1.5], ['C3', 2, 1.5]],
      [['C3', 0, 1.5], ['D3', 2, 1.5]],
      [['D3', 0, 1.5], ['G2', 2, 1.5]],
      [['G2', 0, 1.5], ['B2', 2, 1.5]],
      [['G2', 0, 1.5], ['D3', 2, 1.5]],
      [['C3', 0, 1.5], ['G2', 2, 1.5]],
      [['D3', 0, 1.5], ['A2', 2, 1.5]],
      [['G2', 0, 1.5], ['B2', 2, 1.5]],
      [['G2', 0, 1.5], ['D3', 2, 1.5]],
      [['C3', 0, 1.5], ['G2', 2, 1.5]],
      [['D3', 0, 1.5], ['G2', 2, 1.8]],
    ]);

    return {
      id: 'jingle-bells',
      title: 'Jingle Bells',
      meta: '4/4 · Sleigh Bounce',
      key: 'G Major',
      beatsPerBar: 4,
      bpm: { easy: 92, medium: 112, hard: 128 },
      previewStartBeat: 32,
      previewBeats: 16,
      totalBeats: 64,
      melody,
      bass,
      style: 'sleigh',
    };
  }

  // 2. Deck the Halls (F major, 4/4)
  function createDeckTheHalls() {
    const melody = seq(0, [
      // Verse A
      ['C5', 0.75], ['Bb4', 0.25], ['A4', 0.5], ['G4', 0.5], ['F4', 0.5], ['G4', 0.5], ['A4', 0.5], ['F4', 0.5],
      ['G4', 0.25], ['A4', 0.25], ['Bb4', 0.25], ['G4', 0.25], ['A4', 0.75], ['G4', 0.25], ['F4', 0.5], ['E4', 0.5], ['F4', 1],
      // Verse A'
      ['C5', 0.75], ['Bb4', 0.25], ['A4', 0.5], ['G4', 0.5], ['F4', 0.5], ['G4', 0.5], ['A4', 0.5], ['F4', 0.5],
      ['G4', 0.25], ['A4', 0.25], ['Bb4', 0.25], ['G4', 0.25], ['A4', 0.75], ['G4', 0.25], ['F4', 0.5], ['E4', 0.5], ['F4', 1],
      // Bridge: Don we now...
      ['G4', 0.75], ['A4', 0.25], ['Bb4', 0.5], ['G4', 0.5], ['A4', 0.75], ['Bb4', 0.25], ['C5', 0.5], ['G4', 0.5],
      ['A4', 0.25], ['B4', 0.25], ['C5', 0.5], ['D5', 0.25], ['E5', 0.25], ['F5', 0.5], ['E5', 0.5], ['D5', 0.5], ['C5', 1],
      // Verse A finale
      ['C5', 0.75], ['Bb4', 0.25], ['A4', 0.5], ['G4', 0.5], ['F4', 0.5], ['G4', 0.5], ['A4', 0.5], ['F4', 0.5],
      ['D5', 0.25], ['D5', 0.25], ['D5', 0.25], ['D5', 0.25], ['C5', 0.75], ['Bb4', 0.25], ['A4', 0.5], ['G4', 0.5], ['F4', 1],
      // Second pass energetic repeat of chorus/bridge tag
      ['C5', 0.75], ['Bb4', 0.25], ['A4', 0.5], ['G4', 0.5], ['F4', 0.5], ['G4', 0.5], ['A4', 0.5], ['F4', 0.5],
      ['G4', 0.25], ['A4', 0.25], ['Bb4', 0.25], ['G4', 0.25], ['A4', 0.75], ['G4', 0.25], ['F4', 0.5], ['E4', 0.5], ['F4', 1],
      ['G4', 0.75], ['A4', 0.25], ['Bb4', 0.5], ['G4', 0.5], ['A4', 0.75], ['Bb4', 0.25], ['C5', 0.5], ['G4', 0.5],
      ['D5', 0.5], ['D5', 0.5], ['E5', 0.5], ['F5', 0.5], ['C5', 0.5], ['A4', 0.5], ['G4', 0.5], ['F4', 1.5],
    ]);

    const bass = bassBars(0, 4, [
      [['F2', 0, 1.5], ['C3', 2, 1.5]],
      [['Bb2', 0, 1.5], ['C3', 2, 1.5]],
      [['F2', 0, 1.5], ['C3', 2, 1.5]],
      [['Bb2', 0, 1.5], ['F2', 2, 1.5]],
      [['C3', 0, 1.5], ['G2', 2, 1.5]],
      [['F2', 0, 1.5], ['C3', 2, 1.5]],
      [['F2', 0, 1.5], ['A2', 2, 1.5]],
      [['Bb2', 0, 1.5], ['F2', 2, 1.5]],
      [['F2', 0, 1.5], ['C3', 2, 1.5]],
      [['Bb2', 0, 1.5], ['F2', 2, 1.5]],
      [['C3', 0, 1.5], ['G2', 2, 1.5]],
      [['Bb2', 0, 1.5], ['F2', 2, 1.8]],
    ]);

    return {
      id: 'deck-the-halls',
      title: 'Deck the Halls',
      meta: '4/4 · Festive March',
      key: 'F Major',
      beatsPerBar: 4,
      bpm: { easy: 86, medium: 106, hard: 124 },
      previewStartBeat: 0,
      previewBeats: 16,
      totalBeats: 48,
      melody,
      bass,
      style: 'march',
    };
  }

  // 3. We Wish You a Merry Christmas (G major, 3/4)
  function createWeWishYou() {
    const melody = seq(0, [
      // Pickup bar starts on beat 2 so total is clean 3/4 phrasing
      ['R', 2], ['D4', 1],
      ['G4', 1], ['G4', 0.5], ['A4', 0.5], ['G4', 0.5], ['F#4', 0.5],
      ['E4', 1], ['E4', 1], ['E4', 1],
      ['A4', 1], ['A4', 0.5], ['B4', 0.5], ['A4', 0.5], ['G4', 0.5],
      ['F#4', 1], ['D4', 1], ['D4', 1],
      ['B4', 1], ['B4', 0.5], ['C5', 0.5], ['B4', 0.5], ['A4', 0.5],
      ['G4', 1], ['E4', 1], ['D4', 0.5], ['D4', 0.5],
      ['E4', 1], ['A4', 1], ['F#4', 1],
      ['G4', 2], ['D4', 1],
      // Good tidings we bring...
      ['G4', 1], ['G4', 1], ['G4', 1],
      ['F#4', 2], ['F#4', 1],
      ['G4', 1], ['F#4', 1], ['E4', 1],
      ['D4', 2], ['A4', 1],
      ['B4', 1], ['A4', 1], ['G4', 1],
      ['D5', 1], ['D4', 1], ['D4', 0.5], ['D4', 0.5],
      ['E4', 1], ['A4', 1], ['F#4', 1],
      ['G4', 2], ['D4', 1],
      // Finale refrain
      ['G4', 1], ['G4', 0.5], ['A4', 0.5], ['G4', 0.5], ['F#4', 0.5],
      ['E4', 1], ['E4', 1], ['E4', 1],
      ['A4', 1], ['A4', 0.5], ['B4', 0.5], ['A4', 0.5], ['G4', 0.5],
      ['F#4', 1], ['D4', 1], ['D4', 1],
      ['B4', 1], ['B4', 0.5], ['C5', 0.5], ['B4', 0.5], ['A4', 0.5],
      ['G4', 1], ['E4', 1], ['D4', 0.5], ['D4', 0.5],
      ['E4', 1], ['A4', 1], ['F#4', 1],
      ['G4', 3],
    ]);

    const bass = bassBars(3, 3, [
      [['G2', 0, 2.5]],
      [['C3', 0, 2.5]],
      [['A2', 0, 2.5]],
      [['D3', 0, 2.5]],
      [['B2', 0, 2.5]],
      [['E2', 0, 2.5]],
      [['C3', 0, 1.5], ['D3', 1.5, 1.2]],
      [['G2', 0, 2.5]],
      [['G2', 0, 2.5]],
      [['D3', 0, 2.5]],
      [['E2', 0, 1.5], ['A2', 1.5, 1.2]],
      [['D3', 0, 2.5]],
      [['G2', 0, 2.5]],
      [['B2', 0, 2.5]],
      [['C3', 0, 1.5], ['D3', 1.5, 1.2]],
      [['G2', 0, 2.5]],
      [['G2', 0, 2.5]],
      [['C3', 0, 2.5]],
      [['A2', 0, 2.5]],
      [['D3', 0, 2.5]],
      [['B2', 0, 2.5]],
      [['E2', 0, 2.5]],
      [['C3', 0, 1.5], ['D3', 1.5, 1.2]],
      [['G2', 0, 2.8]],
    ]);

    return {
      id: 'we-wish-you',
      title: 'We Wish You a Merry Christmas',
      meta: '3/4 · Holiday Waltz',
      key: 'G Major',
      beatsPerBar: 3,
      bpm: { easy: 108, medium: 128, hard: 146 },
      previewStartBeat: 2,
      previewBeats: 16,
      totalBeats: 75,
      melody,
      bass,
      style: 'waltz',
    };
  }

  // 4. Silent Night (C major, 3/4)
  function createSilentNight() {
    const melody = seq(0, [
      // Silent night, holy night
      ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3],
      ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3],
      // All is calm, all is bright
      ['D5', 2], ['D5', 1], ['B4', 3],
      ['C5', 2], ['C5', 1], ['G4', 3],
      // Round yon virgin...
      ['A4', 2], ['A4', 1], ['C5', 1.5], ['B4', 0.5], ['A4', 1],
      ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3],
      ['A4', 2], ['A4', 1], ['C5', 1.5], ['B4', 0.5], ['A4', 1],
      ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3],
      // Heavenly peace
      ['D5', 2], ['D5', 1], ['F5', 1.5], ['D5', 0.5], ['B4', 1],
      ['C5', 3], ['E5', 3],
      ['C5', 1.5], ['G4', 0.5], ['E4', 1], ['G4', 1.5], ['F4', 0.5], ['D4', 1],
      ['C4', 3], ['C4', 3],
    ]);

    const bass = bassBars(0, 3, [
      'C3', 'C3', 'C3', 'C3',
      'G2', 'G2', 'C3', 'C3',
      'F2', 'F2', 'C3', 'C3',
      'F2', 'F2', 'C3', 'C3',
      'G2', 'G2', 'C3', 'C3',
      'C3', 'G2', 'C3', 'C3',
    ]);

    return {
      id: 'silent-night',
      title: 'Silent Night',
      meta: '3/4 · Music Box',
      key: 'C Major',
      beatsPerBar: 3,
      bpm: { easy: 78, medium: 94, hard: 112 },
      previewStartBeat: 0,
      previewBeats: 18,
      totalBeats: 72,
      melody,
      bass,
      style: 'musicbox',
    };
  }

  // 5. Joy to the World (D major, 4/4)
  function createJoyToTheWorld() {
    const melody = seq(0, [
      // Joy to the world, the Lord is come
      ['D5', 1.5], ['C#5', 0.75], ['B4', 0.25], ['A4', 1.5],
      ['G4', 0.5], ['F#4', 1], ['E4', 1], ['D4', 1.5],
      ['A4', 0.5], ['B4', 1.5], ['B4', 0.5], ['C#5', 1.5], ['C#5', 0.5], ['D5', 2],
      // Repeat & fanfare
      ['R', 0.5], ['D5', 0.5], ['D5', 0.5], ['C#5', 0.5], ['B4', 0.5], ['A4', 0.5], ['A4', 0.75], ['G4', 0.25], ['F#4', 0.5],
      ['D5', 0.5], ['D5', 0.5], ['C#5', 0.5], ['B4', 0.5], ['A4', 0.5], ['A4', 0.75], ['G4', 0.25], ['F#4', 0.5],
      ['F#4', 0.5], ['F#4', 0.5], ['F#4', 0.5], ['F#4', 0.5], ['F#4', 0.25], ['G4', 0.25], ['A4', 1.5],
      ['G4', 0.25], ['F#4', 0.25], ['E4', 0.5], ['E4', 0.5], ['E4', 0.5], ['E4', 0.25], ['F#4', 0.25], ['G4', 1.5],
      ['F#4', 0.25], ['E4', 0.25], ['D4', 0.5], ['D5', 1], ['B4', 0.75], ['A4', 0.25], ['G4', 0.5], ['F#4', 0.5],
      ['G4', 0.5], ['F#4', 0.5], ['E4', 1], ['D4', 2],
      // Grand reprise
      ['D5', 1.5], ['C#5', 0.75], ['B4', 0.25], ['A4', 1.5],
      ['G4', 0.5], ['F#4', 1], ['E4', 1], ['D4', 1.5],
      ['A4', 0.5], ['B4', 1.5], ['B4', 0.5], ['C#5', 1.5], ['C#5', 0.5], ['D5', 2],
    ]);

    const bass = bassBars(0, 4, [
      [['D3', 0, 1.5], ['A2', 2, 1.5]],
      [['G2', 0, 1.5], ['A2', 2, 1.5]],
      [['D3', 0, 1.5], ['G2', 2, 1.5]],
      [['A2', 0, 1.5], ['D3', 2, 1.5]],
      [['D3', 0, 1.5], ['F#2', 2, 1.5]],
      [['G2', 0, 1.5], ['D3', 2, 1.5]],
      [['D3', 0, 1.5], ['A2', 2, 1.5]],
      [['A2', 0, 1.5], ['D3', 2, 1.5]],
      [['G2', 0, 1.5], ['A2', 2, 1.5]],
      [['D3', 0, 1.5], ['A2', 2, 1.5]],
      [['G2', 0, 1.5], ['A2', 2, 1.5]],
      [['D3', 0, 1.5], ['D2', 2, 1.8]],
    ]);

    return {
      id: 'joy-to-the-world',
      title: 'Joy to the World',
      meta: '4/4 · Fanfare Chime',
      key: 'D Major',
      beatsPerBar: 4,
      bpm: { easy: 86, medium: 104, hard: 122 },
      previewStartBeat: 0,
      previewBeats: 16,
      totalBeats: 48,
      melody,
      bass,
      style: 'fanfare',
    };
  }

  // 6. O Christmas Tree (F major, 3/4)
  function createOChristmasTree() {
    const melody = seq(0, [
      ['R', 2], ['C4', 1],
      // O Christmas tree, O Christmas tree
      ['F4', 0.75], ['F4', 0.25], ['F4', 1], ['G4', 1],
      ['A4', 0.75], ['A4', 0.25], ['A4', 1.5], ['A4', 0.5],
      ['G4', 0.5], ['A4', 0.5], ['Bb4', 1], ['E4', 1],
      ['G4', 1], ['F4', 1], ['C4', 1],
      // Second phrase
      ['F4', 0.75], ['F4', 0.25], ['F4', 1], ['G4', 1],
      ['A4', 0.75], ['A4', 0.25], ['A4', 1.5], ['A4', 0.5],
      ['G4', 0.5], ['A4', 0.5], ['Bb4', 1], ['E4', 1],
      ['G4', 1], ['F4', 1], ['C5', 0.5], ['C5', 0.5],
      // Bridge: Not only green when summer's here...
      ['A4', 0.5], ['D5', 1.5], ['C5', 0.5], ['C5', 0.5],
      ['Bb4', 0.5], ['Bb4', 1.5], ['Bb4', 0.5], ['Bb4', 0.5],
      ['G4', 0.5], ['C5', 1.5], ['Bb4', 0.5], ['Bb4', 0.5],
      ['A4', 0.5], ['A4', 1.5], ['C4', 1],
      // Return: O Christmas tree...
      ['F4', 0.75], ['F4', 0.25], ['F4', 1], ['G4', 1],
      ['A4', 0.75], ['A4', 0.25], ['A4', 1.5], ['A4', 0.5],
      ['G4', 0.5], ['A4', 0.5], ['Bb4', 1], ['E4', 1],
      ['G4', 1], ['F4', 2],
    ]);

    const bass = bassBars(3, 3, [
      'F2', 'F2', 'C3', 'F2',
      'F2', 'F2', 'C3', 'F2',
      'D3', 'Bb2', 'C3', 'F2',
      'F2', 'F2', 'C3', 'F2',
    ]);

    return {
      id: 'o-christmas-tree',
      title: 'O Christmas Tree',
      meta: '3/4 · Classic Chime',
      key: 'F Major',
      beatsPerBar: 3,
      bpm: { easy: 88, medium: 108, hard: 126 },
      previewStartBeat: 2,
      previewBeats: 16,
      totalBeats: 51,
      melody,
      bass,
      style: 'waltz',
    };
  }

  const SONGS = [
    createJingleBells(),
    createDeckTheHalls(),
    createWeWishYou(),
    createSilentNight(),
    createJoyToTheWorld(),
    createOChristmasTree(),
  ];

  // Deterministic pseudo-random helper so both players always get identical patterns
  function mapNoteToLane(midi, prevLane, prevMidi, index) {
    if (prevMidi === null) {
      return Math.max(0, Math.min(3, index % 4));
    }
    const diff = midi - prevMidi;
    if (diff >= 5) return Math.min(3, prevLane + 2);
    if (diff > 0) return prevLane < 3 ? prevLane + 1 : 2;
    if (diff <= -5) return Math.max(0, prevLane - 2);
    if (diff < 0) return prevLane > 0 ? prevLane - 1 : 1;
    // Same pitch: gently alternate lane so repeated notes feel dynamic
    return (prevLane + 1) % 4;
  }

  function buildSongData(songId, difficultyId) {
    const song = SONGS.find((s) => s.id === songId) || SONGS[0];
    const diff = DIFFICULTY_CONFIG[difficultyId] || DIFFICULTY_CONFIG.medium;
    const bpm = song.bpm[diff.id];
    const secPerBeat = 60 / bpm;
    const leadInSec = diff.approachSec + 0.35; // Guarantees every opening note glides cleanly from top
    const tailSec = 1.6;

    const melodyEvents = song.melody.map(([beat, note, dur]) => ({
      time: leadInSec + beat * secPerBeat,
      freq: noteToFreq(note),
      midi: noteToMidi(note),
      dur: Math.max(0.08, dur * secPerBeat),
      beat,
    })).filter((e) => e.freq !== null);

    const bassEvents = song.bass.map(([beat, note, dur]) => ({
      time: leadInSec + beat * secPerBeat,
      freq: noteToFreq(note),
      dur: Math.max(0.14, dur * secPerBeat),
      beat,
    })).filter((e) => e.freq !== null);

    // Build musical percussion events aligned strictly to beat grid
    const percEvents = [];
    const totalBeats = song.totalBeats;
    for (let b = 0; b < totalBeats; b++) {
      const inBar = b % song.beatsPerBar;
      const t = leadInSec + b * secPerBeat;
      if (inBar === 0) {
        percEvents.push({ time: t, type: song.style === 'musicbox' ? 'chime-soft' : 'kick' });
      } else if (song.style === 'sleigh' || song.style === 'march' || song.style === 'fanfare') {
        if (inBar === 2) {
          percEvents.push({ time: t, type: 'sleigh' });
        } else {
          percEvents.push({ time: t, type: 'shaker' });
        }
      } else if (song.style === 'waltz' && inBar === 2) {
        percEvents.push({ time: t, type: 'shaker' });
      }
      if (song.style === 'sleigh' && b < totalBeats - 1) {
        percEvents.push({ time: t + secPerBeat * 0.5, type: 'shaker-soft' });
      }
    }

    // Build synchronized timestamped note chart from melody events
    const chartNotes = [];
    let lastAcceptedBeat = -999;
    let prevLane = 1;
    let prevMidi = null;
    let noteId = 1;

    for (let i = 0; i < melodyEvents.length; i++) {
      const ev = melodyEvents[i];
      const gap = ev.beat - lastAcceptedBeat;
      const isDownbeat = Math.abs(ev.beat % song.beatsPerBar) < 0.01;

      if (diff.id === 'easy') {
        // Keep melodies readable: downbeats and whole-beat gaps
        if (gap < diff.minGapBeats && !isDownbeat) continue;
        if (gap < 0.72) continue;
      } else if (diff.id === 'medium') {
        if (gap < diff.minGapBeats && !isDownbeat) continue;
      }

      const lane = mapNoteToLane(ev.midi, prevLane, prevMidi, i);
      chartNotes.push({
        id: noteId++,
        time: ev.time,
        beat: ev.beat,
        lane,
        accent: isDownbeat,
      });

      // On Hard mode, add playable 2-lane chords on major downbeats for multi-touch thrills
      if (diff.allowChords && isDownbeat && ev.beat > 0 && (Math.round(ev.beat / song.beatsPerBar) % 2 === 0)) {
        const chordLane = lane === 0 ? 3 : lane === 3 ? 0 : lane === 1 ? 3 : 0;
        chartNotes.push({
          id: noteId++,
          time: ev.time,
          beat: ev.beat,
          lane: chordLane,
          accent: true,
        });
      }

      // Add a rhythmic offbeat note on long held notes in Hard mode (and selective Medium)
      if (diff.extraPulse && ev.dur >= secPerBeat * 1.9 && ev.beat + 1 < totalBeats - 1) {
        const pulseLane = (lane + 2) % 4;
        if (diff.id === 'hard' || isDownbeat) {
          chartNotes.push({
            id: noteId++,
            time: ev.time + secPerBeat,
            beat: ev.beat + 1,
            lane: pulseLane,
            accent: false,
          });
          lastAcceptedBeat = ev.beat + 1;
          prevLane = pulseLane;
          prevMidi = ev.midi;
          continue;
        }
      }

      lastAcceptedBeat = ev.beat;
      prevLane = lane;
      prevMidi = ev.midi;
    }

    chartNotes.sort((a, b) => a.time - b.time || a.lane - b.lane);

    const lastMelodyEnd = melodyEvents.length > 0
      ? melodyEvents[melodyEvents.length - 1].time + melodyEvents[melodyEvents.length - 1].dur
      : leadInSec + totalBeats * secPerBeat;
    const durationSec = Math.max(leadInSec + totalBeats * secPerBeat, lastMelodyEnd) + tailSec;

    return {
      song,
      difficulty: diff,
      bpm,
      secPerBeat,
      leadInSec,
      durationSec,
      approachSec: diff.approachSec,
      windows: {
        perfect: diff.perfect,
        great: diff.great,
        good: diff.good,
      },
      melodyEvents,
      bassEvents,
      percEvents,
      chartNotes,
    };
  }

  function estimateDurationSec(song, difficultyId) {
    const bpm = song.bpm[difficultyId] || song.bpm.medium;
    const secPerBeat = 60 / bpm;
    const diff = DIFFICULTY_CONFIG[difficultyId] || DIFFICULTY_CONFIG.medium;
    return Math.round(diff.approachSec + 0.35 + song.totalBeats * secPerBeat + 1.6);
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.round(sec));
    const m = Math.floor(s / 60);
    return m + ':' + String(s % 60).padStart(2, '0');
  }

  global.NoelSongs = {
    SONGS,
    DIFFICULTY_CONFIG,
    buildSongData,
    estimateDurationSec,
    formatDuration,
    noteToFreq,
  };
})(window);
