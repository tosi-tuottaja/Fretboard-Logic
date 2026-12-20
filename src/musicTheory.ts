// --- 1. Types & Constants ---

export type PitchClass =
  | 'C' | 'C#' | 'Db' | 'D' | 'D#' | 'Eb' | 'E'
  | 'F' | 'F#' | 'Gb' | 'G' | 'G#' | 'Ab' | 'A'
  | 'A#' | 'Bb' | 'B' | 'B#' | 'Cb' | 'E#' | 'Fb';

export const PITCH_CLASSES: PitchClass[] = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

export interface FretNote {
  stringIndex: number; // 0 = low E, 5 = high E (in standard tuning)
  fret: number;        // 0 to numFrets
  midi: number;        // e.g., 60 for Middle C (C4)
  noteName: PitchClass;
  octave: number;
  pitchClassIndex: number; // 0 (C) to 11 (B)
}

export interface MappedFretNote extends FretNote {
  isInScale: boolean;
  semitoneOffset: number | null; // 0..11 relative to root, if in scale
  intervalLabel: string | null;  // 'R', 'm3', 'P5', etc.
  degreeFunction: 'root' | 'third' | 'fifth' | 'seventh' | 'tension' | null;
}

const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const FLATS  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
const ENHARMONIC_INDICES: Partial<Record<PitchClass, number>> = { 'B#': 0, Cb: 11, 'E#': 5, Fb: 4 };

// Open-string MIDI pitches, ordered from the lowest string to the highest.
export const TUNINGS: Record<string, number[]> = {
  'Standard E':     [40, 45, 50, 55, 59, 64], // E2 A2 D3 G3 B3 E4
  'Drop D':         [38, 45, 50, 55, 59, 64],
  'Half-Step Down': [39, 44, 49, 54, 58, 63],
  'Full Step Down': [38, 43, 48, 53, 57, 62],
  'Open G':         [38, 43, 50, 55, 59, 62],
  'DADGAD':         [38, 45, 50, 55, 57, 62],
  'Drop C#':        [37, 44, 49, 54, 58, 63],
  'Drop C':         [36, 43, 48, 53, 57, 62],
  'Drop B':         [35, 42, 47, 52, 56, 61],
  'Open D':         [38, 45, 50, 54, 57, 62],
  'Open E':         [40, 47, 52, 56, 59, 64],
  'Open A':         [45, 52, 57, 61, 64, 69],
  'Open C':         [36, 43, 48, 55, 60, 64],
  'New Standard Tuning': [36, 43, 50, 57, 64, 67],
  'All Fourths':    [40, 45, 50, 55, 60, 65],
  '7-string Standard': [35, 40, 45, 50, 55, 59, 64],
  '7-string Drop A':   [33, 40, 45, 50, 55, 59, 64],
};

// Semitone offsets from root (0)
export const SCALES: Record<string, number[]> = {
  'Ionian (Major)':      [0, 2, 4, 5, 7, 9, 11],
  'Dorian':              [0, 2, 3, 5, 7, 9, 10],
  'Phrygian':            [0, 1, 3, 5, 7, 8, 10],
  'Lydian':              [0, 2, 4, 6, 7, 9, 11],
  'Mixolydian':          [0, 2, 4, 5, 7, 9, 10],
  'Aeolian (Natural m)': [0, 2, 3, 5, 7, 8, 10],
  'Locrian':             [0, 1, 3, 5, 6, 8, 10],
  'Harmonic Minor':      [0, 2, 3, 5, 7, 8, 11],
  'Minor Pentatonic':    [0, 3, 5, 7, 10],
  'Major Pentatonic':    [0, 2, 4, 7, 9],
  'Blues':               [0, 3, 5, 6, 7, 10],
  'Altered':             [0, 1, 3, 4, 6, 8, 10],
  'Melodic Minor':       [0, 2, 3, 5, 7, 9, 11],
  'Whole Tone':          [0, 2, 4, 6, 8, 10],
  'Diminished (H-W)':    [0, 1, 3, 4, 6, 7, 9, 10],
  'Diminished (W-H)':    [0, 2, 3, 5, 6, 8, 9, 11],
};

