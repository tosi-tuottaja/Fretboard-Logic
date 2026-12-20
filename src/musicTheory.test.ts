import { afterEach, describe, expect, it } from 'vitest';
import {
  CHORD_TYPES,
  SCALES,
  TUNINGS,
  generateFretboard,
  getScaleNotes,
  identifyChords,
  makeCustomTuning,
  mapScaleToFretboard,
  noteNameForMidi,
  pitchClassToIndex,
  shouldUseFlats,
  spellChordTone,
} from './musicTheory';

describe('pitchClassToIndex', () => {
  it.each([
    ['C', 0], ['D', 2], ['E', 4], ['F', 5], ['G', 7], ['A', 9], ['B', 11],
    ['C#', 1], ['D#', 3], ['F#', 6], ['G#', 8], ['A#', 10],
    ['Db', 1], ['Eb', 3], ['Gb', 6], ['Ab', 8], ['Bb', 10],
    ['B#', 0], ['Cb', 11], ['E#', 5], ['Fb', 4],
  ] as const)('maps %s to pitch class %i', (note, expected) => {
    expect(pitchClassToIndex(note)).toBe(expected);
  });
});

describe('spellChordTone', () => {
  it.each([
    ['Db', 4, '', 'F'],
    ['Db', 7, '', 'Ab'],
    ['Db', 10, '7', 'Cb'],
    ['C#', 4, '', 'E#'],
    ['C#', 7, '', 'G#'],
    ['C#', 11, 'maj7', 'B#'],
  ] as const)('spells interval %i above %s as %s', (root, interval, suffix, expected) => {
    expect(spellChordTone(root, interval, suffix)).toBe(expected);
  });
});

describe('shouldUseFlats', () => {
  it('prefers the conventional spelling for flat keys and selected modes', () => {
    expect(shouldUseFlats('F', 'Ionian (Major)')).toBe(true);
    expect(shouldUseFlats('Bb', 'Dorian')).toBe(true);
    expect(shouldUseFlats('C', 'Dorian')).toBe(true);
    expect(shouldUseFlats('C', 'Ionian (Major)')).toBe(false);
    expect(shouldUseFlats('C#', 'Ionian (Major)')).toBe(false);
  });
});

describe('getScaleNotes', () => {
  it.each([
    ['C', 'Ionian (Major)', false, ['C', 'D', 'E', 'F', 'G', 'A', 'B']],
    ['F', 'Ionian (Major)', true, ['F', 'G', 'A', 'Bb', 'C', 'D', 'E']],
    ['Bb', 'Ionian (Major)', true, ['Bb', 'C', 'D', 'Eb', 'F', 'G', 'A']],
    ['D', 'Ionian (Major)', false, ['D', 'E', 'F#', 'G', 'A', 'B', 'C#']],
    ['A', 'Aeolian (Natural m)', false, ['A', 'B', 'C', 'D', 'E', 'F', 'G']],
    ['D', 'Aeolian (Natural m)', true, ['D', 'E', 'F', 'G', 'A', 'Bb', 'C']],
    ['E', 'Dorian', false, ['E', 'F#', 'G', 'A', 'B', 'C#', 'D']],
    ['Bb', 'Mixolydian', true, ['Bb', 'C', 'D', 'Eb', 'F', 'G', 'Ab']],
    ['C', 'Lydian', false, ['C', 'D', 'E', 'F#', 'G', 'A', 'B']],
  ] as const)('returns %s %s scale notes', (root, scale, useFlats, expected) => {
    expect(getScaleNotes(root, SCALES[scale], useFlats)).toEqual(expected);
  });
});

describe('generateFretboard', () => {
  it('returns standard open strings and their octave at fret 12', () => {
    const fretboard = generateFretboard(TUNINGS['Standard E'], 12);
    expect(fretboard.map((string) => string[0].noteName)).toEqual(['E', 'A', 'D', 'G', 'B', 'E']);

    for (const string of fretboard) {
      expect(string[12].midi).toBe(string[0].midi + 12);
      expect(string[12].noteName).toBe(string[0].noteName);
      expect(string[12].octave).toBe(string[0].octave + 1);
    }
  });
});

describe('mapScaleToFretboard', () => {
  it('marks scale tones with their interval and harmonic function', () => {
    const [string] = mapScaleToFretboard([60], 'C', 'Ionian (Major)', 4);
    expect(string[0]).toMatchObject({ noteName: 'C', isInScale: true, intervalLabel: 'R', degreeFunction: 'root' });
    expect(string[2]).toMatchObject({ noteName: 'D', isInScale: true, intervalLabel: '2', degreeFunction: 'tension' });
    expect(string[4]).toMatchObject({ noteName: 'E', isInScale: true, intervalLabel: '3', degreeFunction: 'third' });
    expect(string[1]).toMatchObject({ noteName: 'C#', isInScale: false, semitoneOffset: null });
  });
});

describe('noteNameForMidi', () => {
  it.each([
    [60, false, 'C'],
    [61, false, 'C#'],
    [63, false, 'D#'],
    [63, true, 'Eb'],
    [70, true, 'Bb'],
    [-1, false, 'B'],
  ])('names MIDI pitch %i', (midi, flats, expected) => {
    expect(noteNameForMidi(midi, flats)).toBe(expected);
  });
});

describe('makeCustomTuning', () => {
  const tuningName = 'Vitest custom tuning';

  afterEach(() => {
    delete TUNINGS[tuningName];
  });

  it('stores and returns a copy of a valid four-to-eight-string tuning', () => {
    const pitches = [40, 45, 50, 55, 59, 64];
    const tuning = makeCustomTuning(tuningName, pitches);

    expect(tuning).toEqual(pitches);
    expect(tuning).not.toBe(pitches);
    expect(TUNINGS[tuningName]).toEqual(pitches);
  });

  it.each([
    [[40, 45, 50], 'Tunings must have 4 to 8 strings.'],
    [[40, 45, 50, 55, 59, 64, 67, 71, 74], 'Tunings must have 4 to 8 strings.'],
    [[40, 45, 50, 55, 59, 85], 'Each open-string pitch must be a MIDI note from 24 to 84.'],
    [[40, 45, 50, 55, 59, 59.5], 'Each open-string pitch must be a MIDI note from 24 to 84.'],
  ])('rejects invalid pitches %j', (pitches, errorMessage) => {
    expect(() => makeCustomTuning(tuningName, pitches)).toThrow(errorMessage);
  });
});

describe('identifyChords', () => {
  it.each([
    [[60, 64, 67], 'C', 'Major', 'Cmaj'],
    [[57, 60, 64], 'A', 'Minor', 'Am'],
    [[55, 59, 62, 65], 'G', 'Dominant 7', 'G7'],
  ])('identifies the expected chord from %j', (midiNotes, root, quality, name) => {
    const match = identifyChords(midiNotes).find((candidate) => candidate.name === name);
    expect(match).toMatchObject({ root, quality, name, exact: true, missing: [], extra: [] });
  });

  it('returns no matches for a single pitch class', () => {
    expect(identifyChords([60, 72])).toEqual([]);
  });

  it('accepts a restricted chord vocabulary', () => {
    const majorOnly = CHORD_TYPES.filter((chord) => chord.suffix === 'maj');
    expect(identifyChords([60, 64, 67], majorOnly).map((match) => match.name)).toEqual(['Cmaj']);
  });
});
