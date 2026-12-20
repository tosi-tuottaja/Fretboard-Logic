import { useEffect, useRef, useState } from 'react';
import { createAcousticGuitar, type AcousticGuitar } from './acousticGuitar';
import { reportAudioError, startToneFromGesture, type ToneModule } from './audioEngine';
import { CHORD_TYPES, getScaleNotes, PITCH_CLASSES, pitchClassToIndex, SCALES, shouldUseFlats, type PitchClass } from './musicTheory';

type Chord = { name: string; root: number; notes: number[] };
type JamStyle = 'Rock' | 'Metal' | 'Blues' | 'Pop' | 'Ambient' | 'Punk';
type Instruments = {
  kick: InstanceType<ToneModule['MembraneSynth']>;
  snare: InstanceType<ToneModule['NoiseSynth']>;
  hat: InstanceType<ToneModule['MetalSynth']>;
  bass: AcousticGuitar;
  chords: AcousticGuitar;
};
type MixLevels = { drums: number; bass: number; chords: number };

const STYLE_OPTIONS: JamStyle[] = ['Rock', 'Metal', 'Blues', 'Pop', 'Ambient', 'Punk'];
const ROOT_OPTIONS = PITCH_CLASSES;
const CHORD_QUALITIES = [
  { name: 'Major', suffix: '' },
  { name: 'Minor', suffix: 'm' },
  { name: '7th', suffix: '7' },
  { name: 'Major 7th', suffix: 'maj7' },
  { name: 'Minor 7th', suffix: 'm7' },
  { name: 'Sus 2', suffix: 'sus2' },
  { name: 'Sus 4', suffix: 'sus4' },
  { name: 'Power chord', suffix: '5' },
];
const PRESETS = [
  { name: 'Minor rock', progression: 'Am - F - C - G' },
  { name: 'Open road', progression: 'Em - C - G - D' },
  { name: 'Blues in A', progression: 'A7 - D7 - A7 - E7' },
  { name: 'Heavy riff', progression: 'E5 - G5 - A5 - E5' },
];
type ScaleName = keyof typeof SCALES;
type ScaleBackingChord = { degree: number; quality: string };
const SCALE_BACKING_PATTERNS: Record<ScaleName, ScaleBackingChord[]> = {
  'Ionian (Major)': [{ degree: 0, quality: '' }, { degree: 4, quality: '' }, { degree: 5, quality: 'm' }, { degree: 3, quality: '' }],
  Dorian: [{ degree: 0, quality: 'm' }, { degree: 3, quality: '' }, { degree: 0, quality: 'm' }, { degree: 6, quality: '' }],
  Phrygian: [{ degree: 0, quality: 'm' }, { degree: 1, quality: '' }, { degree: 0, quality: 'm' }, { degree: 1, quality: '' }],
  Lydian: [{ degree: 0, quality: '' }, { degree: 1, quality: '' }, { degree: 0, quality: '' }, { degree: 1, quality: '' }],
  Mixolydian: [{ degree: 0, quality: '' }, { degree: 6, quality: '' }, { degree: 3, quality: '' }, { degree: 0, quality: '' }],
  'Aeolian (Natural m)': [{ degree: 0, quality: 'm' }, { degree: 5, quality: '' }, { degree: 2, quality: '' }, { degree: 6, quality: '' }],
  Locrian: [{ degree: 0, quality: 'dim' }, { degree: 1, quality: '' }, { degree: 0, quality: 'dim' }, { degree: 1, quality: '' }],
  'Harmonic Minor': [{ degree: 0, quality: 'm' }, { degree: 3, quality: 'm' }, { degree: 4, quality: '' }, { degree: 0, quality: 'm' }],
  'Minor Pentatonic': [{ degree: 0, quality: 'm' }, { degree: 2, quality: 'sus4' }, { degree: 0, quality: 'm' }, { degree: 2, quality: 'sus4' }],
  'Major Pentatonic': [{ degree: 0, quality: '' }, { degree: 3, quality: 'sus4' }, { degree: 0, quality: '' }, { degree: 3, quality: 'sus4' }],
  Blues: [{ degree: 0, quality: '7' }, { degree: 2, quality: '7' }, { degree: 0, quality: '7' }, { degree: 4, quality: '7' }],
  Altered: [{ degree: 0, quality: '7alt' }, { degree: 0, quality: '7alt' }, { degree: 0, quality: '7alt' }, { degree: 0, quality: '7alt' }],
  'Melodic Minor': [{ degree: 0, quality: 'm' }, { degree: 3, quality: '' }, { degree: 4, quality: '' }, { degree: 0, quality: 'm' }],
  'Whole Tone': [{ degree: 0, quality: 'aug' }, { degree: 1, quality: 'aug' }, { degree: 0, quality: 'aug' }, { degree: 1, quality: 'aug' }],
  'Diminished (H-W)': [{ degree: 0, quality: '7b9' }, { degree: 0, quality: '7b9' }, { degree: 0, quality: '7b9' }, { degree: 0, quality: '7b9' }],
  'Diminished (W-H)': [{ degree: 0, quality: 'dim7' }, { degree: 0, quality: 'dim7' }, { degree: 0, quality: 'dim7' }, { degree: 0, quality: 'dim7' }],
};