const INTERVAL_MAP: Record<number, { label: string; fn: MappedFretNote['degreeFunction'] }> = {
  0:  { label: 'R',   fn: 'root' },
  1:  { label: 'b2',  fn: 'tension' },
  2:  { label: '2',   fn: 'tension' },
  3:  { label: 'b3',  fn: 'third' },
  4:  { label: '3',   fn: 'third' },
  5:  { label: '4',   fn: 'tension' },
  6:  { label: 'b5',  fn: 'tension' }, // Tritone / #4
  7:  { label: 'P5',  fn: 'fifth' },
  8:  { label: '#5',  fn: 'tension' },
  9:  { label: '6',   fn: 'tension' },
  10: { label: 'b7',  fn: 'seventh' },
  11: { label: '7',   fn: 'seventh' },
};

const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

export const CHORD_TYPES = [
  { suffix: 'maj', label: 'Major', intervals: [0, 4, 7] },
  { suffix: 'm', label: 'Minor', intervals: [0, 3, 7] },
  { suffix: 'dim', label: 'Diminished', intervals: [0, 3, 6] },
  { suffix: 'aug', label: 'Augmented', intervals: [0, 4, 8] },
  { suffix: 'sus2', label: 'Suspended 2', intervals: [0, 2, 7] },
  { suffix: 'sus4', label: 'Suspended 4', intervals: [0, 5, 7] },
  { suffix: '5', label: 'Power chord', intervals: [0, 7] },
  { suffix: '6', label: 'Major 6', intervals: [0, 4, 7, 9] },
  { suffix: 'm6', label: 'Minor 6', intervals: [0, 3, 7, 9] },
  { suffix: '7', label: 'Dominant 7', intervals: [0, 4, 7, 10] },
  { suffix: 'maj7', label: 'Major 7', intervals: [0, 4, 7, 11] },
  { suffix: 'm7', label: 'Minor 7', intervals: [0, 3, 7, 10] },
  { suffix: 'mMaj7', label: 'Minor-major 7', intervals: [0, 3, 7, 11] },
  { suffix: 'm7b5', label: 'Half-diminished', intervals: [0, 3, 6, 10] },
  { suffix: 'dim7', label: 'Diminished 7', intervals: [0, 3, 6, 9] },
  { suffix: '7sus4', label: 'Dominant 7 sus4', intervals: [0, 5, 7, 10] },
  { suffix: '7b5', label: 'Dominant 7 flat 5', intervals: [0, 4, 6, 10] },
  { suffix: '7#5', label: 'Dominant 7 sharp 5', intervals: [0, 4, 8, 10] },
  { suffix: 'add9', label: 'Add 9', intervals: [0, 4, 7, 14] },
  { suffix: '9', label: 'Dominant 9', intervals: [0, 4, 7, 10, 14] },
  { suffix: 'maj9', label: 'Major 9', intervals: [0, 4, 7, 11, 14] },
  { suffix: 'm9', label: 'Minor 9', intervals: [0, 3, 7, 10, 14] },
  { suffix: '11', label: 'Dominant 11', intervals: [0, 4, 7, 10, 14, 17] },
  { suffix: 'maj11', label: 'Major 11', intervals: [0, 4, 7, 11, 14, 17] },
  { suffix: 'm11', label: 'Minor 11', intervals: [0, 3, 7, 10, 14, 17] },
  { suffix: '13', label: 'Dominant 13', intervals: [0, 4, 7, 10, 14, 21] },
  { suffix: 'maj13', label: 'Major 13', intervals: [0, 4, 7, 11, 14, 21] },
  { suffix: 'm13', label: 'Minor 13', intervals: [0, 3, 7, 10, 14, 21] },
  { suffix: '7b9', label: 'Dominant 7 flat 9', intervals: [0, 4, 7, 10, 13] },
  { suffix: '7#9', label: 'Dominant 7 sharp 9', intervals: [0, 4, 7, 10, 15] },
  { suffix: '7#11', label: 'Dominant 7 sharp 11', intervals: [0, 4, 7, 10, 14, 18] },
  { suffix: '7b13', label: 'Dominant 7 flat 13', intervals: [0, 4, 7, 10, 20] },
  { suffix: '7alt', label: 'Altered dominant 7', intervals: [0, 4, 6, 8, 10, 13, 15] },
] as const;

