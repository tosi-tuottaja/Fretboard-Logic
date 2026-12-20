import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createAcousticGuitar, type AcousticGuitar } from './acousticGuitar';
import { reportAudioError, startToneFromGesture, type ToneModule } from './audioEngine';
import {
  CHORD_TYPES,
  getScaleNotes,
  PITCH_CLASSES,
  pitchClassToIndex,
  spellChordTone,
  SCALES,
  shouldUseFlats,
  TUNINGS,
  identifyChords,
  noteNameForMidi,
  type PitchClass,
} from './musicTheory';

type ChordVoicing = {
  frets: (number | null)[];
  notes: { stringIndex: number; fret: number; midi: number; interval: number; label: string }[];
  position: string;
  inversion: string;
  name: string;
  barre: { fret: number; stringIndices: number[] } | null;
  includedTones: string[];
  omittedTones: string[];
  score: number;
};
type ProgressionStarter = {
  name: string;
  formula: string;
  mode: 'major' | 'minor';
  degrees: number[];
  qualities: string[];
};

const CHORD_GROUPS = [
  { label: 'Triads & suspended', suffixes: ['maj', 'm', 'dim', 'aug', 'sus2', 'sus4', '5'] },
  { label: 'Sixths & sevenths', suffixes: ['6', 'm6', '7', 'maj7', 'm7', 'mMaj7', 'm7b5', 'dim7', '7sus4', '7b5', '7#5'] },
  { label: 'Extensions & altered', suffixes: ['add9', '9', 'maj9', 'm9', '11', 'maj11', 'm11', '13', 'maj13', 'm13', '7b9', '7#9', '7#11', '7b13'] },
];

const CHORD_STUDIO_TYPES = CHORD_TYPES.filter((chord) => chord.suffix !== '7alt');
type ChordStudioType = typeof CHORD_STUDIO_TYPES[number];

const REQUIRED_INTERVALS: Record<ChordStudioType['suffix'], number[]> = {
  maj: [0, 4, 7],
  m: [0, 3, 7],
  dim: [0, 3, 6],
  aug: [0, 4, 8],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  '5': [0, 7],
  '6': [0, 4, 9],
  m6: [0, 3, 9],
  '7': [0, 4, 10],
  maj7: [0, 4, 11],
  m7: [0, 3, 10],
  mMaj7: [0, 3, 11],
  m7b5: [0, 3, 6, 10],
  dim7: [0, 3, 6, 9],
  '7sus4': [0, 5, 10],
  '7b5': [0, 4, 6, 10],
  '7#5': [0, 4, 8, 10],
  add9: [0, 4, 14],
  '9': [0, 4, 10, 14],
  maj9: [0, 4, 11, 14],
  m9: [0, 3, 10, 14],
  '11': [0, 4, 10, 17],
  maj11: [0, 4, 11, 17],
  m11: [0, 3, 10, 17],
  '13': [0, 4, 10, 21],
  maj13: [0, 4, 11, 21],
  m13: [0, 3, 10, 21],
  '7b9': [0, 4, 10, 13],
  '7#9': [0, 4, 10, 15],
  '7#11': [0, 4, 10, 18],
  '7b13': [0, 4, 10, 20],
};

const CHORD_GUIDANCE: Record<string, string> = {
  maj: 'A major triad: root, major 3rd, and perfect 5th. A stable starting point for learning harmony.',
  m: 'A minor triad: root, minor 3rd, and perfect 5th. The lowered 3rd gives it its minor quality.',
  dim: 'A diminished triad: root, minor 3rd, and diminished 5th. It creates tension that usually resolves.',
  aug: 'An augmented triad: root, major 3rd, and raised 5th. Its symmetry gives it an unsettled sound.',
  sus2: 'A suspended 2nd replaces the 3rd with a 2nd, leaving the chord open and neither major nor minor.',
  sus4: 'A suspended 4th replaces the 3rd with a 4th, creating a sound that often resolves to the root chord.',
  '5': 'A power chord uses only the root and 5th. It avoids a major or minor 3rd.',
  '7': 'A dominant 7th adds a minor 7th to a major triad. It has a strong pull toward resolution.',
  maj7: 'A major 7th adds the leading tone above a major triad for a smooth, colorful sound.',
  m7: 'A minor 7th combines a minor triad and minor 7th; common in jazz, funk, and soul.',
  m7b5: 'Half-diminished: a diminished triad with a minor 7th, often used as the ii chord in minor-key jazz.',
  dim7: 'A diminished 7th stacks minor 3rds, creating a symmetrical chord that can resolve in several directions.',
  add9: 'An add 9 keeps the triad and adds the 9th, without adding a 7th.',
  '9': 'A dominant 9th adds the 7th and 9th to a major triad.',
  '13': 'A dominant 13th adds upper extensions to a dominant 7th sound; guitar voicings often omit tones.',
};