function parseChord(token: string): Chord | null {
  const match = token.trim().match(/^([A-G](?:#|b)?)([^/]*)(?:\/([A-G](?:#|b)?))?$/i);
  if (!match) return null;
  const rootName = match[1][0].toUpperCase() + match[1].slice(1);
  const pitch = pitchClassToIndex(rootName as PitchClass);
  const suffix = match[2].toLowerCase();
  const normalizedSuffix = suffix === '+' ? 'aug' : suffix || 'maj';
  const chordType = CHORD_TYPES.find((item) => item.suffix.toLowerCase() === normalizedSuffix);
  if (!chordType) return null;
  const chordRoot = 36 + pitch;
  const bassPitch = match[3] ? pitchClassToIndex(`${match[3][0].toUpperCase()}${match[3].slice(1)}` as PitchClass) : pitch;
  return {
    name: token.trim(),
    root: 36 + bassPitch,
    notes: chordType.intervals.map((interval) => chordRoot + 12 + interval),
  };
}

function makeInstruments(Tone: ToneModule): Instruments {
  const bass = createAcousticGuitar(Tone, 3);
  const chords = createAcousticGuitar(Tone, 8);
  return {
    kick: new Tone.MembraneSynth({ pitchDecay: 0.04, octaves: 5, oscillator: { type: 'sine' }, envelope: { attack: 0.001, decay: 0.32, sustain: 0, release: 0.12 } }).toDestination(),
    snare: new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 0.13, sustain: 0, release: 0.02 } }).toDestination(),
    hat: new Tone.MetalSynth({ envelope: { attack: 0.001, decay: 0.07, release: 0.01 }, harmonicity: 5.1, modulationIndex: 32, resonance: 4000, octaves: 1.5 }).toDestination(),
    bass,
    chords,
  };
}

function applyMixLevels(instruments: Instruments, levels: MixLevels) {
  instruments.kick.volume.value = levels.drums;
  instruments.snare.volume.value = levels.drums;
  instruments.hat.volume.value = levels.drums;
  instruments.bass.setVolume(levels.bass);
  instruments.chords.setVolume(levels.chords);
}

function pluckChord(guitar: AcousticGuitar, frequencies: number[], time: number) {
  frequencies.forEach((frequency, index) => {
    guitar.pluckFrequency(frequency, time + index * 0.018);
  });
}

