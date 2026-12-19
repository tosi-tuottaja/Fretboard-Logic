import { useEffect, useMemo, useRef, useState } from 'react';
import * as Tone from 'tone';
import {
  TUNINGS,
  SCALES,
  identifyChords,
  mapScaleToFretboard,
  makeCustomTuning,
  noteNameForMidi,
  pitchClassToIndex,
  type MappedFretNote,
  type PitchClass,
} from './musicTheory';
import './App.css';

type Theme = 'clean-dark' | 'y2k-2002' | 'winamp-lime';
type DisplayMode = 'interval' | 'note' | 'both';
type DrillId = 'octave' | 'chord-tones' | 'single-string' | 'b-string' | 'ear';
type Overlay = 'off' | 'C' | 'A' | 'G' | 'E' | 'D' | '3NPS';
type DrillChallenge = { sourceMidi: number; targetPitch: number; targetOffset: number; stringIndex: number; sourceStringIndex: number; sourceFret: number };
type DrillStats = { attempts: number; correct: number; streak: number; bestStreak: number };
type SavedTuning = { name: string; pitches: number[] };

const ROOTS: PitchClass[] = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const INTERVALS = ['R', 'b2', '2', 'b3', '3', '4', 'b5', '5', '#5', '6', 'b7', '7'];
const FRET_MARKERS = new Set([3, 5, 7, 9, 15, 17, 19, 21]);
const DOUBLE_MARKERS = new Set([12, 24]);
const DRILLS: { id: DrillId; rank: string; title: string; detail: string }[] = [
  { id: 'octave', rank: '01', title: 'Root & octave snap', detail: 'Find the octave of a low-string root.' },
  { id: 'chord-tones', rank: '02', title: 'Thirds & fifths', detail: 'Land on a 3rd or 5th in the active key.' },
  { id: 'single-string', rank: '03', title: 'Single-string run', detail: 'Find a requested degree on one string.' },
  { id: 'b-string', rank: '04', title: 'B-string shift', detail: 'Cross the G-to-B boundary by ear and eye.' },
  { id: 'ear', rank: '05', title: 'Interval ear check', detail: 'Hear a root and locate the landing note.' },
];
const SHAPE_WINDOWS: Record<Exclude<Overlay, 'off' | '3NPS'>, [number, number]> = {
  C: [0, 4], A: [2, 6], G: [4, 8], E: [5, 9], D: [7, 11],
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) as T : fallback;
  } catch {
    return fallback;
  }
}