const NATURAL_NOTE_PITCHES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const CHORD_INTERVAL_SPELLINGS: Record<number, { degree: number; alteration: number }> = {
  0: { degree: 1, alteration: 0 },
  1: { degree: 2, alteration: -1 },
  2: { degree: 2, alteration: 0 },
  3: { degree: 3, alteration: -1 },
  4: { degree: 3, alteration: 0 },
  5: { degree: 4, alteration: 0 },
  6: { degree: 5, alteration: -1 },
  7: { degree: 5, alteration: 0 },
  8: { degree: 5, alteration: 1 },
  9: { degree: 6, alteration: 0 },
  10: { degree: 7, alteration: -1 },
  11: { degree: 7, alteration: 0 },
  13: { degree: 2, alteration: -1 },
  14: { degree: 2, alteration: 0 },
  15: { degree: 2, alteration: 1 },
  17: { degree: 4, alteration: 0 },
  18: { degree: 4, alteration: 1 },
  20: { degree: 6, alteration: -1 },
  21: { degree: 6, alteration: 0 },
};

export interface ChordMatch {
  name: string;
  root: string;
  quality: string;
  bass: string;
  missing: string[];
  extra: string[];
  exact: boolean;
}

// Keys that conventionally prefer flats over sharps
const FLAT_PREFER_KEYS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Dm', 'Gm', 'Cm', 'Fm']);

// --- 2. Helpers ---

export function pitchClassToIndex(note: PitchClass): number {
  const sharpIdx = SHARPS.indexOf(note as (typeof SHARPS)[number]);
  if (sharpIdx !== -1) return sharpIdx;
  const flatIdx = FLATS.indexOf(note as (typeof FLATS)[number]);
  if (flatIdx !== -1) return flatIdx;
  if (ENHARMONIC_INDICES[note] !== undefined) return ENHARMONIC_INDICES[note];
  return flatIdx;
}

export function spellChordTone(rootNote: PitchClass, interval: number, chordSuffix = ''): string {
  const spelling = interval === 9 && chordSuffix.toLowerCase() === 'dim7'
    ? { degree: 7, alteration: -2 }
    : CHORD_INTERVAL_SPELLINGS[interval];
  if (!spelling) return noteNameForMidi(pitchClassToIndex(rootNote) + interval);

  const rootLetter = rootNote[0];
  const letterIndex = ['C', 'D', 'E', 'F', 'G', 'A', 'B'].indexOf(rootLetter);
  const targetLetter = ['C', 'D', 'E', 'F', 'G', 'A', 'B'][(letterIndex + spelling.degree - 1) % 7];
  const targetPitch = (pitchClassToIndex(rootNote) + interval) % 12;
  const naturalPitch = NATURAL_NOTE_PITCHES[targetLetter];
  let alteration = (targetPitch - naturalPitch + 12) % 12;
  if (alteration > 6) alteration -= 12;
  const accidental = alteration === 0 ? '' : alteration === 1 ? '#' : alteration === -1 ? 'b' : alteration === 2 ? '##' : alteration === -2 ? 'bb' : '';
  return `${targetLetter}${accidental}`;
}

export function shouldUseFlats(rootNote: PitchClass, scaleName: string): boolean {
  if (rootNote.includes('b')) return true;
  if (rootNote.includes('#')) return false;
  if (FLAT_PREFER_KEYS.has(rootNote)) return true;
  // Minor/flat-heavy modes in C, G, D often read cleaner with flats
  const flatModes = ['Dorian', 'Phrygian', 'Aeolian (Natural m)', 'Locrian', 'Harmonic Minor', 'Minor Pentatonic', 'Blues'];
  if (rootNote === 'C' && flatModes.includes(scaleName)) return true;
  return false;
}

// --- 3. Core Functions ---

/**
 * Generates a 2D fretboard matrix: [stringIndex][fret]
 */
export function generateFretboard(
  tuning: number[] = TUNINGS['Standard E'],
  numFrets: number = 24,
  useFlats: boolean = false
): FretNote[][] {
  const noteNames = useFlats ? FLATS : SHARPS;

  return tuning.map((openMidi, stringIndex) => {
    const stringFrets: FretNote[] = [];

    for (let fret = 0; fret <= numFrets; fret++) {
      const midi = openMidi + fret;
      const pitchClassIndex = ((midi % 12) + 12) % 12;
      const octave = Math.floor(midi / 12) - 1; // MIDI 60 = C4

      stringFrets.push({
        stringIndex,
        fret,
        midi,
        noteName: noteNames[pitchClassIndex],
        octave,
        pitchClassIndex,
      });
    }

    return stringFrets;
  });
}