export default function JamStudio({ initialProgression = 'Am - F - C - G' }: { initialProgression?: string }) {
  const [progression, setProgression] = useState(initialProgression);
  const [chordRoot, setChordRoot] = useState('A');
  const [chordQuality, setChordQuality] = useState('m');
  const [backingRoot, setBackingRoot] = useState<PitchClass>('A');
  const [backingScale, setBackingScale] = useState<ScaleName>('Aeolian (Natural m)');
  const [style, setStyle] = useState<JamStyle>('Rock');
  const [tempo, setTempo] = useState(96);
  const [barsPerChord, setBarsPerChord] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState('');
  const [mixLevels, setMixLevels] = useState<MixLevels>({ drums: -8, bass: -8, chords: -8 });
  const instrumentsRef = useRef<Instruments | null>(null);
  const toneRef = useRef<ToneModule | null>(null);
  const loopRef = useRef<InstanceType<ToneModule['Loop']> | null>(null);

  const progressionTokens = progression.split(/[-,|]+/).map((token) => token.trim()).filter(Boolean);
  const chords = progressionTokens.map(parseChord);
  const hasInvalidChord = chords.some((chord) => chord === null);
  const validChords = chords.filter((chord): chord is Chord => chord !== null);

  useEffect(() => {
    if (instrumentsRef.current) applyMixLevels(instrumentsRef.current, mixLevels);
  }, [mixLevels]);

  useEffect(() => () => {
    toneRef.current?.Transport.stop();
    toneRef.current?.Transport.cancel(0);
    const instruments = instrumentsRef.current;
    if (instruments) {
      loopRef.current?.dispose();
      instruments.kick.dispose();
      instruments.snare.dispose();
      instruments.hat.dispose();
      instruments.bass.dispose();
      instruments.chords.dispose();
    }
  }, []);

  const stop = () => {
    toneRef.current?.Transport.stop();
    toneRef.current?.Transport.cancel(0);
    loopRef.current?.dispose();
    loopRef.current = null;
    setPlaying(false);
  };

  const start = async () => {
    setError('');
    if (hasInvalidChord || !validChords.length) {
      setError('Remove or correct invalid chords before starting the track.');
      return;
    }
    const starting = startToneFromGesture();
    if (!starting) {
      setError('Audio is loading. Try again when it finishes.');
      return;
    }
    try {
      const Tone = await starting;
      toneRef.current = Tone;
      const instruments = instrumentsRef.current ?? makeInstruments(Tone);
      instrumentsRef.current = instruments;
      applyMixLevels(instruments, mixLevels);
      stop();
      Tone.Transport.bpm.value = tempo;
      const totalSteps = validChords.length * barsPerChord * 8;
      Tone.Transport.loop = true;
      Tone.Transport.loopEnd = `${validChords.length * barsPerChord}m`;
      let step = 0;
      loopRef.current = new Tone.Loop((time) => {
        const chordIndex = Math.floor(step / (barsPerChord * 8)) % validChords.length;
        const stepInBar = step % 8;
        const chord = validChords[chordIndex];
        if (step % (barsPerChord * 8) === 0) {
          const chordFrequencies = chord.notes.map((midi) => Tone.Frequency(midi, 'midi').toFrequency());
          pluckChord(instruments.chords, chordFrequencies, time);
        }

        const isMetal = style === 'Metal';
        const isPunk = style === 'Punk';
        const isAmbient = style === 'Ambient';
        const kickBeat = isMetal || isPunk ? stepInBar % 2 === 0 : style === 'Pop' ? stepInBar === 0 || stepInBar === 5 : stepInBar === 0 || stepInBar === 4;
        const snareBeat = style === 'Blues' ? stepInBar === 4 : stepInBar === 2 || stepInBar === 6;
        const hatBeat = style === 'Blues' ? [0, 3, 4, 7].includes(stepInBar) : isMetal || isPunk ? true : stepInBar % 2 === 0;
        if (!isAmbient && kickBeat) instruments.kick.triggerAttackRelease('C1', '8n', time, 0.75);
        if (!isAmbient && snareBeat) instruments.snare.triggerAttackRelease('8n', time, 0.42);
        if (!isAmbient && hatBeat) instruments.hat.triggerAttackRelease(style === 'Blues' ? '8n' : '16n', time, style === 'Blues' ? 0.22 : 0.3);

        if (stepInBar === 0 || stepInBar === 4 || (isMetal && stepInBar % 2 === 0)) {
          const bassNote = chord.root + (stepInBar === 4 && style !== 'Ambient' ? 12 : 0);
          instruments.bass.pluckFrequency(Tone.Frequency(bassNote, 'midi').toFrequency(), time);
        }
        step = (step + 1) % totalSteps;
      }, '8n').start(0);
      Tone.Transport.start();
      setPlaying(true);
    } catch (audioError) {
      setError(audioError instanceof Error ? audioError.message : 'Audio could not be started.');
      reportAudioError(audioError, 'Jam Studio audio could not be started.');
    }
  };

  const testSound = async () => {
    setError('');
    const starting = startToneFromGesture();
    if (!starting) {
      setError('Audio is loading. Try again when it finishes.');
      return;
    }
    try {
      const Tone = await starting;
      toneRef.current = Tone;
      const instruments = instrumentsRef.current ?? makeInstruments(Tone);
      instrumentsRef.current = instruments;
      applyMixLevels(instruments, mixLevels);
      const testChord = [57, 60, 64].map((midi) => Tone.Frequency(midi, 'midi').toFrequency());
      pluckChord(instruments.chords, testChord, Tone.now());
    } catch (audioError) {
      setError(audioError instanceof Error ? audioError.message : 'Audio could not be started.');
      reportAudioError(audioError, 'Jam Studio test sound could not be started.');
    }
  };

  const updateMixLevel = (channel: keyof MixLevels, value: number) => {
    setMixLevels((current) => ({ ...current, [channel]: value }));
  };

  const addChord = () => {
    const chordName = `${chordRoot}${chordQuality}`;
    setProgression((current) => current.trim() ? `${current.trim()} - ${chordName}` : chordName);
    setError('');
  };

  const removeChord = (index: number) => {
    setProgression(progressionTokens.filter((_, tokenIndex) => tokenIndex !== index).join(' - '));
    setError('');
  };

  const loadScaleBacking = () => {
    const scaleNotes = getScaleNotes(backingRoot, SCALES[backingScale], shouldUseFlats(backingRoot, backingScale));
    const scaleProgression = SCALE_BACKING_PATTERNS[backingScale]
      .map(({ degree, quality }) => `${scaleNotes[degree] ?? backingRoot}${quality}`)
      .join(' - ');
    setProgression(scaleProgression);
    setError('');
  };

  return (
    <main className="jam-page">
      <header className="feature-heading">
        <div><span className="eyebrow">JAM STUDIO</span><h1>Build a backing track</h1><p>Choose a progression, set the feel, and play over your own loop.</p></div>
        <span className={`jam-status ${playing ? 'on' : ''}`} aria-live="polite">{playing ? 'Playing' : 'Ready'}</span>
      </header>

      <div className="jam-layout">
        <section className="jam-controls">
          <div className="section-title"><div><h2>Chord progression</h2><p>Choose chords to build your loop.</p></div><span>{progressionTokens.length} {progressionTokens.length === 1 ? 'chord' : 'chords'}</span></div>
          <div className="chord-sequence" role="list" aria-label="Current chord progression">
            {progressionTokens.map((token, index) => {
              const isValid = parseChord(token) !== null;
              return <div key={`${token}-${index}`} className={`sequence-chord ${isValid ? '' : 'invalid'}`} role="listitem">
                <span>{index + 1}</span><b>{token}</b>
                <button type="button" disabled={playing} onClick={() => removeChord(index)} aria-label={`Remove ${token} at position ${index + 1}`}>×</button>
              </div>;
            })}
            {!progressionTokens.length && <span className="empty-result">Add a chord to begin.</span>}
          </div>

          <div className="chord-builder">
            <label className="control-field"><span>ROOT</span><select value={chordRoot} disabled={playing} onChange={(event) => setChordRoot(event.target.value)}>{ROOT_OPTIONS.map((note) => <option key={note}>{note}</option>)}</select></label>
            <label className="control-field"><span>TYPE</span><select value={chordQuality} disabled={playing} onChange={(event) => setChordQuality(event.target.value)}>{CHORD_QUALITIES.map((quality) => <option key={quality.name} value={quality.suffix}>{quality.name}</option>)}</select></label>
            <button type="button" className="secondary-button add-chord-button" disabled={playing} onClick={addChord}>Add {chordRoot}{chordQuality || ''}<span aria-hidden="true">+</span></button>
          </div>

          <details className="progression-options">
            <summary>Start from a preset</summary>
            <div className="preset-list">{PRESETS.map((preset) => <button key={preset.name} disabled={playing} onClick={() => { setProgression(preset.progression); setError(''); }}><b>{preset.name}</b><small>{preset.progression}</small></button>)}</div>
          </details>

          <details className="scale-backing-options">
            <summary>Build a backing for a scale</summary>
            <div className="scale-backing-builder">
              <label className="control-field"><span>ROOT</span><select value={backingRoot} disabled={playing} onChange={(event) => setBackingRoot(event.target.value as PitchClass)}>{ROOT_OPTIONS.map((note) => <option key={note}>{note}</option>)}</select></label>
              <label className="control-field"><span>SCALE</span><select value={backingScale} disabled={playing} onChange={(event) => setBackingScale(event.target.value as ScaleName)}>{Object.keys(SCALES).map((scaleName) => <option key={scaleName}>{scaleName}</option>)}</select></label>
              <button type="button" className="primary-button scale-backing-load" disabled={playing} onClick={loadScaleBacking}>Load {backingRoot} {backingScale} backing</button>
            </div>
          </details>

          <details className="manual-progression">
            <summary>Enter progression manually</summary>
            <label className="control-field"><span>CHORDS</span><input value={progression} disabled={playing} onChange={(event) => { setProgression(event.target.value); setError(''); }} placeholder="Am - F - C - G" /><small>Separate chord names with dashes, commas, or vertical bars.</small></label>
          </details>

          <div className="jam-settings">
            <label className="control-field"><span>FEEL</span><select value={style} disabled={playing} onChange={(event) => setStyle(event.target.value as JamStyle)}>{STYLE_OPTIONS.map((item) => <option key={item}>{item}</option>)}</select></label>
            <label className="control-field"><span>BARS PER CHORD</span><select value={barsPerChord} disabled={playing} onChange={(event) => setBarsPerChord(Number(event.target.value))}><option value={1}>1 bar</option><option value={2}>2 bars</option><option value={4}>4 bars</option></select></label>
            <label className="tempo-control jam-tempo"><span>TEMPO</span><input type="range" min="50" max="180" disabled={playing} value={tempo} onChange={(event) => setTempo(Number(event.target.value))} /><b>{tempo} BPM</b></label>
          </div>

          <details className="mix-options">
            <summary>Adjust mix</summary>
            <div className="jam-mix">
              <label className="mix-channel"><span className="mix-icon">D</span><span className="mix-label"><b>Drums</b><small>{style === 'Ambient' ? 'Not used in this style' : style + ' pattern'}</small></span><input aria-label="Drums level" type="range" min="-30" max="0" value={mixLevels.drums} onChange={(event) => updateMixLevel('drums', Number(event.target.value))} /><output>{mixLevels.drums} dB</output></label>
              <label className="mix-channel"><span className="mix-icon">B</span><span className="mix-label"><b>Bass</b><small>Root-note line</small></span><input aria-label="Bass level" type="range" min="-30" max="0" value={mixLevels.bass} onChange={(event) => updateMixLevel('bass', Number(event.target.value))} /><output>{mixLevels.bass} dB</output></label>
              <label className="mix-channel"><span className="mix-icon">C</span><span className="mix-label"><b>Chords</b><small>Progression voicings</small></span><input aria-label="Chords level" type="range" min="-30" max="0" value={mixLevels.chords} onChange={(event) => updateMixLevel('chords', Number(event.target.value))} /><output>{mixLevels.chords} dB</output></label>
            </div>
          </details>

          <div className="jam-actions"><button className="primary-button" data-audio-control onClick={playing ? stop : start}>{playing ? 'Stop track' : 'Start jam'}<span>{playing ? '■' : '▶'}</span></button><button className="secondary-button" data-audio-control disabled={playing} onClick={testSound}>Test sound</button></div>
          {error && <p className="error-text" role="alert">{error}</p>}
        </section>

        <section className="jam-arrangement" aria-label="Track overview">
          <div className="section-title"><div><span className="eyebrow">{style} · {tempo} BPM</span><h2>Your loop</h2></div><span>{validChords.length * barsPerChord} bars</span></div>
          <div className="arrangement-track" aria-label="Chord arrangement">
            {chords.map((chord, index) => chord ? <div key={`${chord.name}-${index}`} className="arrangement-chord"><b>{chord.name}</b><span>{barsPerChord} {barsPerChord === 1 ? 'bar' : 'bars'}</span><div className="measure-bars">{Array.from({ length: barsPerChord }, (_, bar) => <i key={bar} />)}</div></div> : null)}
            {!validChords.length && <span className="empty-result">Your chords will appear here.</span>}
          </div>
          <p className="jam-note">Acoustic guitar-model tones are generated in your browser.</p>
          <details className="jam-help">
            <summary>Quick help: improvising</summary>
            <ul>
              <li>Start with the root or a note from the current chord.</li>
              <li>Connect chord tones with nearby scale notes.</li>
              <li>Repeat a short phrase, vary it, and leave space.</li>
            </ul>
          </details>
        </section>
      </div>
    </main>
  );
}
