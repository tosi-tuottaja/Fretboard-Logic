import { lazy, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  TUNINGS,
  SCALES,
  PITCH_CLASSES,
  identifyChords,
  getScaleNotes,
  mapScaleToFretboard,
  makeCustomTuning,
  noteNameForMidi,
  pitchClassToIndex,
  shouldUseFlats,
  type MappedFretNote,
  type PitchClass,
} from './musicTheory';
import { createAcousticGuitar, type AcousticGuitar } from './acousticGuitar';
import {
  getAudioStatus,
  preloadToneOnIntent,
  preloadToneWhenIdle,
  reportAudioError,
  startToneFromGesture,
  subscribeToAudioStatus,
  type ToneModule,
} from './audioEngine';
import SupportPanel from './SupportPanel';
import './App.css';
import './theme.css';

const JamStudio = lazy(() => import('./JamStudio'));
const ChordStudio = lazy(() => import('./ChordStudio'));
const LearnStudio = lazy(() => import('./LearnStudio'));
const TrainingRoom = lazy(() => import('./TrainingRoom'));

type View = 'home' | 'fretboard' | 'practice' | 'jam' | 'chords' | 'learn';
type DisplayMode = 'interval' | 'note' | 'both';
type FretboardMode = 'scale' | 'chromatic';
type DrillId = 'octave' | 'chord-tones' | 'single-string' | 'b-string' | 'ear';
type Overlay = 'off' | 'C' | 'A' | 'G' | 'E' | 'D' | '3NPS';
type DrillChallenge = { sourceMidi: number; targetPitch: number; targetOffset: number; stringIndex: number; sourceStringIndex: number; sourceFret: number };
type DrillStats = { attempts: number; correct: number; streak: number; bestStreak: number };
type SavedTuning = { name: string; pitches: number[] };