/**
 * Returns the active pitch class names for a given root and scale formula.
 */
export function getScaleNotes(
  rootNote: PitchClass,
  scaleIntervals: number[],
  useFlats: boolean = false
): PitchClass[] {
  const rootIndex = pitchClassToIndex(rootNote);
  const noteNames = useFlats ? FLATS : SHARPS;

  return scaleIntervals.map((offset) => {
    const idx = (rootIndex + offset) % 12;
    return noteNames[idx];
  });
}

/**
 * Maps a root note and scale onto the entire 2D fretboard grid,
 * tagging every note with its interval and harmonic function.
 */
export function mapScaleToFretboard(
  tuning: number[],
  rootNote: PitchClass,
  scaleName: keyof typeof SCALES,
  numFrets: number = 24
): MappedFretNote[][] {
  const intervals = SCALES[scaleName];
  const rootIndex = pitchClassToIndex(rootNote);
  const useFlats = shouldUseFlats(rootNote, scaleName);
  const fretboard = generateFretboard(tuning, numFrets, useFlats);
  const intervalSet = new Set(intervals);

  return fretboard.map((stringFrets) =>
    stringFrets.map((note) => {
      const offset = (note.pitchClassIndex - rootIndex + 12) % 12;
      const isInScale = intervalSet.has(offset);

      return {
        ...note,
        isInScale,
        semitoneOffset: isInScale ? offset : null,
        intervalLabel: isInScale ? INTERVAL_MAP[offset].label : null,
        degreeFunction: isInScale ? INTERVAL_MAP[offset].fn : null,
      };
    })
  );
}

export function identifyChords(
  midiNotes: number[],
  chordTypes: readonly (typeof CHORD_TYPES[number])[] = CHORD_TYPES,
): ChordMatch[] {
  const pitchClasses = [...new Set(midiNotes.map((midi) => ((midi % 12) + 12) % 12))];
  if (pitchClasses.length < 2) return [];
  const bass = midiNotes.length ? NOTE_NAMES[((Math.min(...midiNotes) % 12) + 12) % 12] : '';
  const matches: ChordMatch[] = [];

  for (const rootIndex of pitchClasses) {
    const root = NOTE_NAMES[rootIndex];
    for (const chord of chordTypes) {
      const expected = chord.intervals.map((interval) => (rootIndex + interval) % 12);
      const missing = expected.filter((pitch) => !pitchClasses.includes(pitch));
      const extra = pitchClasses.filter((pitch) => !expected.includes(pitch));
      if (expected.length - missing.length < 2) continue;
      const exact = missing.length === 0 && extra.length === 0;
      const omissions = missing.map((pitch) => {
        const interval = (pitch - rootIndex + 12) % 12;
        return interval === 7 ? '5' : interval === 3 || interval === 4 ? '3' : NOTE_NAMES[pitch];
      });
      const name = `${root}${chord.suffix}${bass && bass !== root ? `/${bass}` : ''}${omissions.length ? ` no ${omissions.join('/')}` : ''}`;
      matches.push({ name, root, quality: chord.label, bass, missing: omissions, extra: extra.map((pitch) => NOTE_NAMES[pitch]), exact });
    }
  }

  return matches.sort((a, b) => Number(b.exact) - Number(a.exact) || a.missing.length - b.missing.length || a.extra.length - b.extra.length).slice(0, 5);
}

export function noteNameForMidi(midi: number, flats = false): string {
  const names = flats ? FLATS : SHARPS;
  return names[((midi % 12) + 12) % 12];
}

export function makeCustomTuning(name: string, midiPitches: number[]): number[] {
  if (midiPitches.length < 4 || midiPitches.length > 8) throw new Error('Tunings must have 4 to 8 strings.');
  if (midiPitches.some((pitch) => !Number.isInteger(pitch) || pitch < 24 || pitch > 84)) {
    throw new Error('Each open-string pitch must be a MIDI note from 24 to 84.');
  }
  TUNINGS[name] = [...midiPitches];
  return TUNINGS[name];
}