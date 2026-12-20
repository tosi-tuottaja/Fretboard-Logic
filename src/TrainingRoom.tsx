import { useEffect, useMemo, useRef, useState } from 'react';
import { TUNINGS } from './musicTheory';
import { createAcousticGuitar, type AcousticGuitar } from './acousticGuitar';
import { reportAudioError, startToneFromGesture } from './audioEngine';

type Skill = 'Sweep picking' | 'Alternate picking' | 'Legato' | 'String crossing' | 'Bends & vibrato' | 'Rhythm';
type Level = 'Beginner' | 'Intermediate' | 'Advanced';
type Position = { string: number; fret: number };
type Exercise = {
  id: string;
  title: string;
  skill: Skill;
  level: Level;
  tempo: number;
  focus: string;
  positions: Position[];
};

const EXERCISES: Exercise[] = [
  { id: 'sweep-minor-three', title: 'Three-string minor triad', skill: 'Sweep picking', level: 'Beginner', tempo: 60, focus: 'Use one controlled downstroke across the strings, then reverse with an upstroke.', positions: [{ string: 0, fret: 5 }, { string: 1, fret: 3 }, { string: 2, fret: 2 }, { string: 1, fret: 3 }, { string: 0, fret: 5 }] },
  { id: 'sweep-major-three', title: 'Three-string major triad', skill: 'Sweep picking', level: 'Beginner', tempo: 60, focus: 'Keep each note separate. Release each fretting finger as the next note sounds.', positions: [{ string: 0, fret: 8 }, { string: 1, fret: 7 }, { string: 2, fret: 5 }, { string: 1, fret: 7 }, { string: 0, fret: 8 }] },
  { id: 'sweep-minor-five', title: 'Five-string minor arpeggio', skill: 'Sweep picking', level: 'Intermediate', tempo: 72, focus: 'Use a light rake on the ascent and economy of motion on the return.', positions: [{ string: 0, fret: 5 }, { string: 1, fret: 3 }, { string: 2, fret: 2 }, { string: 3, fret: 2 }, { string: 4, fret: 1 }, { string: 5, fret: 0 }, { string: 4, fret: 1 }, { string: 3, fret: 2 }, { string: 2, fret: 2 }, { string: 1, fret: 3 }, { string: 0, fret: 5 }] },
  { id: 'sweep-major-five', title: 'Five-string major arpeggio', skill: 'Sweep picking', level: 'Intermediate', tempo: 72, focus: 'Mute each note as you move to prevent notes from ringing together.', positions: [{ string: 0, fret: 8 }, { string: 1, fret: 7 }, { string: 2, fret: 5 }, { string: 3, fret: 5 }, { string: 4, fret: 5 }, { string: 5, fret: 3 }, { string: 4, fret: 5 }, { string: 3, fret: 5 }, { string: 2, fret: 5 }, { string: 1, fret: 7 }, { string: 0, fret: 8 }] },
  { id: 'sweep-diminished', title: 'Diminished triad across six strings', skill: 'Sweep picking', level: 'Advanced', tempo: 80, focus: 'Keep the fretting hand relaxed through the changing string groups.', positions: [{ string: 0, fret: 7 }, { string: 1, fret: 5 }, { string: 2, fret: 3 }, { string: 3, fret: 1 }, { string: 4, fret: 0 }, { string: 5, fret: 1 }, { string: 4, fret: 0 }, { string: 3, fret: 1 }, { string: 2, fret: 3 }, { string: 1, fret: 5 }, { string: 0, fret: 7 }] },
  { id: 'sweep-dominant-seven', title: 'Six-string dominant seventh', skill: 'Sweep picking', level: 'Advanced', tempo: 80, focus: 'Accent the first note of each group without increasing pick tension.', positions: [{ string: 0, fret: 3 }, { string: 1, fret: 2 }, { string: 2, fret: 0 }, { string: 3, fret: 0 }, { string: 4, fret: 0 }, { string: 5, fret: 1 }, { string: 4, fret: 0 }, { string: 3, fret: 0 }, { string: 2, fret: 0 }, { string: 1, fret: 2 }, { string: 0, fret: 3 }] },
  { id: 'alternate-eighths', title: 'Even eighth notes', skill: 'Alternate picking', level: 'Beginner', tempo: 70, focus: 'Use a steady down-up motion and keep the pick travel small.', positions: Array.from({ length: 16 }, (_, index) => ({ string: 0, fret: [5, 7, 8, 7][index % 4] })) },
  { id: 'alternate-string-crossing', title: 'Two-string crossing', skill: 'Alternate picking', level: 'Intermediate', tempo: 80, focus: 'Keep the alternate-picking motion consistent while crossing strings.', positions: [0, 1, 2, 3, 0, 1, 2, 3].flatMap((fret) => [{ string: 1, fret: fret + 5 }, { string: 0, fret: fret + 5 }]) },
  { id: 'alternate-triplets', title: 'Sixteenth-note triplet accents', skill: 'Alternate picking', level: 'Advanced', tempo: 84, focus: 'Move the accent through each three-note group without changing the pulse.', positions: Array.from({ length: 18 }, (_, index) => ({ string: 0, fret: [5, 7, 8, 10, 8, 7][index % 6] })) },
  { id: 'legato-hammer-pull', title: 'Hammer-ons and pull-offs', skill: 'Legato', level: 'Beginner', tempo: 60, focus: 'Pick the first note of each group; sound the following notes with the fretting hand.', positions: [5, 7, 8, 7, 5, 7, 8, 7].map((fret) => ({ string: 1, fret })) },
  { id: 'legato-three-note', title: 'Three-note-per-string legato', skill: 'Legato', level: 'Intermediate', tempo: 72, focus: 'Keep volume even between picked notes, hammer-ons, and pull-offs.', positions: [5, 7, 8, 5, 7, 8, 5, 7, 8].map((fret, index) => ({ string: Math.floor(index / 3), fret })) },
  { id: 'legato-wide', title: 'Wide interval legato', skill: 'Legato', level: 'Advanced', tempo: 66, focus: 'Reach gradually and avoid squeezing the neck between wide stretches.', positions: [5, 9, 7, 10, 5, 9, 7, 10].map((fret, index) => ({ string: index % 2, fret })) },
  { id: 'crossing-two-strings', title: 'Two-string sequence', skill: 'String crossing', level: 'Beginner', tempo: 65, focus: 'Let the picking hand move between strings with a relaxed, repeatable path.', positions: [0, 2, 4, 2, 0, 2, 4, 2].flatMap((fret) => [{ string: 2, fret: fret + 2 }, { string: 1, fret: fret + 3 }]) },
  { id: 'crossing-skips', title: 'Skipping a string', skill: 'String crossing', level: 'Intermediate', tempo: 72, focus: 'Mute the skipped string with both hands as you move across the neck.', positions: [0, 2, 4, 2, 0, 2, 4, 2].flatMap((fret) => [{ string: 3, fret: fret + 2 }, { string: 1, fret: fret + 3 }]) },
  { id: 'crossing-wide-skips', title: 'Wide string skips', skill: 'String crossing', level: 'Advanced', tempo: 76, focus: 'Keep the picking path economical while muting the strings between each note.', positions: [0, 2, 4, 2, 0, 2, 4, 2].flatMap((fret) => [{ string: 4, fret: fret + 1 }, { string: 1, fret: fret + 3 }]) },
  { id: 'bends-target', title: 'Bend to a target pitch', skill: 'Bends & vibrato', level: 'Beginner', tempo: 56, focus: 'Play the target note first, then bend up to match its pitch.', positions: [{ string: 1, fret: 5 }, { string: 1, fret: 7 }, { string: 1, fret: 5 }, { string: 1, fret: 7 }] },
  { id: 'bends-vibrato', title: 'Sustained bend and vibrato', skill: 'Bends & vibrato', level: 'Intermediate', tempo: 54, focus: 'Use your wrist for a controlled bend and keep the vibrato centered on pitch.', positions: [{ string: 1, fret: 8 }, { string: 1, fret: 10 }, { string: 1, fret: 8 }, { string: 1, fret: 10 }] },
  { id: 'bends-release', title: 'Bend, hold, and release', skill: 'Bends & vibrato', level: 'Advanced', tempo: 52, focus: 'Reach the pitch in time, hold it steady, then release without pulling the string sharp.', positions: [{ string: 1, fret: 10 }, { string: 1, fret: 12 }, { string: 1, fret: 10 }, { string: 1, fret: 12 }] },
  { id: 'rhythm-subdivision', title: 'Subdivision control', skill: 'Rhythm', level: 'Beginner', tempo: 65, focus: 'Count the beat evenly while switching between quarter, eighth, and sixteenth notes.', positions: [0, 3, 5, 7, 5, 3, 0, 3].map((fret) => ({ string: 0, fret })) },
  { id: 'rhythm-syncopation', title: 'Syncopated accents', skill: 'Rhythm', level: 'Intermediate', tempo: 72, focus: 'Keep the underlying pulse steady while placing accents between the main beats.', positions: [5, 5, 7, 5, 8, 5, 7, 5].map((fret) => ({ string: 0, fret })) },
  { id: 'rhythm-accent', title: 'Accent displacement', skill: 'Rhythm', level: 'Advanced', tempo: 80, focus: 'Keep the pulse steady as the accent shifts across the phrase.', positions: [5, 7, 8, 10, 8, 7, 5, 7, 8, 10, 12, 10].map((fret) => ({ string: 0, fret })) },
];