const ROOTS = PITCH_CLASSES;
const INTERVALS = ['R', 'b2', '2', 'b3', '3', '4', 'b5', '5', '#5', '6', 'b7', '7'];
const SCALE_DEGREES = ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', '#5', '6', 'b7', '7'];
const SCALE_DESCRIPTIONS: Record<string, string> = {
  'Ionian (Major)': 'The familiar major sound: bright, settled, and built around a strong tonic.',
  Dorian: 'A minor sound with a raised 6th, often heard in jazz, funk, and modal grooves.',
  Phrygian: 'A dark minor sound defined by its half-step above the tonic.',
  Lydian: 'A bright major sound with a raised 4th and a spacious, floating quality.',
  Mixolydian: 'A major sound with a lowered 7th, central to blues and dominant harmony.',
  'Aeolian (Natural m)': 'The natural minor scale: familiar, moody, and strongly tonic-centered.',
  Locrian: 'A tense, unstable mode with a lowered 2nd and diminished 5th.',
  'Harmonic Minor': 'A minor scale with a raised 7th, creating a strong pull back to the tonic.',
  'Minor Pentatonic': 'A five-note minor framework used widely in blues, rock, and improvisation.',
  'Major Pentatonic': 'A five-note major framework with a clear, open sound and few half-steps.',
  Blues: 'A minor pentatonic foundation with an added blue note for extra tension and release.',
  Altered: 'A dominant scale rich in altered tensions, commonly used over altered seventh chords.',
  'Melodic Minor': 'A minor scale with raised 6th and 7th degrees, useful for modern jazz harmony.',
  'Whole Tone': 'A symmetrical six-note scale made entirely of whole steps, with no strong leading tone.',
  'Diminished (H-W)': 'An eight-note half-whole pattern often used over dominant seventh chords.',
  'Diminished (W-H)': 'An eight-note whole-half pattern with a symmetrical diminished quality.',
};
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
  const [activeView, setActiveView] = useState<View>('home');
  const [root, setRoot] = useState<PitchClass>('A');
  const [scale, setScale] = useState<keyof typeof SCALES>('Ionian (Major)');
  const [scalePreviewPlaying, setScalePreviewPlaying] = useState(false);
  const [scalePreviewStep, setScalePreviewStep] = useState<number | null>(null);
  const [tuningName, setTuningName] = useState('Standard E');
  const [savedTunings, setSavedTunings] = useState<SavedTuning[]>(() => readStorage('jammatrix-custom-tunings', []));
  const [fretboardMode, setFretboardMode] = useState<FretboardMode>('scale');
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
  const [stats, setStats] = useState<DrillStats>(() => readStorage('jammatrix-drill-stats', { attempts: 0, correct: 0, streak: 0, bestStreak: 0 }));
  const [progression, setProgression] = useState(() => readStorage('jammatrix-progression', 'Am - F - C - G'));
  const [jamProgression, setJamProgression] = useState('Am - F - C - G');
  const [customName, setCustomName] = useState('My tuning');
  const [customPitches, setCustomPitches] = useState('40, 45, 50, 55, 59, 64');
  const [customError, setCustomError] = useState('');
  const [showCustomBuilder, setShowCustomBuilder] = useState(false);
  const [droneOn, setDroneOn] = useState(false);
  const [metronomeOn, setMetronomeOn] = useState(false);
  const [bpm, setBpm] = useState(90);
  const synthRef = useRef<AcousticGuitar | null>(null);
  const toneModuleRef = useRef<ToneModule | null>(null);
  const droneRef = useRef<InstanceType<ToneModule['Synth']> | null>(null);
  const metronomeRef = useRef<InstanceType<ToneModule['Synth']> | null>(null);
  const scalePreviewTimersRef = useRef<number[]>([]);
  const audioSequenceTimersRef = useRef<number[]>([]);
  const scalePreviewRunRef = useRef(0);
  const audioStatus = useSyncExternalStore(subscribeToAudioStatus, getAudioStatus, getAudioStatus);

  const tuning = savedTunings.find((item) => item.name === tuningName)?.pitches ?? TUNINGS[tuningName] ?? TUNINGS['Standard E'];
  const fretboard = useMemo(() => [...mapScaleToFretboard(tuning, root, scale, 24)].reverse(), [tuning, root, scale]);
  const selectedMidi = useMemo(() => selectedNotes.map((key) => {
    const [stringIndex, fret] = key.split(':').map(Number);
    return tuning[stringIndex] + fret;
  }), [selectedNotes, tuning]);
  const chordMatches = useMemo(() => identifyChords(selectedMidi), [selectedMidi]);
  const progressionAnalysis = useMemo(() => analyzeProgression(progression, root, scale), [progression, root, scale]);
  const targetLabel = challenge ? noteNameForMidi(challenge.targetPitch) : '';
  const scaleIntervals = SCALES[scale];
  const scaleNotes = getScaleNotes(root, scaleIntervals, shouldUseFlats(root, scale));
  const scalePreviewOffsets = [...scaleIntervals, 12];
  const scalePreviewNotes = [...scaleNotes, scaleNotes[0] ?? root];
  const scaleRootMidi = 60 + pitchClassToIndex(root);
  const scalePreviewMidi = scalePreviewStep === null ? null : scaleRootMidi + scalePreviewOffsets[scalePreviewStep];

  useEffect(() => {
    preloadToneWhenIdle();
    const preloadOnFirstPointer = () => {
      window.removeEventListener('touchstart', preloadOnFirstPointer);
      window.removeEventListener('pointerdown', preloadOnFirstPointer);
      preloadToneOnIntent();
    };
    window.addEventListener('touchstart', preloadOnFirstPointer, { once: true, passive: true });
    window.addEventListener('pointerdown', preloadOnFirstPointer, { once: true, passive: true });
    return () => {
      window.removeEventListener('touchstart', preloadOnFirstPointer);
      window.removeEventListener('pointerdown', preloadOnFirstPointer);
    };
  }, []);

  useEffect(() => {
    localStorage.setItem('jammatrix-custom-tunings', JSON.stringify(savedTunings));
    for (const saved of savedTunings) TUNINGS[saved.name] = saved.pitches;
  }, [savedTunings]);

  useEffect(() => {
    localStorage.setItem('jammatrix-drill-stats', JSON.stringify(stats));
  }, [stats]);

  useEffect(() => {
    localStorage.setItem('jammatrix-progression', JSON.stringify(progression));
  }, [progression]);

  useEffect(() => () => {
    scalePreviewRunRef.current += 1;
    scalePreviewTimersRef.current.forEach(window.clearTimeout);
    audioSequenceTimersRef.current.forEach(window.clearTimeout);
    synthRef.current?.dispose();
    droneRef.current?.dispose();
    metronomeRef.current?.dispose();
  }, []);

  useEffect(() => {
    if (!droneOn || !droneRef.current || !toneModuleRef.current) {
      droneRef.current?.triggerRelease();
      return;
    }
    const Tone = toneModuleRef.current;
    droneRef.current.triggerAttack(Tone.Frequency(pitchClassToIndex(root) + 48, 'midi').toFrequency());
    return () => { droneRef.current?.triggerRelease(); };
  }, [droneOn, root]);

  useEffect(() => {
    if (!metronomeOn || !metronomeRef.current) return;
    const timer = window.setInterval(() => metronomeRef.current?.triggerAttackRelease('C6', '32n'), 60000 / bpm);
    metronomeRef.current.triggerAttackRelease('C6', '32n');
    return () => window.clearInterval(timer);
  }, [metronomeOn, bpm]);

  const playNoteWithTone = (Tone: ToneModule, midi: number) => {
    try {
      toneModuleRef.current = Tone;
      if (!synthRef.current) synthRef.current = createAcousticGuitar(Tone, 10);
      synthRef.current.pluckFrequency(Tone.Frequency(midi, 'midi').toFrequency());
    } catch (error) {
      reportAudioError(error, 'Guitar audio could not be played.');
    }
  };

  const playNotes = async (notes: number[], spacing = 0) => {
    const starting = startToneFromGesture();
    if (!starting) return;
    try {
      const Tone = await starting;
      notes.forEach((midi, index) => {
        if (spacing === 0) {
          playNoteWithTone(Tone, midi);
        } else {
          const timer = window.setTimeout(() => {
            playNoteWithTone(Tone, midi);
            audioSequenceTimersRef.current = audioSequenceTimersRef.current.filter((item) => item !== timer);
          }, index * spacing);
          audioSequenceTimersRef.current.push(timer);
        }
      });
    } catch (error) {
      reportAudioError(error, 'Guitar audio could not be played.');
    }
  };

  const playNote = (midi: number) => {
    void playNotes([midi]);
  };

  const toggleDrone = () => {
    if (droneOn) {
      setDroneOn(false);
      return;
    }
    const starting = startToneFromGesture();
    if (!starting) return;
    void starting.then((Tone) => {
      toneModuleRef.current = Tone;
      if (!droneRef.current) droneRef.current = new Tone.Synth({ oscillator: { type: 'triangle' }, envelope: { attack: 0.08, release: 0.4 } }).toDestination();
      setDroneOn(true);
    }).catch((error: unknown) => reportAudioError(error, 'Root drone audio could not be started.'));
  };

  const toggleMetronome = () => {
    if (metronomeOn) {
      setMetronomeOn(false);
      return;
    }
    const starting = startToneFromGesture();
    if (!starting) return;
    void starting.then((Tone) => {
      toneModuleRef.current = Tone;
      if (!metronomeRef.current) metronomeRef.current = new Tone.Synth({ oscillator: { type: 'square' }, envelope: { attack: 0.001, decay: 0.04, sustain: 0, release: 0.01 } }).toDestination();
      setMetronomeOn(true);
    }).catch((error: unknown) => reportAudioError(error, 'Metronome audio could not be started.'));
  };

  const stopScalePreview = () => {
    scalePreviewRunRef.current += 1;
    scalePreviewTimersRef.current.forEach(window.clearTimeout);
    scalePreviewTimersRef.current = [];
    setScalePreviewPlaying(false);
    setScalePreviewStep(null);
  };

  const playScalePreview = async () => {
    stopScalePreview();
    const run = scalePreviewRunRef.current;
    const starting = startToneFromGesture();
    if (!starting) return;
    try {
      const Tone = await starting;
      if (run !== scalePreviewRunRef.current) return;
      toneModuleRef.current = Tone;
      if (!synthRef.current) synthRef.current = createAcousticGuitar(Tone, 10);
      setScalePreviewPlaying(true);
      const sequence = scalePreviewOffsets.map((offset) => scaleRootMidi + offset);
      const stepDuration = 430;
      sequence.forEach((midi, index) => {
        scalePreviewTimersRef.current.push(window.setTimeout(() => {
          if (run !== scalePreviewRunRef.current) return;
          setScalePreviewStep(index);
          playNoteWithTone(Tone, midi);
        }, index * stepDuration));
      });
      scalePreviewTimersRef.current.push(window.setTimeout(() => {
        if (run !== scalePreviewRunRef.current) return;
        scalePreviewTimersRef.current = [];
        setScalePreviewPlaying(false);
        setScalePreviewStep(null);
      }, sequence.length * stepDuration));
    } catch (error) {
      reportAudioError(error, 'Scale preview audio could not be started.');
    }
  };

  const auditionSelectedNotes = (arpeggio: boolean) => {
    const notes = [...selectedMidi].sort((a, b) => a - b);
    if (arpeggio) notes.reverse();
    void playNotes(notes, arpeggio ? 150 : 85);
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
    if (drillId === 'octave' || drillId === 'b-string') playNote(sourceMidi);
    if (drillId === 'ear') void playNotes([sourceMidi, sourceMidi + targetOffset], 420);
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
    setFeedback(correct ? drillId === 'ear' ? `Correct. That was ${INTERVALS[challenge.targetOffset]}.` : 'Correct. Start another challenge when you are ready.' : 'Not quite. Try another fret.');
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
    } catch (error) {
      setCustomError(error instanceof Error ? error.message : 'Could not save this tuning.');
    }
  };

  const getOverlayState = (note: MappedFretNote) => {
    if (fretboardMode === 'chromatic' || overlay === 'off') return '';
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

  // Pointer hover/down or keyboard focus primes the chunk before the click resumes the audio context.
  const preloadAudioForIntent = (target: EventTarget | null) => {
    if (target instanceof Element && target.closest('[data-audio-control]')) preloadToneOnIntent();
  };

  return (
    <div
      className="app"
      onPointerOverCapture={(event) => preloadAudioForIntent(event.target)}
      onPointerDownCapture={(event) => preloadAudioForIntent(event.target)}
      onFocusCapture={(event) => preloadAudioForIntent(event.target)}
    >
      <header className="topbar">
        <button className="brand-mark" onClick={() => { stopScalePreview(); setActiveView('home'); }} aria-label="JamMatrix home">
          <span className="brand-symbol" aria-hidden="true">J</span><span>JamMatrix</span>
        </button>
        <nav className="main-nav" aria-label="Main navigation">
          {(['home', 'practice', 'learn', 'fretboard', 'chords', 'jam'] as View[]).map((view) => <button key={view} className={activeView === view ? 'active' : ''} onClick={() => { if (view !== activeView) stopScalePreview(); setActiveView(view); }}>{view === 'home' ? 'Home' : view === 'fretboard' ? 'Fretboard' : view === 'practice' ? 'Practice' : view === 'learn' ? 'Learn' : view === 'chords' ? 'Chords' : 'Jam Studio'}</button>)}
        </nav>
        <div className="topbar-actions">
          {activeView === 'fretboard' && <button className="icon-button drawer-toggle" onClick={() => setShowControls((value) => !value)} aria-expanded={showControls}>Setup</button>}
        </div>
      </header>

      {audioStatus.message && <div className={`audio-notice ${audioStatus.state}`} role={audioStatus.state === 'error' ? 'alert' : 'status'}>{audioStatus.message}</div>}

      <Suspense fallback={<main className="studio-loading" role="status">Loading studio…</main>}>
        {activeView === 'home' ? <HomePage onNavigate={setActiveView} />
          : activeView === 'practice' ? <TrainingRoom />
          : activeView === 'learn' ? <LearnStudio onNavigate={setActiveView} />
          : activeView === 'chords' ? <ChordStudio onOpenJam={(value) => { setJamProgression(value); setActiveView('jam'); }} />
          : activeView === 'jam' ? <JamStudio initialProgression={jamProgression} />
          : <main className={`workspace ${showTools ? '' : 'tools-hidden'}`}>
        <section className={`setup-drawer ${showControls ? '' : 'collapsed'}`} aria-label="Fretboard setup">
          <div className="drawer-heading"><div><span className="eyebrow">FRETBOARD SETUP</span><h1>Fretboard settings</h1></div></div>
          <div className={`setup-grid ${fretboardMode === 'chromatic' ? 'chromatic-mode' : ''}`}>
            {fretboardMode === 'scale' && <>
              <label className="control-field"><span>ROOT NOTE</span><select value={root} onChange={(event) => { stopScalePreview(); setRoot(event.target.value as PitchClass); }}>{ROOTS.map((item) => <option key={item}>{item}</option>)}</select></label>
              <label className="control-field"><span>SCALE / MODE</span><select value={scale} onChange={(event) => { stopScalePreview(); setScale(event.target.value as keyof typeof SCALES); }}>{Object.keys(SCALES).map((item) => <option key={item}>{item}</option>)}</select></label>
            </>}
            <label className="control-field tuning-field"><span>TUNING</span><select value={tuningName} onChange={(event) => setTuningName(event.target.value)}>{Object.keys(TUNINGS).map((item) => <option key={item}>{item}</option>)}</select><small>{tuning.length} strings · {tuning.map((midi) => noteNameForMidi(midi)).join('  ')}</small></label>
            <div className="custom-tuning-area"><button className="text-action" onClick={() => setShowCustomBuilder((value) => !value)}>＋ {showCustomBuilder ? 'Close custom builder' : 'Build a custom tuning'}</button>
              {showCustomBuilder && <div className="custom-builder"><label className="control-field"><span>NAME</span><input value={customName} onChange={(event) => setCustomName(event.target.value)} /></label><label className="control-field"><span>OPEN STRING MIDI / LOW TO HIGH</span><input value={customPitches} onChange={(event) => setCustomPitches(event.target.value)} /></label><button className="small-button primary" onClick={saveCustomTuning}>SAVE TUNING</button>{customError && <p className="error-text">{customError}</p>}</div>}
            </div>
          </div>
          {fretboardMode === 'scale' && <section className="scale-study" aria-label={`${root} ${scale} scale information`}>
            <div className="scale-study-heading"><div><span className="eyebrow">SCALE STUDY</span><h2>{root} {scale}</h2><p>{SCALE_DESCRIPTIONS[scale] ?? 'A distinct pitch collection with its own interval pattern and character.'}</p></div><div className="scale-study-meta"><span>{scaleIntervals.length} SCALE DEGREES</span><span>{scalePreviewOffsets.length} PREVIEW NOTES</span></div></div>
            <div className="scale-note-row" role="group" aria-label={`${root} ${scale} preview, ${scalePreviewNotes.length} notes ascending to the octave`}>
              {scalePreviewNotes.map((noteName, index) => {
                const isOctave = index === scaleIntervals.length;
                const degree = isOctave ? '8' : SCALE_DEGREES[scalePreviewOffsets[index]];
                const isActive = scalePreviewStep === index;
                return <button className={`scale-note-card ${index === 0 || isOctave ? 'scale-tonic' : ''} ${isActive ? 'scale-preview-active' : ''}`} key={`${noteName}-${index}`} data-audio-control onClick={() => { stopScalePreview(); playNote(scaleRootMidi + scalePreviewOffsets[index]); }} title={`Play ${noteName}, scale degree ${degree}`} aria-current={isActive ? 'step' : undefined}>
                  <span className="scale-note-degree">{degree}</span><b>{noteName}</b>
                </button>;
              })}
            </div>
            <div className="scale-study-footer"><div className="scale-formula"><span>FORMULA</span><b>{scaleIntervals.map((offset) => SCALE_DEGREES[offset]).join(' · ')}</b></div><button className="scale-preview-button" data-audio-control onClick={scalePreviewPlaying ? stopScalePreview : () => { void playScalePreview(); }} aria-label={scalePreviewPlaying ? 'Stop scale preview' : 'Play scale preview'}><span className={scalePreviewPlaying ? 'preview-stop-icon' : 'preview-play-icon'} />{scalePreviewPlaying ? 'STOP PREVIEW' : 'PLAY SCALE'}<small>↑ OCTAVE</small></button></div>
          </section>}
          {fretboardMode === 'scale' && <div className="setup-footer"><div className="segmented" aria-label="Note display">
            {(['interval', 'note', 'both'] as DisplayMode[]).map((mode) => <button key={mode} className={displayMode === mode ? 'selected' : ''} onClick={() => setDisplayMode(mode)}>{mode === 'both' ? 'Hybrid' : mode === 'interval' ? 'Intervals' : 'Notes'}</button>)}
          </div><label className="switch-control"><input type="checkbox" checked={hideOutOfScale} onChange={(event) => setHideOutOfScale(event.target.checked)} /><span className="switch-ui" /> DIM OUTSIDE SCALE</label></div>}
        </section>

        <section className="neck-section">
          <div className="neck-heading"><div><span className="eyebrow">{fretboardMode === 'scale' ? `${root} · ${scale}` : 'CHROMATIC · ALL NOTES'}</span><h2>Fretboard</h2></div><div className="neck-actions"><div className="fretboard-mode" role="group" aria-label="Fretboard view"><button className={fretboardMode === 'scale' ? 'active' : ''} aria-pressed={fretboardMode === 'scale'} onClick={() => setFretboardMode('scale')}>Scale</button><button className={fretboardMode === 'chromatic' ? 'active' : ''} aria-pressed={fretboardMode === 'chromatic'} onClick={() => { stopScalePreview(); setFretboardMode('chromatic'); }}>Chromatic</button></div>{fretboardMode === 'scale' && <label className="overlay-select"><span>POSITION</span><select value={overlay} onChange={(event) => setOverlay(event.target.value as Overlay)}><option value="off">No overlay</option><optgroup label="CAGED positions"><option value="C">C shape · frets 0–4</option><option value="A">A shape · frets 2–6</option><option value="G">G shape · frets 4–8</option><option value="E">E shape · frets 5–9</option><option value="D">D shape · frets 7–11</option></optgroup><option value="3NPS">3 notes per string</option></select></label>}<button className="icon-button drawer-toggle" onClick={() => setShowTools((value) => !value)} aria-label={showTools ? 'Hide practice tools' : 'Show practice tools'} aria-pressed={showTools}>{showTools ? 'Hide tools' : 'Show tools'}</button></div></div>
          <div className="neck-meta"><span className="tuning-chip">{tuningName}</span><span>{tuning.length} STRINGS</span><span>FRETS 0—24</span>{fretboardMode === 'chromatic' && <span className="chromatic-caption">NOTE NAMES</span>}</div>
          <div className="fretboard-scroll"><div className={`fretboard ${fretboardMode === 'chromatic' ? 'chromatic' : ''}`} style={{ '--string-count': tuning.length } as React.CSSProperties}>
            <div className="fret-numbers"><div className="string-label empty-label" />{Array.from({ length: 25 }, (_, fret) => <div key={fret} className={`fret-num ${fret === 0 ? 'nut-col' : ''}`}>{fret}</div>)}</div>
            {fretboard.map((stringFrets, visualIndex) => <div key={stringFrets[0].stringIndex} className="string-row">
              <div className="string-label">{noteNameForMidi(tuning[stringFrets[0].stringIndex])}</div><div className={`string-wire gauge-${visualIndex}`} />
              {stringFrets.map((note) => {
                const noteKey = `${note.stringIndex}:${note.fret}`;
                const visible = fretboardMode === 'chromatic' || note.isInScale || !hideOutOfScale;
                const isScalePreviewNote = scalePreviewMidi === note.midi;
                const noteStyle = fretboardMode === 'chromatic'
                  ? `chromatic-note ${selectedNotes.includes(noteKey) ? 'chosen' : ''}`
                  : `${note.isInScale ? note.degreeFunction ?? 'tension' : 'muted'} ${selectedNotes.includes(noteKey) ? 'chosen' : ''} ${getOverlayState(note)}`;
                return <button key={note.fret} className={`fret-cell ${note.fret === 0 ? 'nut-col' : ''} ${FRET_MARKERS.has(note.fret) || DOUBLE_MARKERS.has(note.fret) ? 'has-marker' : ''} ${getOverlayState(note)} ${isScalePreviewNote ? 'scale-preview-active' : ''}`} data-audio-control onClick={() => handleFretClick(note)} title={`${note.noteName}${note.octave} · ${note.intervalLabel ?? 'outside scale'} · fret ${note.fret}`} aria-label={`${note.noteName}${note.octave}, fret ${note.fret}, string ${note.stringIndex + 1}`} aria-pressed={selectedNotes.includes(noteKey)} aria-current={isScalePreviewNote ? 'step' : undefined}>
                  {(visualIndex === Math.floor(tuning.length / 2) && FRET_MARKERS.has(note.fret)) && <span className="inlay single" />}
                  {(visualIndex === Math.floor(tuning.length / 2) && DOUBLE_MARKERS.has(note.fret)) && <span className="inlay double" />}
                  {visible && <span className={`note-dot ${noteStyle}`}>
                    {fretboardMode === 'chromatic'
                      ? note.noteName
                      : note.isInScale
                      ? displayMode === 'both'
                        ? <>{note.noteName}<small>{note.intervalLabel ?? '·'}</small></>
                        : displayMode === 'note' ? note.noteName : note.intervalLabel
                      : displayMode === 'note' || displayMode === 'both' ? note.noteName : ''}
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
            <div className="challenge-box"><span className="eyebrow">CURRENT CHALLENGE</span><p>{feedback}</p>{challenge && <div className="challenge-target"><span>{drillId === 'octave' || drillId === 'b-string' ? `${noteNameForMidi(challenge.sourceMidi)} · S${tuning.length - challenge.sourceStringIndex} F${challenge.sourceFret}` : drillId === 'chord-tones' ? '3RD / 5TH' : drillId === 'ear' ? 'LISTEN' : INTERVALS[challenge.targetOffset]}</span><b>{drillId === 'octave' ? '→ OCTAVE' : drillId === 'chord-tones' ? '→ IN KEY' : drillId === 'ear' ? '→ FIND LANDING NOTE' : `→ ${targetLabel}`}</b></div>}<button className="primary-button" data-audio-control={drillId === 'octave' || drillId === 'b-string' || drillId === 'ear' ? '' : undefined} onClick={startDrill}>{drillRunning ? 'NEW CHALLENGE' : 'START DRILL'} <span>↗</span></button></div>
            <div className="stats-row"><div><b>{stats.correct}/{stats.attempts}</b><small>HITS</small></div><div><b>{stats.streak}</b><small>STREAK</small></div><div><b>{stats.bestStreak}</b><small>BEST</small></div><button className="reset-stats" title="Reset drill stats" onClick={() => { setStats({ attempts: 0, correct: 0, streak: 0, bestStreak: 0 }); setFeedback('Stats cleared.'); }}>↻</button></div>
          </section>

          <section className="tool-panel chord-panel"><div className="panel-heading"><div><span className="eyebrow">03 / HARMONY</span><h2>Chord finder</h2></div><button className="reset-stats" title="Clear selected notes" onClick={() => setSelectedNotes([])}>×</button></div><p className="tool-caption">Tap notes on the neck to name the shape.</p><div className="chord-results">{selectedNotes.length < 2 ? <span className="empty-result">{selectedNotes.length ? 'Add one more note' : 'No notes selected'}</span> : chordMatches.length ? chordMatches.slice(0, 3).map((match) => <div className="chord-result" key={match.name}><b>{match.name}</b><small>{match.exact ? 'EXACT MATCH' : `${match.quality.toUpperCase()} · CHECK OMITTED TONES`}</small></div>) : <span className="empty-result">No close chord match</span>}</div><div className="selected-count">{selectedNotes.length} NOTE{selectedNotes.length === 1 ? '' : 'S'} SELECTED</div>{selectedNotes.length > 1 && <div className="chord-actions"><button data-audio-control onClick={() => auditionSelectedNotes(false)}>STRUM</button><button data-audio-control onClick={() => auditionSelectedNotes(true)}>ARPEGGIATE</button></div>}</section>

          <section className="tool-panel progression-panel"><div className="panel-heading"><div><span className="eyebrow">04 / PLAY BY EAR</span><h2>Progression desk</h2></div><span className="mini-display">KEY {root}</span></div><label className="progression-input"><span>CHORDS · SEPARATE WITH DASHES</span><input value={progression} onChange={(event) => setProgression(event.target.value)} /></label><div className="progression-flow">{progressionAnalysis.map((chord, index) => <div className="progression-chord" key={`${chord.name}-${index}`}><b>{chord.name}</b><small>{chord.roman}</small></div>)}</div><div className="audio-controls"><button data-audio-control className={droneOn ? 'control-active' : ''} onClick={toggleDrone}><span className="audio-icon">◉</span> {droneOn ? 'DRONE ON' : 'ROOT DRONE'}</button><button data-audio-control className={metronomeOn ? 'control-active' : ''} onClick={toggleMetronome}><span className="audio-icon">◷</span> {metronomeOn ? 'CLICK ON' : 'CLICK OFF'}</button></div>{metronomeOn && <label className="tempo-control"><span>TEMPO</span><input type="range" min="50" max="180" value={bpm} onChange={(event) => setBpm(Number(event.target.value))} /><b>{bpm}</b></label>}</section>

        </aside>}
        </main>}
      </Suspense>
      <footer className="bottom-bar"><span>JAMMATRIX</span><SupportPanel /><span>Practice data stays on this device</span></footer>
    </div>
  );
}

function HomePage({ onNavigate }: { onNavigate: (view: View) => void }) {
  return (
    <main className="home-page">
      <section className="welcome-panel">
        <div className="welcome-copy">
          <div className="hero-kicker"><span className="live-dot" /> A STUDIO FOR YOUR GUITAR PRACTICE</div>
          <h1>A better space<br />to <em>play and grow.</em></h1>
          <p>Build technique, understand the fretboard and harmony, and create backing tracks around the music you want to play.</p>
          <div className="welcome-actions"><button className="primary-button" onClick={() => onNavigate('practice')}>Explore practice <span aria-hidden="true">↗</span></button><button className="secondary-button" onClick={() => onNavigate('jam')}>Create a backing track</button></div>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <svg viewBox="0 0 540 380" role="presentation">
            <defs>
              <linearGradient id="neck-fill" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#285c50" /><stop offset="1" stopColor="#153d38" /></linearGradient>
              <radialGradient id="neck-glow"><stop offset="0" stopColor="#b8e4c9" stopOpacity=".5" /><stop offset="1" stopColor="#b8e4c9" stopOpacity="0" /></radialGradient>
            </defs>
            <circle cx="356" cy="188" r="168" fill="url(#neck-glow)" />
            <path d="M75 82 L482 132 L482 298 L75 247 Z" fill="url(#neck-fill)" stroke="#a9d8bd" strokeOpacity=".38" />
            {[0, 1, 2, 3, 4, 5].map((line) => <path key={`string-${line}`} d={`M82 ${96 + line * 27} L478 ${144 + line * 27}`} stroke="#d7eee0" strokeOpacity={line === 0 ? '.72' : '.38'} strokeWidth={line === 5 ? '2.5' : '1'} />)}
            {[0, 1, 2, 3, 4, 5].map((fret) => <path key={`fret-${fret}`} d={`M${142 + fret * 53} ${90 + fret * 6.5} L${142 + fret * 53} ${255 + fret * 7.2}`} stroke="#d7eee0" strokeOpacity=".24" strokeWidth="1.2" />)}
            <circle cx="302" cy="191" r="13" fill="#b9e2c7" />
            <circle cx="302" cy="191" r="5" fill="#17423b" />
            <circle cx="410" cy="204" r="8" fill="#e9b86a" />
            <circle cx="195" cy="178" r="7" fill="#b9e2c7" fillOpacity=".75" />
          </svg>
          <div className="art-caption"><span>THE NECK, AT A GLANCE</span><strong>Notes · scales · positions</strong></div>
        </div>
      </section>

      <div className="home-section-heading"><div><span className="eyebrow">YOUR WORKSPACE</span><h2>Choose what to work on</h2></div><span className="section-aside">Practice · Learn · Fretboard · Chords · Jam</span></div>
      <section className="home-feature-grid" aria-label="Practice areas">
        <button className="home-feature-card practice-feature" onClick={() => onNavigate('practice')}>
          <span className="feature-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="7.5" /><path d="M12 9v4l2.8 1.8M9 2.5h6M12 2.5v3" /></svg></span>
          <span className="feature-label">01 · BUILD SKILL</span><h3>Practice</h3><p>Guided work on picking, sweep technique, legato, rhythm, and more.</p><span className="feature-link">Explore exercises <b aria-hidden="true">↗</b></span>
        </button>
        <button className="home-feature-card learn-feature" onClick={() => onNavigate('learn')}>
          <span className="feature-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 5.5c2.8-.9 5.5-.5 8 1.2v12c-2.5-1.7-5.2-2.1-8-1.2zM20 5.5c-2.8-.9-5.5-.5-8 1.2v12c2.5-1.7 5.2-2.1 8-1.2z" /><path d="M7 9h2M7 12h2M15 9h2M15 12h2" /></svg></span>
          <span className="feature-label">02 · LEARN MUSIC</span><h3>Learn</h3><p>Clear guitar lessons from first notes and open chords to ear training and harmony.</p><span className="feature-link">Explore the learning path <b aria-hidden="true">↗</b></span>
        </button>
        <button className="home-feature-card jam-feature" onClick={() => onNavigate('jam')}>
          <span className="feature-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 13h2l2-6 3.2 12 3.2-15 3.1 12 2-6H21" /></svg></span>
          <span className="feature-label">03 · MAKE MUSIC</span><h3>Jam Studio</h3><p>Choose a chord progression and shape a track to play along with.</p><span className="feature-link">Create a backing track <b aria-hidden="true">↗</b></span>
        </button>
        <button className="home-feature-card fretboard-feature" onClick={() => onNavigate('fretboard')}>
          <span className="feature-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 4v16M9 4v16M15 4v16M20 4v16M2 8h20M2 13h20M2 18h20" /><circle cx="12" cy="13" r="1.6" /></svg></span>
          <span className="feature-label">04 · FIND YOUR WAY</span><h3>Fretboard</h3><p>Map notes, scales, positions, and chords across the neck.</p><span className="feature-link">Open the fretboard <b aria-hidden="true">↗</b></span>
        </button>
        <button className="home-feature-card chord-feature" onClick={() => onNavigate('chords')}>
          <span className="feature-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 3v18M12 3v18M19 3v18M2 8h20M2 13h20M2 18h20" /><circle cx="5" cy="13" r="1.5" /><circle cx="12" cy="8" r="1.5" /><circle cx="19" cy="18" r="1.5" /></svg></span>
          <span className="feature-label">05 · STUDY HARMONY</span><h3>Chord Studio</h3><p>Learn chord formulas, find voicings, and build progressions.</p><span className="feature-link">Explore chords <b aria-hidden="true">↗</b></span>
        </button>
      </section>

    </main>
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