const INTERVAL_LABELS: Record<number, string> = {
  0: 'R', 1: 'b2', 2: '2', 3: 'b3', 4: '3', 5: '4', 6: 'b5',
  7: '5', 8: '#5', 9: '6', 10: 'b7', 11: '7', 13: 'b9',
  14: '9', 15: '#9', 17: '11', 18: '#11', 20: 'b13', 21: '13',
};

const POSITION_WINDOWS = [
  { label: 'Open position', start: 0, end: 4 },
  { label: '5th position', start: 5, end: 8 },
  { label: '9th position', start: 9, end: 12 },
];

const PROGRESSION_STARTERS: ProgressionStarter[] = [
  { name: 'Pop', formula: 'I · V · vi · IV', mode: 'major', degrees: [0, 4, 5, 3], qualities: ['', '', 'm', ''] },
  { name: '50s', formula: 'I · vi · IV · V', mode: 'major', degrees: [0, 5, 3, 4], qualities: ['', 'm', '', ''] },
  { name: 'Jazz', formula: 'ii · V · I', mode: 'major', degrees: [1, 4, 0], qualities: ['m7', '7', 'maj7'] },
  { name: 'Minor', formula: 'i · VI · III · VII', mode: 'minor', degrees: [0, 5, 2, 6], qualities: ['m', '', '', ''] },
  { name: '12-bar blues', formula: 'I7 · IV7 · V7 changes', mode: 'major', degrees: [0, 0, 0, 0, 3, 3, 0, 0, 4, 3, 0, 4], qualities: Array(12).fill('7') },
];

function intervalLabel(interval: number, qualitySuffix = ''): string {
  if (qualitySuffix === 'dim7' && interval === 9) return 'bb7';
  return INTERVAL_LABELS[interval] ?? INTERVAL_LABELS[interval % 12] ?? `${interval}`;
}

function chordName(root: PitchClass, quality: ChordStudioType): string {
  return `${root}${quality.suffix === 'maj' ? '' : quality.suffix}`;
}

function findBarre(frets: (number | null)[], stringsHighToLow: number[]): ChordVoicing['barre'] {
  const candidates: NonNullable<ChordVoicing['barre']>[] = [];
  const frettedPositions = [...new Set(frets.filter((fret): fret is number => fret !== null && fret > 0))];

  for (const fret of frettedPositions) {
    let segment: number[] = [];
    const addSegmentBarre = () => {
      const matchingRows = segment.flatMap((stringIndex, rowIndex) => frets[stringIndex] === fret ? [rowIndex] : []);
      if (matchingRows.length >= 2) {
        candidates.push({ fret, stringIndices: segment.slice(matchingRows[0], matchingRows[matchingRows.length - 1] + 1) });
      }
      segment = [];
    };

    for (const stringIndex of stringsHighToLow) {
      const selectedFret = frets[stringIndex];
      if (selectedFret !== null && selectedFret >= fret) segment.push(stringIndex);
      else addSegmentBarre();
    }
    addSegmentBarre();
  }

  return candidates.sort((a, b) => b.stringIndices.length - a.stringIndices.length || a.fret - b.fret)[0] ?? null;
}