function App() {
  const [theme, setTheme] = useState<Theme>(() => readStorage('fretboard-theme', 'clean-dark'));
  const [root, setRoot] = useState<PitchClass>('A');
  const [scale, setScale] = useState<keyof typeof SCALES>('Ionian (Major)');
  const [tuningName, setTuningName] = useState('Standard E');
  const [savedTunings, setSavedTunings] = useState<SavedTuning[]>(() => readStorage('fretboard-custom-tunings', []));
  const [displayMode, setDisplayMode] = useState<DisplayMode>('interval');
  const [hideOutOfScale, setHideOutOfScale] = useState(false);
  const [overlay, setOverlay] = useState<Overlay>('off');
  const [showControls, setShowControls] = useState(true);
  const [showTools, setShowTools] = useState(true);
  const [selectedNotes, setSelectedNotes] = useState<string[]>([]);
  const [drillId, setDrillId] = useState<DrillId>('octave');
  const [drillRunning, setDrillRunning] = useState(false);
  const [challenge, setChallenge] = useState<DrillChallenge | null>(null);
  const [feedback, setFeedback] = useState('Choose a drill, then start a round.');
  const [stats, setStats] = useState<DrillStats>(() => readStorage('fretboard-drill-stats', { attempts: 0, correct: 0, streak: 0, bestStreak: 0 }));
  const [progression, setProgression] = useState(() => readStorage('fretboard-progression', 'Am - F - C - G'));
  const [customName, setCustomName] = useState('My tuning');
  const [customPitches, setCustomPitches] = useState('40, 45, 50, 55, 59, 64');
  const [customError, setCustomError] = useState('');
  const [showCustomBuilder, setShowCustomBuilder] = useState(false);
  const [soundMuted, setSoundMuted] = useState(true);
  const [droneOn, setDroneOn] = useState(false);
  const [metronomeOn, setMetronomeOn] = useState(false);
  const [bpm, setBpm] = useState(90);
  const [marquee, setMarquee] = useState(false);
  const synthRef = useRef<Tone.PluckSynth | null>(null);
  const droneRef = useRef<Tone.Synth | null>(null);
  const uiSynthRef = useRef<Tone.Synth | null>(null);
  const metronomeRef = useRef<Tone.Synth | null>(null);

  const tuning = savedTunings.find((item) => item.name === tuningName)?.pitches ?? TUNINGS[tuningName] ?? TUNINGS['Standard E'];
  const fretboard = useMemo(() => [...mapScaleToFretboard(tuning, root, scale, 24)].reverse(), [tuning, root, scale]);
  const selectedMidi = useMemo(() => selectedNotes.map((key) => {
    const [stringIndex, fret] = key.split(':').map(Number);
    return tuning[stringIndex] + fret;
  }), [selectedNotes, tuning]);
  const chordMatches = useMemo(() => identifyChords(selectedMidi), [selectedMidi]);
  const progressionAnalysis = useMemo(() => analyzeProgression(progression, root, scale), [progression, root, scale]);
  const targetLabel = challenge ? noteNameForMidi(challenge.targetPitch) : '';

  useEffect(() => {
    localStorage.setItem('fretboard-theme', JSON.stringify(theme));
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('fretboard-custom-tunings', JSON.stringify(savedTunings));
    for (const saved of savedTunings) TUNINGS[saved.name] = saved.pitches;
  }, [savedTunings]);

  useEffect(() => {
    localStorage.setItem('fretboard-drill-stats', JSON.stringify(stats));
  }, [stats]);

  useEffect(() => {
    localStorage.setItem('fretboard-progression', JSON.stringify(progression));
  }, [progression]);

  useEffect(() => {
    if (!droneOn) {
      droneRef.current?.triggerRelease();
      return;
    }
    void Tone.start().then(() => {
      if (!droneRef.current) droneRef.current = new Tone.Synth({ oscillator: { type: 'triangle' }, envelope: { attack: 0.08, release: 0.4 } }).toDestination();
      droneRef.current.triggerAttack(Tone.Frequency(pitchClassToIndex(root as PitchClass) + 48, 'midi').toFrequency());
    });
    return () => { droneRef.current?.triggerRelease(); };
  }, [droneOn, root]);

  useEffect(() => {
    if (!metronomeOn) return;
    let timer: number | undefined;
    let cancelled = false;
    void Tone.start().then(() => {
      if (cancelled) return;
      if (!metronomeRef.current) metronomeRef.current = new Tone.Synth({ oscillator: { type: 'square' }, envelope: { attack: 0.001, decay: 0.04, sustain: 0, release: 0.01 } }).toDestination();
      timer = window.setInterval(() => metronomeRef.current?.triggerAttackRelease('C6', '32n'), 60000 / bpm);
      metronomeRef.current.triggerAttackRelease('C6', '32n');
    });
    return () => { cancelled = true; if (timer !== undefined) window.clearInterval(timer); };
  }, [metronomeOn, bpm]);

  const playUiFx = async () => {
    if (soundMuted) return;
    await Tone.start();
    if (!uiSynthRef.current) uiSynthRef.current = new Tone.Synth({ oscillator: { type: 'square' }, envelope: { attack: 0.002, decay: 0.04, sustain: 0, release: 0.02 } }).toDestination();
    uiSynthRef.current.triggerAttackRelease('C7', '64n');
  };

  const playNote = async (midi: number) => {
    await Tone.start();
    if (!synthRef.current) synthRef.current = new Tone.PluckSynth({ attackNoise: 1.2, dampening: 3200, resonance: 0.96 }).toDestination();
    synthRef.current.triggerAttackRelease(Tone.Frequency(midi, 'midi').toFrequency(), '2n');
  };

  const auditionSelectedNotes = (arpeggio: boolean) => {
    const notes = [...selectedMidi].sort((a, b) => a - b);
    if (arpeggio) notes.reverse();
    notes.forEach((midi, index) => window.setTimeout(() => { void playNote(midi); }, index * (arpeggio ? 150 : 85)));
  };

  const startDrill = () => {
    const third = SCALES[scale].includes(3) ? 3 : 4;
    const earIntervals = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    const offset = drillId === 'single-string' ? [0, 2, 3, 4, 5, 7, 9, 10, 11][Math.floor(Math.random() * 9)] : drillId === 'b-string' ? [3, 4, 7][Math.floor(Math.random() * 3)] : drillId === 'ear' ? earIntervals[Math.floor(Math.random() * earIntervals.length)] : 0;
    const sourceString = drillId === 'b-string' ? Math.max(0, tuning.length - 3) : Math.max(0, tuning.length - 6) + Math.floor(Math.random() * Math.min(3, tuning.length));
    const rootFret = (pitchClassToIndex(root) - (tuning[sourceString] % 12) + 12) % 12;
    const sourceFret = drillId === 'b-string' ? rootFret : 3 + Math.floor(Math.random() * 7);
    const sourceMidi = drillId === 'ear' ? pitchClassToIndex(root) + 48 : tuning[sourceString] + sourceFret;
    const stringIndex = drillId === 'single-string' ? Math.floor(Math.random() * tuning.length) : drillId === 'b-string' ? Math.max(0, tuning.length - 2) : sourceString;
    const chordTones = [third, 7];
    const targetOffset = drillId === 'chord-tones' ? chordTones[Math.floor(Math.random() * chordTones.length)] : offset;
    const targetPitch = drillId === 'octave' ? sourceMidi + 12 : drillId === 'b-string' || drillId === 'ear' ? sourceMidi + targetOffset : pitchClassToIndex(root) + targetOffset + 48;
    setChallenge({ sourceMidi, targetPitch, targetOffset, stringIndex, sourceStringIndex: sourceString, sourceFret });
    setFeedback(drillId === 'octave'
      ? `Find the octave above ${noteNameForMidi(sourceMidi)} on another string. Source: string ${tuning.length - sourceString}, fret ${sourceFret}.`
      : drillId === 'chord-tones'
      ? `Find any 3rd or 5th in ${root} ${scale}.`
      : drillId === 'ear'
      ? 'Listen to the two-note phrase, then find its landing note on the neck.'
      : drillId === 'single-string'
      ? `Find ${INTERVALS[targetOffset]} on string ${tuning.length - stringIndex}.`
      : `From ${noteNameForMidi(sourceMidi)} on G, find ${INTERVALS[targetOffset]} on the B string.`);
    setDrillRunning(true);
    if (drillId === 'octave' || drillId === 'b-string') void playNote(sourceMidi);
    if (drillId === 'ear') {
      void playNote(sourceMidi);
      window.setTimeout(() => { void playNote(sourceMidi + targetOffset); }, 420);
    }
    void playUiFx();
  };

  const handleFretClick = (note: MappedFretNote) => {
    void playNote(note.midi);
    const key = `${note.stringIndex}:${note.fret}`;
    setSelectedNotes((current) => current.includes(key) ? current.filter((value) => value !== key) : [...current, key]);
    if (!drillRunning || !challenge) return;
    const offset = (note.pitchClassIndex - pitchClassToIndex(root) + 12) % 12;
    const third = SCALES[scale].includes(3) ? 3 : 4;
    let correct = false;
    if (drillId === 'octave') correct = note.stringIndex !== challenge.stringIndex && note.midi > challenge.sourceMidi && (note.midi - challenge.sourceMidi) % 12 === 0;
    if (drillId === 'chord-tones') correct = [third, 7].includes(offset);
    if (drillId === 'single-string') correct = note.stringIndex === challenge.stringIndex && offset === challenge.targetOffset;
    if (drillId === 'b-string') correct = note.stringIndex === challenge.stringIndex && offset === challenge.targetOffset;
    if (drillId === 'ear') correct = note.pitchClassIndex === challenge.targetPitch % 12;
    setStats((current) => {
      const streak = correct ? current.streak + 1 : 0;
      return { attempts: current.attempts + 1, correct: current.correct + Number(correct), streak, bestStreak: Math.max(current.bestStreak, streak) };
    });
    setFeedback(correct ? drillId === 'ear' ? `Correct. That was ${INTERVALS[challenge.targetOffset]}.` : 'Nailed it. Keep the neck in your peripheral vision.' : 'Not that spot. Listen once more, then try another fret.');
    if (correct) setChallenge(null);
  };

  const saveCustomTuning = () => {
    setCustomError('');
    try {
      const name = customName.trim();
      const pitches = customPitches.split(/[\s,]+/).filter(Boolean).map(Number);
      if (!name) throw new Error('Give this tuning a name.');
      makeCustomTuning(name, pitches);
      setSavedTunings((current) => [...current.filter((item) => item.name !== name), { name, pitches }]);
      setTuningName(name);
      setShowCustomBuilder(false);
      void playUiFx();
    } catch (error) {
      setCustomError(error instanceof Error ? error.message : 'Could not save this tuning.');
    }
  };

  const getOverlayState = (note: MappedFretNote) => {
    if (overlay === 'off') return '';
    if (overlay === '3NPS') {
      const start = Math.floor(note.fret / 4) * 4;
      const row = fretboard.find((frets) => frets[0].stringIndex === note.stringIndex) ?? [];
      const run = row.filter((item) => item.isInScale && item.fret >= start && item.fret < start + 4).slice(0, 3);
      return run.some((item) => item.fret === note.fret) ? 'overlay-lit' : 'overlay-dim';
    }
    const [min, max] = SHAPE_WINDOWS[overlay];
    const third = SCALES[scale].includes(3) ? 3 : 4;
    const offset = (note.pitchClassIndex - pitchClassToIndex(root) + 12) % 12;
    return [0, third, 7].includes(offset) && note.fret >= min && note.fret <= max ? 'overlay-lit' : 'overlay-dim';
  };

  return (
    <div className={`app theme-${theme}`}>
      <header className="topbar">
        <button className="brand-mark" onClick={() => { setDrillRunning(false); setSelectedNotes([]); }} aria-label="Fretboard Logic home">
          <span className="brand-symbol">FL</span><span>FRETBOARD<span className="brand-light">LOGIC</span></span>
        </button>
        <div className="topbar-status"><span className="live-dot" /> LOCAL SESSION <span className="status-divider">/</span> 24-FRET MAP</div>
        <div className="topbar-actions">
          <label className="theme-picker"><span>SKIN</span><select value={theme} onChange={(event) => { setTheme(event.target.value as Theme); void playUiFx(); }}>
            <option value="clean-dark">Clean dark</option><option value="y2k-2002">Y2K / 2002</option><option value="winamp-lime">Winamp lime</option>
          </select></label>
          <button className={`icon-button sfx-button ${soundMuted ? 'muted' : ''}`} onClick={() => setSoundMuted((value) => !value)} title="Toggle 2000s interface sounds" aria-label="Toggle 2000s interface sounds">{soundMuted ? '2000s SFX MUTED' : 'MUTE 2000s SFX'}</button>
          <button className="icon-button drawer-toggle" onClick={() => setShowControls((value) => !value)} aria-label="Toggle setup drawer">SETUP</button>
        </div>
      </header>

      <div className="status-strip">
        <span className="under-construction">UNDER CONSTRUCTION</span>
        <span className={marquee ? 'ticker ticker-moving' : 'ticker'}>NOW PLAYING: {root} {scale} <i>///</i> BEST VIEWED AT 1024x768 (OR FULLSCREEN 2026) <i>///</i> TRUST YOUR EARS, THEN CHECK THE MAP</span>
        <button className="marquee-toggle" onClick={() => setMarquee((value) => !value)}>{marquee ? 'CRT / MARQUEE ON' : 'CRT / MARQUEE OFF'}</button>
      </div>

      <main className={`workspace ${showTools ? '' : 'tools-hidden'}`}>
        <section className={`setup-drawer ${showControls ? '' : 'collapsed'}`} aria-label="Fretboard setup">
          <div className="drawer-heading"><div><span className="eyebrow">01 / SETUP</span><h1>Map your sound.</h1></div><button className="drawer-close" onClick={() => setShowControls(false)} aria-label="Collapse setup">−</button></div>
          <div className="setup-grid">
            <label className="control-field"><span>ROOT NOTE</span><select value={root} onChange={(event) => setRoot(event.target.value as PitchClass)}>{ROOTS.map((item) => <option key={item}>{item}</option>)}</select></label>
            <label className="control-field"><span>SCALE / MODE</span><select value={scale} onChange={(event) => setScale(event.target.value as keyof typeof SCALES)}>{Object.keys(SCALES).map((item) => <option key={item}>{item}</option>)}</select></label>
            <label className="control-field tuning-field"><span>TUNING</span><select value={tuningName} onChange={(event) => setTuningName(event.target.value)}>{Object.keys(TUNINGS).map((item) => <option key={item}>{item}</option>)}</select><small>{tuning.length} strings · {tuning.map((midi) => noteNameForMidi(midi)).join('  ')}</small></label>
            <div className="custom-tuning-area"><button className="text-action" onClick={() => setShowCustomBuilder((value) => !value)}>＋ {showCustomBuilder ? 'Close custom builder' : 'Build a custom tuning'}</button>
              {showCustomBuilder && <div className="custom-builder"><label className="control-field"><span>NAME</span><input value={customName} onChange={(event) => setCustomName(event.target.value)} /></label><label className="control-field"><span>OPEN STRING MIDI / LOW TO HIGH</span><input value={customPitches} onChange={(event) => setCustomPitches(event.target.value)} /></label><button className="small-button primary" onClick={saveCustomTuning}>SAVE TUNING</button>{customError && <p className="error-text">{customError}</p>}</div>}
            </div>
          </div>
          <div className="setup-footer"><div className="segmented" aria-label="Note display">
            {(['interval', 'note', 'both'] as DisplayMode[]).map((mode) => <button key={mode} className={displayMode === mode ? 'selected' : ''} onClick={() => setDisplayMode(mode)}>{mode === 'both' ? 'Hybrid' : mode === 'interval' ? 'Intervals' : 'Notes'}</button>)}
          </div><label className="switch-control"><input type="checkbox" checked={hideOutOfScale} onChange={(event) => setHideOutOfScale(event.target.checked)} /><span className="switch-ui" /> DIM OUTSIDE SCALE</label></div>
        </section>

        <section className="neck-section">
          <div className="neck-heading"><div><span className="eyebrow">{root} / {scale.toUpperCase()}</span><h2>Fretboard <span className="heading-muted">map</span></h2></div><div className="neck-actions"><label className="overlay-select"><span>OVERLAY</span><select value={overlay} onChange={(event) => setOverlay(event.target.value as Overlay)}><option value="off">Off</option><optgroup label="CAGED positions"><option value="C">C shape · frets 0–4</option><option value="A">A shape · frets 2–6</option><option value="G">G shape · frets 4–8</option><option value="E">E shape · frets 5–9</option><option value="D">D shape · frets 7–11</option></optgroup><option value="3NPS">3 notes / string</option></select></label><button className="icon-button drawer-toggle" onClick={() => setShowTools((value) => !value)} aria-label="Toggle practice tools">TOOLS</button></div></div>
          <div className="neck-meta"><span className="tuning-chip">{tuningName}</span><span>{tuning.length} STRINGS</span><span>FRETS 0—24</span><span className="neck-meta-spacer" /><div className="display-toggle"><button className={displayMode === 'interval' ? 'active' : ''} onClick={() => setDisplayMode('interval')}>DEGREE</button><button className={displayMode === 'note' ? 'active' : ''} onClick={() => setDisplayMode('note')}>NOTE</button><button className={displayMode === 'both' ? 'active' : ''} onClick={() => setDisplayMode('both')}>BOTH</button></div></div>
          <div className="fretboard-scroll"><div className="fretboard" style={{ '--string-count': tuning.length } as React.CSSProperties}>
            <div className="fret-numbers"><div className="string-label empty-label" />{Array.from({ length: 25 }, (_, fret) => <div key={fret} className={`fret-num ${fret === 0 ? 'nut-col' : ''}`}>{fret}</div>)}</div>
            {fretboard.map((stringFrets, visualIndex) => <div key={stringFrets[0].stringIndex} className="string-row">
              <div className="string-label">{noteNameForMidi(tuning[stringFrets[0].stringIndex])}</div><div className={`string-wire gauge-${visualIndex}`} />
              {stringFrets.map((note) => {
                const noteKey = `${note.stringIndex}:${note.fret}`;
                const visible = note.isInScale || !hideOutOfScale;
                const label = displayMode === 'both' ? `${note.noteName}<small>${note.intervalLabel ?? '·'}</small>` : displayMode === 'note' ? note.noteName : note.intervalLabel;
                return <button key={note.fret} className={`fret-cell ${note.fret === 0 ? 'nut-col' : ''} ${FRET_MARKERS.has(note.fret) || DOUBLE_MARKERS.has(note.fret) ? 'has-marker' : ''} ${getOverlayState(note)}`} onClick={() => handleFretClick(note)} title={`${note.noteName}${note.octave} · ${note.intervalLabel ?? 'outside scale'} · fret ${note.fret}`} aria-label={`${note.noteName}${note.octave}, fret ${note.fret}, string ${note.stringIndex + 1}`} aria-pressed={selectedNotes.includes(noteKey)}>
                  {(visualIndex === Math.floor(tuning.length / 2) && FRET_MARKERS.has(note.fret)) && <span className="inlay single" />}
                  {(visualIndex === Math.floor(tuning.length / 2) && DOUBLE_MARKERS.has(note.fret)) && <span className="inlay double" />}
                  {visible && <span className={`note-dot ${note.isInScale ? note.degreeFunction ?? 'tension' : 'muted'} ${selectedNotes.includes(noteKey) ? 'chosen' : ''} ${getOverlayState(note)}`}>
                    {note.isInScale ? label : displayMode === 'note' || displayMode === 'both' ? note.noteName : ''}
                  </span>}
                </button>;
              })}
            </div>)}
          </div></div>
          <div className="neck-footer"><div className="legend"><span className="leg root">ROOT</span><span className="leg third">3RD</span><span className="leg fifth">5TH</span><span className="leg seventh">7TH</span><span className="leg tension">TENSION</span></div><span className="neck-hint">TAP A FRET TO HEAR IT · SELECT NOTES FOR CHORD ID</span></div>
        </section>

        {showTools && <aside className="tool-drawer">
          <section className="tool-panel drill-panel"><div className="panel-heading"><div><span className="eyebrow">02 / PRACTICE</span><h2>Snap drills</h2></div><span className="panel-index">01—05</span></div>
            <div className="drill-list">{DRILLS.map((drill) => <button key={drill.id} className={`drill-item ${drillId === drill.id ? 'active' : ''}`} onClick={() => { setDrillId(drill.id); setDrillRunning(false); setChallenge(null); setFeedback('Ready when you are.'); }}><span className="drill-rank">{drill.rank}</span><span className="drill-copy"><b>{drill.title}</b><small>{drill.detail}</small></span><span className="drill-arrow">↗</span></button>)}</div>
            <div className="challenge-box"><span className="eyebrow">CURRENT CHALLENGE</span><p>{feedback}</p>{challenge && <div className="challenge-target"><span>{drillId === 'octave' || drillId === 'b-string' ? `${noteNameForMidi(challenge.sourceMidi)} · S${tuning.length - challenge.sourceStringIndex} F${challenge.sourceFret}` : drillId === 'chord-tones' ? '3RD / 5TH' : drillId === 'ear' ? 'LISTEN' : INTERVALS[challenge.targetOffset]}</span><b>{drillId === 'octave' ? '→ OCTAVE' : drillId === 'chord-tones' ? '→ IN KEY' : drillId === 'ear' ? '→ FIND LANDING NOTE' : `→ ${targetLabel}`}</b></div>}<button className="primary-button" onClick={startDrill}>{drillRunning ? 'NEW CHALLENGE' : 'START DRILL'} <span>↗</span></button></div>
            <div className="stats-row"><div><b>{stats.correct}/{stats.attempts}</b><small>HITS</small></div><div><b>{stats.streak}</b><small>STREAK</small></div><div><b>{stats.bestStreak}</b><small>BEST</small></div><button className="reset-stats" title="Reset drill stats" onClick={() => { setStats({ attempts: 0, correct: 0, streak: 0, bestStreak: 0 }); setFeedback('Stats cleared.'); }}>↻</button></div>
          </section>

          <section className="tool-panel chord-panel"><div className="panel-heading"><div><span className="eyebrow">03 / HARMONY</span><h2>Chord finder</h2></div><button className="reset-stats" title="Clear selected notes" onClick={() => setSelectedNotes([])}>×</button></div><p className="tool-caption">Tap notes on the neck to name the shape.</p><div className="chord-results">{selectedNotes.length < 2 ? <span className="empty-result">{selectedNotes.length ? 'Add one more note' : 'No notes selected'}</span> : chordMatches.length ? chordMatches.slice(0, 3).map((match) => <div className="chord-result" key={match.name}><b>{match.name}</b><small>{match.exact ? 'EXACT MATCH' : `${match.quality.toUpperCase()} · CHECK OMITTED TONES`}</small></div>) : <span className="empty-result">No close chord match</span>}</div><div className="selected-count">{selectedNotes.length} NOTE{selectedNotes.length === 1 ? '' : 'S'} SELECTED</div>{selectedNotes.length > 1 && <div className="chord-actions"><button onClick={() => auditionSelectedNotes(false)}>STRUM</button><button onClick={() => auditionSelectedNotes(true)}>ARPEGGIATE</button></div>}</section>

          <section className="tool-panel progression-panel"><div className="panel-heading"><div><span className="eyebrow">04 / PLAY BY EAR</span><h2>Progression desk</h2></div><span className="mini-display">KEY {root}</span></div><label className="progression-input"><span>CHORDS · SEPARATE WITH DASHES</span><input value={progression} onChange={(event) => setProgression(event.target.value)} /></label><div className="progression-flow">{progressionAnalysis.map((chord, index) => <div className="progression-chord" key={`${chord.name}-${index}`}><b>{chord.name}</b><small>{chord.roman}</small></div>)}</div><div className="audio-controls"><button className={droneOn ? 'control-active' : ''} onClick={() => setDroneOn((value) => !value)}><span className="audio-icon">◉</span> {droneOn ? 'DRONE ON' : 'ROOT DRONE'}</button><button className={metronomeOn ? 'control-active' : ''} onClick={() => setMetronomeOn((value) => !value)}><span className="audio-icon">◷</span> {metronomeOn ? 'CLICK ON' : 'CLICK OFF'}</button></div>{metronomeOn && <label className="tempo-control"><span>TEMPO</span><input type="range" min="50" max="180" value={bpm} onChange={(event) => setBpm(Number(event.target.value))} /><b>{bpm}</b></label>}</section>

          <section className="guestbook-panel"><span className="eyebrow">PATCH NOTES / 2026</span><p>Practice locally. Your tunings and streaks stay in this browser.</p><span className="hit-counter"><b>{String(stats.attempts).padStart(6, '0')}</b> NECK HITS</span><span className="best-viewed">BEST VIEWED WITH SOUND OFF</span></section>
        </aside>}
      </main>
      <footer className="bottom-bar"><span>FRETBOARD LOGIC <b>0.9</b></span><span>OFFLINE READY <i>●</i> LOCAL SAVE ENABLED</span><button onClick={() => { setShowTools((value) => !value); window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }); }}>{showTools ? 'HIDE PRACTICE DRAWER' : 'SHOW PRACTICE DRAWER'} <b>↑</b></button></footer>
    </div>
  );
}

function analyzeProgression(input: string, root: PitchClass, scaleName: keyof typeof SCALES) {
  const scaleSteps = SCALES[scaleName];
  const romans = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
  return input.split(/[-,|]+/).map((token) => token.trim()).filter(Boolean).map((token) => {
    const parsed = token.match(/^([A-G](?:#|b)?)(.*)$/i);
    if (!parsed) return { name: token, roman: '?' };
    const note = parsed[1][0].toUpperCase() + parsed[1].slice(1);
    let pitch: number;
    try { pitch = pitchClassToIndex(note as PitchClass); } catch { return { name: token, roman: '?' }; }
    const offset = (pitch - pitchClassToIndex(root) + 12) % 12;
    const degree = scaleSteps.indexOf(offset);
    const isMinor = /m(?!aj)/i.test(parsed[2]) || /dim/i.test(parsed[2]);
    return { name: token, roman: degree < 0 ? '?' : `${isMinor ? romans[degree].toLowerCase() : romans[degree]}${/dim/i.test(parsed[2]) ? '°' : ''}` };
  });
}

export default App;