const SKILLS: Array<'All skills' | Skill> = ['All skills', 'Sweep picking', 'Alternate picking', 'Legato', 'String crossing', 'Bends & vibrato', 'Rhythm'];
const LEVELS: Array<'All levels' | Level> = ['All levels', 'Beginner', 'Intermediate', 'Advanced'];

function Tablature({ title, positions, activePosition }: { title: string; positions: Position[]; activePosition: number | null }) {
  const stringOrder = [5, 4, 3, 2, 1, 0];
  const labels = ['e', 'B', 'G', 'D', 'A', 'E'];
  const left = 64;
  const step = 54;
  const top = 32;
  const rowGap = 28;
  const width = Math.max(500, left + positions.length * step + 18);
  const height = top + (stringOrder.length - 1) * rowGap + 34;

  return (
    <figure className="tablature-card">
      <figcaption className="tab-heading"><span>GUITAR TAB</span><span>STANDARD TUNING · 6 STRINGS</span></figcaption>
      <div className="tab-scroll">
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${title} tablature`}>
          {positions.map((_, index) => index === activePosition ? (
            <rect key={`active-${index}`} className="tab-active-step" x={left + index * step + 6} y="12" width={step - 12} height={height - 24} rx="10" />
          ) : null)}
          {stringOrder.map((string, row) => {
            const y = top + row * rowGap;
            return <g key={string}>
              <text className="tab-string-label" x="25" y={y + 5} textAnchor="middle">{labels[row]}</text>
              <line className="tab-string-line" x1={left - 8} y1={y} x2={width - 12} y2={y} strokeWidth={1 + (5 - row) * 0.18} />
            </g>;
          })}
          {positions.map((position, index) => {
            const x = left + index * step + step / 2;
            const row = stringOrder.indexOf(position.string);
            const y = top + row * rowGap;
            const active = index === activePosition;
            return <g key={`${position.string}-${position.fret}-${index}`} className={active ? 'tab-note active' : 'tab-note'}>
              <rect x={x - 16} y={y - 13} width="32" height="26" rx="7" />
              <text x={x} y={y + 5} textAnchor="middle">{position.fret}</text>
            </g>;
          })}
        </svg>
      </div>
    </figure>
  );
}

function readCompleted(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem('jammatrix-completed-exercises') ?? '[]');
    return Array.isArray(value) && value.every((item) => typeof item === 'string') ? value : [];
  } catch {
    return [];
  }
}

export default function TrainingRoom() {
  const [skill, setSkill] = useState<(typeof SKILLS)[number]>('Sweep picking');
  const [level, setLevel] = useState<(typeof LEVELS)[number]>('All levels');
  const [exerciseId, setExerciseId] = useState(EXERCISES[0].id);
  const [tempo, setTempo] = useState(EXERCISES[0].tempo);
  const [completed, setCompleted] = useState(readCompleted);
  const [isPlaying, setIsPlaying] = useState(false);
  const [activePosition, setActivePosition] = useState<number | null>(null);
  const [audioError, setAudioError] = useState('');
  const synthRef = useRef<AcousticGuitar | null>(null);
  const timersRef = useRef<number[]>([]);

  const visibleExercises = useMemo(() => EXERCISES.filter((exercise) =>
    (skill === 'All skills' || exercise.skill === skill) && (level === 'All levels' || exercise.level === level),
  ), [skill, level]);
  const exercise = EXERCISES.find((item) => item.id === exerciseId) ?? visibleExercises[0] ?? EXERCISES[0];

  useEffect(() => {
    window.localStorage.setItem('jammatrix-completed-exercises', JSON.stringify(completed));
  }, [completed]);

  useEffect(() => () => {
    timersRef.current.forEach(window.clearTimeout);
    synthRef.current?.dispose();
  }, []);

  const stopPreview = () => {
    timersRef.current.forEach(window.clearTimeout);
    timersRef.current = [];
    setIsPlaying(false);
    setActivePosition(null);
  };

  const selectFilter = (nextSkill: (typeof SKILLS)[number], nextLevel: (typeof LEVELS)[number]) => {
    const nextExercise = EXERCISES.find((item) =>
      (nextSkill === 'All skills' || item.skill === nextSkill) && (nextLevel === 'All levels' || item.level === nextLevel),
    );
    setSkill(nextSkill);
    setLevel(nextLevel);
    if (nextExercise) {
      setExerciseId(nextExercise.id);
      setTempo(nextExercise.tempo);
      stopPreview();
    }
  };

  const playPreview = async () => {
    stopPreview();
    setAudioError('');
    const starting = startToneFromGesture();
    if (!starting) {
      setAudioError('Audio is loading. Try again when it finishes.');
      return;
    }
    try {
      const Tone = await starting;
      if (!synthRef.current) synthRef.current = createAcousticGuitar(Tone, 6);
      const stepMs = 60000 / tempo / 2;
      exercise.positions.forEach((position, index) => {
        const timer = window.setTimeout(() => {
          const midi = TUNINGS['Standard E'][position.string] + position.fret;
          synthRef.current?.pluckFrequency(Tone.Frequency(midi, 'midi').toFrequency());
          setActivePosition(index);
          if (index === exercise.positions.length - 1) {
            const finishTimer = window.setTimeout(() => {
              setIsPlaying(false);
              setActivePosition(null);
            }, stepMs);
            timersRef.current.push(finishTimer);
          }
        }, index * stepMs);
        timersRef.current.push(timer);
      });
      setIsPlaying(true);
    } catch (error) {
      setAudioError(error instanceof Error ? error.message : 'Audio could not be started.');
      reportAudioError(error, 'Exercise preview audio could not be started.');
    }
  };

  const markComplete = () => {
    setCompleted((current) => current.includes(exercise.id) ? current : [...current, exercise.id]);
  };

  return (
    <main className="training-page">
      <header className="feature-heading">
        <div><span className="eyebrow">PRACTICE LIBRARY</span><h1>Build your technique</h1><p>Choose a focus, follow the tab, and work at your own tempo.</p></div>
        <div className="practice-summary"><b>{completed.length}</b><span>exercises completed</span></div>
      </header>

      <div className="training-filters">
        <label className="level-select"><span>SKILL</span><select value={skill} onChange={(event) => selectFilter(event.target.value as (typeof SKILLS)[number], level)}>{SKILLS.map((item) => <option key={item}>{item}</option>)}</select></label>
        <label className="level-select"><span>LEVEL</span><select value={level} onChange={(event) => selectFilter(skill, event.target.value as (typeof LEVELS)[number])}>{LEVELS.map((item) => <option key={item}>{item}</option>)}</select></label>
        <span className="exercise-count">{visibleExercises.length} exercises</span>
      </div>

      <div className="training-layout">
        <section className="exercise-list" aria-label="Exercises">
          <div className="section-title"><h2>Exercises</h2><span>{visibleExercises.length} available</span></div>
          {visibleExercises.length === 0 && <p className="empty-result">No exercises match these filters.</p>}
          {visibleExercises.map((item) => <button key={item.id} className={`exercise-card ${exercise.id === item.id ? 'active' : ''}`} aria-pressed={exercise.id === item.id} onClick={() => { stopPreview(); setExerciseId(item.id); setTempo(item.tempo); }}>
            <span className="exercise-card-top"><b>{item.title}</b><span className={`level-badge ${item.level.toLowerCase()}`}>{item.level}</span></span>
            <span className="exercise-card-meta">{item.skill} <i>·</i> {item.tempo} BPM {completed.includes(item.id) && <b className="completed-mark">Completed</b>}</span>
          </button>)}
        </section>

        <section className="exercise-detail">
          <div className="section-title"><div><span className="eyebrow">{exercise.skill.toUpperCase()} · {exercise.level.toUpperCase()}</span><h2>{exercise.title}</h2></div><span className="detail-tempo">{tempo} BPM</span></div>
          <p className="exercise-focus">{exercise.focus}</p>
          <Tablature title={exercise.title} positions={exercise.positions} activePosition={activePosition} />
          <div className="practice-controls">
            <label className="tempo-control"><span>TEMPO</span><input type="range" min="40" max="180" value={tempo} onChange={(event) => setTempo(Number(event.target.value))} /><b>{tempo}</b></label>
            <div className="practice-buttons"><button className="primary-button" data-audio-control onClick={isPlaying ? stopPreview : playPreview}>{isPlaying ? 'Stop preview' : 'Play preview'}</button><button className="secondary-button" onClick={markComplete}>{completed.includes(exercise.id) ? 'Completed' : 'Mark complete'}</button></div>
          </div>
          {audioError && <p className="error-text">{audioError}</p>}
        </section>
      </div>
    </main>
  );
}