function countRequiredFingers(frets: (number | null)[], stringsHighToLow: number[]): number {
  const frettedStrings = stringsHighToLow.filter((stringIndex) => (frets[stringIndex] ?? 0) > 0);
  let fingers = frettedStrings.length;
  const fretPositions = [...new Set(frettedStrings.map((stringIndex) => frets[stringIndex] as number))];

  for (const fret of fretPositions) {
    let segment: number[] = [];
    const countBarreSavings = () => {
      const notesAtFret = segment.filter((stringIndex) => frets[stringIndex] === fret).length;
      if (notesAtFret > 1) fingers -= notesAtFret - 1;
      segment = [];
    };

    for (const stringIndex of stringsHighToLow) {
      const selectedFret = frets[stringIndex];
      if (selectedFret !== null && selectedFret >= fret) segment.push(stringIndex);
      else countBarreSavings();
    }
    countBarreSavings();
  }

  return fingers;
}

function buildVoicings(root: PitchClass, quality: ChordStudioType, tuning: number[]): ChordVoicing[] {
  const rootIndex = pitchClassToIndex(root);
  const stringsHighToLow = tuning.map((_, stringIndex) => stringIndex).reverse();
  const chordIntervals = [...new Set(quality.intervals.map((interval) => interval % 12))];
  const requiredIntervals = REQUIRED_INTERVALS[quality.suffix].map((interval) => interval % 12);
  const candidates: ChordVoicing[] = [];
  const seen = new Set<string>();

  for (const window of POSITION_WINDOWS) {
    const stringOptions = tuning.map((openMidi) => {
      const frets: number[] = [];
      for (let fret = window.start; fret <= window.end; fret += 1) {
        if (chordIntervals.includes((openMidi + fret - rootIndex + 120) % 12)) frets.push(fret);
      }
      return [null, ...frets.slice(0, 3)];
    });
    const selected: (number | null)[] = Array(tuning.length).fill(null);

    const visit = (stringIndex: number) => {
      if (stringIndex < tuning.length) {
        for (const fret of stringOptions[stringIndex]) {
          selected[stringIndex] = fret;
          visit(stringIndex + 1);
        }
        return;
      }

      const notes = selected.flatMap((fret, index) => fret === null ? [] : [{
        stringIndex: index,
        fret,
        midi: tuning[index] + fret,
        interval: ((tuning[index] + fret - rootIndex) % 12 + 12) % 12,
      }]);
      if (notes.length < requiredIntervals.length) return;
      const presentIntervals = new Set(notes.map((note) => note.interval));
      if (requiredIntervals.some((interval) => !presentIntervals.has(interval))) return;
      if (presentIntervals.size < Math.min(3, chordIntervals.length)) return;

      const fretted = notes.filter((note) => note.fret > 0).map((note) => note.fret);
      if (fretted.length && Math.max(...fretted) - Math.min(...fretted) > 4) return;
      if (new Set(fretted).size > 4) return;
      if (countRequiredFingers(selected, stringsHighToLow) > 4) return;
      const key = selected.join(',');
      if (seen.has(key)) return;
      seen.add(key);

      const bass = notes[0];
      const bassInterval = bass.interval;
      const compoundBassTone = quality.intervals.find((interval) => interval > 12 && interval % 12 === bassInterval);
      const inversion = bassInterval === 0
        ? 'Root position'
        : compoundBassTone !== undefined
          ? `${intervalLabel(compoundBassTone, quality.suffix)} in bass`
          : `${['', '1st', '2nd', '3rd', '4th', '5th'][chordIntervals.indexOf(bassInterval)] ?? 'Other'} inversion`;
      const bassToneInterval = compoundBassTone
        ?? quality.intervals.find((interval) => interval % 12 === bassInterval)
        ?? bassInterval;
      const bassName = spellChordTone(root, bassToneInterval, quality.suffix);
      const uniqueTones = presentIntervals.size;
      const mutedStrings = tuning.length - notes.length;
      const fretSpan = fretted.length ? Math.max(...fretted) - Math.min(...fretted) : 0;
      const score = (chordIntervals.length - uniqueTones) * 10 + mutedStrings * 1.4 + fretSpan * 0.7 + Math.max(...fretted, 0) * 0.08 + (bassInterval === 0 ? 0 : 1);
      const toneLabelMap = new Map<number, string>();
      quality.intervals.forEach((interval) => {
        const keyInterval = interval % 12;
        if (!toneLabelMap.has(keyInterval)) toneLabelMap.set(keyInterval, intervalLabel(interval, quality.suffix));
      });
      const includedTones = chordIntervals.filter((interval) => presentIntervals.has(interval)).map((interval) => toneLabelMap.get(interval) ?? intervalLabel(interval));
      const omittedTones = chordIntervals.filter((interval) => !presentIntervals.has(interval)).map((interval) => toneLabelMap.get(interval) ?? intervalLabel(interval));

      candidates.push({
        frets: [...selected],
        notes: notes.map((note) => ({
          ...note,
          label: toneLabelMap.get(note.interval) ?? intervalLabel(note.interval),
        })),
        position: window.label,
        inversion: `${inversion} · ${bassName} bass`,
        name: `${chordName(root, quality)}${bassInterval === 0 ? '' : `/${bassName}`}`,
        barre: findBarre(selected, stringsHighToLow),
        includedTones,
        omittedTones,
        score,
      });
    };

    visit(0);
  }

  return candidates.sort((a, b) => a.score - b.score).slice(0, 6);
}

export default function ChordStudio({ onOpenJam }: { onOpenJam: (progression: string) => void }) {
  const [root, setRoot] = useState<PitchClass>('C');
  const [qualitySuffix, setQualitySuffix] = useState<string>('maj');
  const [tuningName, setTuningName] = useState('Standard E');
  const [progressionRoot, setProgressionRoot] = useState<PitchClass>('C');
  const [selectedPositions, setSelectedPositions] = useState<string[]>([]);
  const [progression, setProgression] = useState<string[]>([]);
  const [audioError, setAudioError] = useState('');
  const guitarRef = useRef<AcousticGuitar | null>(null);

  const quality = CHORD_STUDIO_TYPES.find((item) => item.suffix === qualitySuffix) ?? CHORD_STUDIO_TYPES[0];
  const tuning = TUNINGS[tuningName] ?? TUNINGS['Standard E'];
  const chordVoicings = useMemo(() => buildVoicings(root, quality, tuning), [root, quality, tuning]);
  const chordToneNotes = quality.intervals.map((interval) => ({
    interval,
    name: spellChordTone(root, interval, quality.suffix),
    label: intervalLabel(interval, quality.suffix),
  }));
  const pickedNotes = selectedPositions.map((position) => {
    const [stringIndex, fret] = position.split(':').map(Number);
    return { stringIndex, fret, midi: tuning[stringIndex] + fret };
  }).sort((a, b) => a.midi - b.midi);
  const chordMatches = identifyChords(pickedNotes.map((note) => note.midi), CHORD_STUDIO_TYPES);

  useEffect(() => () => guitarRef.current?.dispose(), []);

  const playNotes = async (notes: number[], arpeggiate = false) => {
    setAudioError('');
    if (!notes.length) {
      setAudioError('Choose a chord voicing first.');
      return;
    }
    const starting = startToneFromGesture();
    if (!starting) {
      setAudioError('Audio is loading. Try again when it finishes.');
      return;
    }
    try {
      const Tone: ToneModule = await starting;
      if (!guitarRef.current) guitarRef.current = createAcousticGuitar(Tone, 12);
      const ordered = [...notes].sort((a, b) => a - b);
      const startTime = Tone.now();
      ordered.forEach((midi, index) => {
        const offset = arpeggiate ? index * 0.12 : index * 0.025;
        guitarRef.current?.pluckFrequency(Tone.Frequency(midi, 'midi').toFrequency(), startTime + offset);
      });
    } catch (error) {
      setAudioError(error instanceof Error ? error.message : 'Chord audio could not be started.');
      reportAudioError(error, 'Chord audio could not be started.');
    }
  };

  const togglePickedNote = (stringIndex: number, fret: number) => {
    const position = `${stringIndex}:${fret}`;
    setSelectedPositions((current) => current.some((item) => item === position)
      ? current.filter((item) => Number(item.split(':')[0]) !== stringIndex)
      : [...current.filter((item) => Number(item.split(':')[0]) !== stringIndex), position]);
  };

  const loadStarter = (starter: ProgressionStarter) => {
    const scaleName = starter.mode === 'major' ? 'Ionian (Major)' : 'Aeolian (Natural m)';
    const notes = getScaleNotes(progressionRoot, SCALES[scaleName], shouldUseFlats(progressionRoot, scaleName));
    setProgression(starter.degrees.map((degree, index) => `${notes[degree] ?? progressionRoot}${starter.qualities[index] ?? ''}`));
  };

  return (
    <main className="chords-page">
      <header className="feature-heading">
        <div><span className="eyebrow">CHORD STUDIO</span><h1>Explore chords.</h1><p>Study chord tones, hear playable shapes, identify what you play, and build progressions.</p></div>
      </header>

      <div className="chord-studio-grid">
        <section className="chord-studio-panel chord-explorer" aria-labelledby="chord-explorer-title">
          <div className="section-title"><div><span className="eyebrow">EXPLORE</span><h2 id="chord-explorer-title">Chord library</h2></div><span>{CHORD_STUDIO_TYPES.length} TYPES</span></div>
          <div className="chord-controls">
            <label className="control-field"><span>ROOT</span><select value={root} onChange={(event) => setRoot(event.target.value as PitchClass)}>{PITCH_CLASSES.map((note) => <option key={note}>{note}</option>)}</select></label>
            <label className="control-field"><span>CHORD TYPE</span><select value={qualitySuffix} onChange={(event) => setQualitySuffix(event.target.value)}>{CHORD_GROUPS.map((group) => <optgroup key={group.label} label={group.label}>{group.suffixes.map((suffix) => { const item = CHORD_STUDIO_TYPES.find((chord) => chord.suffix === suffix); return item ? <option key={suffix} value={suffix}>{item.label}</option> : null; })}</optgroup>)}</select></label>
            <label className="control-field"><span>TUNING</span><select value={tuningName} onChange={(event) => { setTuningName(event.target.value); setSelectedPositions([]); }}>{Object.keys(TUNINGS).map((name) => <option key={name}>{name}</option>)}</select></label>
          </div>

          <div className="chord-summary">
            <div className="chord-summary-heading"><div><span className="eyebrow">{quality.label.toUpperCase()}</span><h3>{chordName(root, quality)}</h3></div><button className="primary-button" data-audio-control onClick={() => { void playNotes(chordVoicings[0]?.notes.map((note) => note.midi) ?? []); }}>Hear chord <span aria-hidden="true">▶</span></button></div>
            <p>{CHORD_GUIDANCE[quality.suffix] ?? `${quality.label}: built from the root and the intervals shown below.`}</p>
            <div className="chord-fact-row"><span>FORMULA</span><div className="chord-tone-chips">{chordToneNotes.map((note, index) => <span key={`${note.interval}-${index}`}><b>{note.label}</b>{index < chordToneNotes.length - 1 ? ' · ' : ''}</span>)}</div></div>
            <p className="chord-formula-help">R = root · numbers describe intervals above the root.</p>
            <div className="chord-fact-row"><span>NOTES</span><div className="chord-note-chips">{chordToneNotes.map((note, index) => <span key={`${note.name}-${index}`}><b>{note.name}</b><small>{note.label}</small></span>)}</div></div>
            <button type="button" className="secondary-button add-progression-chord" onClick={() => setProgression((current) => [...current, chordName(root, quality)])}>Add {chordName(root, quality)} to progression <span aria-hidden="true">+</span></button>
          </div>
        </section>

        <section className="chord-studio-panel chord-voicings" aria-labelledby="chord-voicings-title">
          <div className="section-title"><div><span className="eyebrow">ON THE NECK</span><h2 id="chord-voicings-title">Playable voicings</h2></div><span>{chordVoicings.length} SHAPES</span></div>
          <p className="chord-panel-copy">Each row is one string; note names mark the exact frets. Every shape includes the chord-defining tones, and any omitted tones are listed.</p>
          {chordVoicings.length ? <div className="chord-voicing-list">
            {chordVoicings.map((voicing, index) => {
              const stringOrder = tuning.map((_, stringIndex) => stringIndex).reverse();
              const window = POSITION_WINDOWS.find((item) => item.label === voicing.position) ?? POSITION_WINDOWS[0];
              const fretColumns = window.start === 0
                ? [1, 2, 3, 4]
                : Array.from({ length: window.end - window.start + 1 }, (_, fretIndex) => window.start + fretIndex);
              const stringPositions = stringOrder.map((stringIndex) => {
                const fret = voicing.frets[stringIndex];
                return `${tuning.length - stringIndex} ${noteNameForMidi(tuning[stringIndex])} ${fret === null ? 'muted' : fret === 0 ? 'open' : `fret ${fret}`}`;
              });
              const fretPattern = stringOrder.map((stringIndex) => voicing.frets[stringIndex] === null ? '×' : voicing.frets[stringIndex]).join(' · ');
              const barreDescription = voicing.barre
                ? `Barre option: fret ${voicing.barre.fret}, strings ${tuning.length - voicing.barre.stringIndices[0]}–${tuning.length - voicing.barre.stringIndices[voicing.barre.stringIndices.length - 1]}`
                : 'No barre shown';
              return <article className="chord-voicing-card" key={`${voicing.name}-${index}`}>
                <div className="voicing-card-heading"><div><b>{voicing.name}</b><span>{voicing.position} · {voicing.inversion}</span></div><span>0{index + 1}</span></div>
                <div className="voicing-diagram" role="img" aria-label={`${voicing.name}, ${voicing.position}; ${stringPositions.join(', ')}; ${barreDescription}`} style={{ '--voicing-frets': fretColumns.length } as CSSProperties}>
                  <div className="voicing-fret-header"><span className="voicing-string-name">STRING</span><span className="voicing-fret-label">O/×</span>{fretColumns.map((fret) => <span key={fret} className="voicing-fret-label">{fret}</span>)}</div>
                  {stringOrder.map((stringIndex) => {
                    const selectedFret = voicing.frets[stringIndex];
                    const barreRow = voicing.barre?.stringIndices.indexOf(stringIndex) ?? -1;
                    const barreLength = voicing.barre?.stringIndices.length ?? 0;
                    return <div className="voicing-string-row" key={stringIndex}>
                      <span className="voicing-string-name">{tuning.length - stringIndex} {noteNameForMidi(tuning[stringIndex])}</span>
                      <span className={`voicing-string-status${selectedFret === null ? ' is-muted' : selectedFret === 0 ? ' is-open' : ''}`}>{selectedFret === null ? '×' : selectedFret === 0 ? 'O' : ''}</span>
                      {fretColumns.map((fret) => {
                        const note = selectedFret === fret
                          ? voicing.notes.find((item) => item.stringIndex === stringIndex && item.fret === fret)
                          : undefined;
                        const noteInterval = note
                          ? quality.intervals.find((interval) => interval % 12 === note.interval) ?? note.interval
                          : undefined;
                        const noteName = noteInterval === undefined ? '' : spellChordTone(root, noteInterval, quality.suffix);
                        const isBarreFret = fret === voicing.barre?.fret && barreRow >= 0;
                        const barreClass = isBarreFret
                          ? `${barreRow > 0 ? ' barre-up' : ''}${barreRow < barreLength - 1 ? ' barre-down' : ''}`
                          : '';
                        return <span key={fret} className={`voicing-cell${barreClass}`}>{note && <span className="voicing-dot" title={`${noteName} · ${note.label}`}>{noteName}</span>}</span>;
                      })}
                    </div>;
                  })}
                </div>
                <p className="voicing-tone-coverage"><span>VOICING TONES</span><b>{voicing.includedTones.join(' · ')}</b><small>{voicing.omittedTones.length ? `Omits ${voicing.omittedTones.join(' · ')}` : 'Includes every chord tone'}</small></p>
                <p className="voicing-fingering"><span>FRETS · 1ST STRING TO LOWEST</span><b>{fretPattern}</b><small>{barreDescription}</small></p>
                <div className="voicing-actions"><button type="button" data-audio-control onClick={() => { void playNotes(voicing.notes.map((note) => note.midi)); }}>Strum</button><button type="button" data-audio-control onClick={() => { void playNotes(voicing.notes.map((note) => note.midi), true); }}>Arpeggiate</button></div>
              </article>;
            })}
          </div> : <p className="empty-result">No compact voicing found in this tuning. Try another tuning or use the note picker below.</p>}
        </section>
      </div>

      <div className="chord-tools-grid">
        <section className="chord-studio-panel chord-identify" aria-labelledby="chord-identify-title">
          <div className="section-title"><div><span className="eyebrow">REVERSE FINDER</span><h2 id="chord-identify-title">Identify a chord</h2></div><button className="text-action" onClick={() => setSelectedPositions([])}>Clear notes</button></div>
          <p className="chord-panel-copy">Select one fret per string to see possible chord names and inversions.</p>
          <div className="chord-picker-scroll">
            <div className="chord-picker" role="group" aria-label={`Notes on the ${tuningName} fretboard`}>
              <div className="chord-picker-row chord-picker-heading"><span>STRING</span>{Array.from({ length: 13 }, (_, fret) => <span key={fret}>{fret}</span>)}</div>
              {tuning.map((_, visualIndex) => tuning.length - visualIndex - 1).map((stringIndex) => <div className="chord-picker-row" key={stringIndex}>
                <span className="chord-picker-string">{noteNameForMidi(tuning[stringIndex])}</span>
                {Array.from({ length: 13 }, (_, fret) => {
                  const midi = tuning[stringIndex] + fret;
                  const selected = selectedPositions.includes(`${stringIndex}:${fret}`);
                  return <button type="button" key={fret} className={`chord-picker-note ${selected ? 'selected' : ''}`} onClick={() => togglePickedNote(stringIndex, fret)} aria-label={`${selected ? 'Deselect' : 'Select'} ${noteNameForMidi(midi)} on string ${tuning.length - stringIndex}, fret ${fret}`} aria-pressed={selected}>{noteNameForMidi(midi)}</button>;
                })}
              </div>)}
            </div>
          </div>
          <div className="identify-controls"><span>{pickedNotes.length} NOTES SELECTED</span><div><button className="secondary-button" data-audio-control disabled={!pickedNotes.length} onClick={() => { void playNotes(pickedNotes.map((note) => note.midi)); }}>Hear selected</button><button className="secondary-button" data-audio-control disabled={!pickedNotes.length} onClick={() => { void playNotes(pickedNotes.map((note) => note.midi), true); }}>Arpeggiate</button></div></div>
          <div className="identified-chords" aria-live="polite">
            {pickedNotes.length < 2 ? <span className="empty-result">Choose at least two notes on the neck.</span> : chordMatches.length ? chordMatches.map((match) => <div className="identified-chord" key={match.name}><b>{match.name}</b><small>{match.exact ? 'Exact pitch set' : `Possible match${match.missing.length ? ` · missing ${match.missing.join(', ')}` : ''}${match.extra.length ? ` · extra ${match.extra.join(', ')}` : ''}`}</small></div>) : <span className="empty-result">No close chord match. Try changing one note.</span>}
          </div>
        </section>

        <section className="chord-studio-panel chord-progression" aria-labelledby="chord-progression-title">
          <div className="section-title"><div><span className="eyebrow">PUT CHORDS TOGETHER</span><h2 id="chord-progression-title">Progression builder</h2></div><span>{progression.length} CHORDS</span></div>
          <label className="control-field progression-key"><span>KEY ROOT</span><select value={progressionRoot} onChange={(event) => setProgressionRoot(event.target.value as PitchClass)}>{PITCH_CLASSES.map((note) => <option key={note}>{note}</option>)}</select></label>
          <div className="progression-starters">{PROGRESSION_STARTERS.map((starter) => <button key={starter.name} type="button" onClick={() => loadStarter(starter)}><b>{starter.name}</b><small>{starter.formula}</small></button>)}</div>
          <div className="built-progression" role="group" aria-label="Current chord progression">
            {progression.length ? progression.map((chord, index) => <div className="built-progression-chord" key={`${chord}-${index}`}><span>{String(index + 1).padStart(2, '0')}</span><b>{chord}</b><button type="button" onClick={() => setProgression((current) => current.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Remove ${chord} at position ${index + 1}`}>×</button></div>) : <span className="empty-result">Choose a starter or add chords from the library.</span>}
          </div>
          <div className="progression-actions"><button type="button" className="secondary-button" disabled={!progression.length} onClick={() => setProgression([])}>Clear</button><button type="button" className="primary-button" disabled={!progression.length} onClick={() => onOpenJam(progression.join(' - '))}>Open in Jam Studio <span aria-hidden="true">↗</span></button></div>
        </section>
      </div>

      {audioError && <p className="error-text chord-audio-error" role="alert">{audioError}</p>}
    </main>
  );
}
