import { useState } from 'react';

type View = 'practice' | 'fretboard' | 'chords' | 'jam';
type Level = 'Beginner' | 'Developing' | 'Advanced' | 'Expert';
type LearningLesson = {
  id: string;
  level: Level;
  title: string;
  focus: string;
  steps: string[];
  practice: string[];
  takeaway: string;
  tools: { label: string; view: View }[];
};

const LEVELS: { name: Level; description: string }[] = [
  { name: 'Beginner', description: 'Find your way around' },
  { name: 'Developing', description: 'Connect notes and chords' },
  { name: 'Advanced', description: 'Hear and shape harmony' },
  { name: 'Expert', description: 'Control musical direction' },
];

const LESSONS: LearningLesson[] = [
  {
    id: 'notes-on-neck',
    level: 'Beginner',
    title: 'Know the strings, then find notes',
    focus: 'A small set of landmarks makes the whole neck easier to learn.',
    steps: [
      'Standard tuning, from the thickest string to the thinnest, is E A D G B E.',
      'Each fret raises a note by one semitone. At fret 12, the note names repeat an octave higher.',
      'Learn a few anchors first: low E, fret 3 is G; A string, fret 3 is C. Find those same notes elsewhere.',
    ],
    practice: [
      'Play each open string slowly and say its name before you play it.',
      'Find every C on the neck using the chromatic fretboard view.',
    ],
    takeaway: 'The neck is a repeating map. Learn landmarks, then connect the spaces between them.',
    tools: [{ label: 'Open chromatic fretboard', view: 'fretboard' }],
  },
  {
    id: 'open-chords',
    level: 'Beginner',
    title: 'Open chords: your first song vocabulary',
    focus: 'Open chords combine fretted notes with strings that ring freely.',
    steps: [
      'A major or minor triad is built from a root, a third, and a fifth.',
      'Start with Em (022000) and Am (x02210), then add C (x32010), G (320003), and D (xx0232).',
      'Chord patterns are written from low E to high E. x means mute that string; 0 means play it open.',
    ],
    practice: [
      'Switch between Em and Am one slow strum at a time. Keep every note clear.',
      'Add C and G. Strum each chord, then pick its notes one string at a time.',
    ],
    takeaway: 'A chord shape is a way to play chord tones together; the same chord can have other shapes.',
    tools: [{ label: 'Explore chord shapes', view: 'chords' }],
  },
  {
    id: 'pulse-changes',
    level: 'Beginner',
    title: 'Keep a pulse while changing chords',
    focus: 'A steady beat makes even a simple progression sound like music.',
    steps: [
      'Count “1, 2, 3, 4” evenly. Tap your foot or count aloud before adding the guitar.',
      'Strum down once on each count and change chords only at the start of a new bar.',
      'If a change is late, keep the pulse and rejoin at the next bar instead of stopping.',
    ],
    practice: [
      'Use Em – C – G – D. Give each chord four beats at a tempo where every change is clean.',
      'When that feels steady, strum on beats 1 and 3, then try a simple down-up pattern.',
    ],
    takeaway: 'Steady timing matters more than a complicated strum.',
    tools: [{ label: 'Build a backing track', view: 'jam' }, { label: 'Practice rhythm', view: 'practice' }],
  },
  {
    id: 'chords-in-a-key',
    level: 'Developing',
    title: 'Why some chords fit together',
    focus: 'A key gives you a useful starting set of notes and chords, not a set of rules you cannot break.',
    steps: [
      'Take a major scale and build a triad on each note by taking every other scale note: 1, 3, and 5.',
      'In a major key the chord qualities follow I, ii, iii, IV, V, vi, vii°: major, minor, minor, major, major, minor, diminished.',
      'I often feels settled; V often pulls toward I. vi and IV give familiar alternatives. Listen for the effect rather than memorizing a “correct” progression.',
    ],
    practice: [
      'In C major, play C, F, and G (I, IV, V). Notice how G feels ready to return to C.',
      'Try Am – F – C – G and hum one note that sounds settled over each chord.',
    ],
    takeaway: 'Shared key notes help chords fit, while the bass movement and melody shape how they feel.',
    tools: [{ label: 'Explore chord formulas', view: 'chords' }, { label: 'Try a progression', view: 'jam' }],
  },
  {
    id: 'same-chord-new-place',
    level: 'Developing',
    title: 'Find the same chord in a new position',
    focus: 'A chord is its notes, not one fixed grip. Follow the notes to find it in other places.',
    steps: [
      'C major contains C, E, and G. Its open shape is x32010.',
      'The A-form shape x35553 and E-form shape 8 10 10 9 8 8 also contain C, E, and G.',
      'Read each pattern from low E to high E. Compare the root notes, then notice which chord tone each other finger plays.',
    ],
    practice: [
      'Play the three C shapes slowly. Name the C, E, and G notes in each one.',
      'Find another C on the fretboard, build a nearby C major triad, and compare its sound.',
    ],
    takeaway: 'Move a chord by finding its root and rebuilding the same chord tones around it.',
    tools: [{ label: 'Compare playable voicings', view: 'chords' }, { label: 'Find notes on the neck', view: 'fretboard' }],
  },
  {
    id: 'learn-by-ear-open-chords',
    level: 'Developing',
    title: 'Learn songs by ear with open chords',
    focus: 'You do not need perfect pitch. Use your voice, the bass, and the guitar to test one clue at a time.',
    steps: [
      'Listen to a short section several times. Hum the melody, tap the beat, and notice where the harmony changes.',
      'Find the bass note at each change on the low E or A string. Test nearby open chords whose roots match those bass notes.',
      'Check major versus minor by comparing the chord’s third with the melody. Keep the chord that matches the recording, not just the first one that sounds plausible.',
    ],
    practice: [
      'Choose a short, familiar phrase. Hum its last note, then find that note on one string.',
      'Work out only the bass notes first; add open chords after the root movement feels right.',
    ],
    takeaway: 'Separate the job into melody, bass, chord quality, and rhythm; solve each part by listening.',
    tools: [{ label: 'Use the chromatic fretboard', view: 'fretboard' }, { label: 'Check a chord', view: 'chords' }],
  },
  {
    id: 'melody-and-chords',
    level: 'Advanced',
    title: 'Hear how melody meets the chord',
    focus: 'The chord underneath changes the meaning of a melody note.',
    steps: [
      'The root, third, and fifth are chord tones. They often sound settled when held over that chord.',
      'Other scale notes can add motion or tension. They are not wrong notes; listen for how they resolve.',
      'When the chord changes, try landing on one of its tones on the strong beat. Use nearby scale notes to lead into it.',
    ],
    practice: [
      'Loop a slow progression. Play only chord roots on beat one, then try thirds and fifths.',
      'Make a short melody using one passing note between chord tones. Sing it before you play it.',
    ],
    takeaway: 'Chord tones make strong landing points; the notes between them create direction.',
    tools: [{ label: 'Play over a progression', view: 'jam' }, { label: 'Map a scale', view: 'fretboard' }],
  },
  {
    id: 'triads-inversions',
    level: 'Advanced',
    title: 'Use triads and inversions across the neck',
    focus: 'Small chord shapes make harmony easier to see and make chord changes smoother.',
    steps: [
      'A triad has three chord tones: root, third, and fifth. Find those notes on a three-string group.',
      'If the root is the lowest note, the chord is in root position. Put the third or fifth in the bass to make an inversion.',
      'The chord name stays the same when the order changes, but the bass note changes the color and connection.',
    ],
    practice: [
      'Find C, E, and G on strings 1–3, then repeat on strings 2–4 and 3–5.',
      'Play C major in root position, then move one chord tone to the bass and listen to the difference.',
    ],
    takeaway: 'Learn the chord tones, not just the grip; inversions put those tones in a new order.',
    tools: [{ label: 'Study chord voicings', view: 'chords' }, { label: 'Locate chord tones', view: 'fretboard' }],
  },
  {
    id: 'transcribe-a-phrase',
    level: 'Advanced',
    title: 'Work out a melody by ear',
    focus: 'Transcription is careful comparison, not a test of perfect pitch.',
    steps: [
      'Pick a phrase short enough to sing from memory. Keep the recording slow enough to hear its shape.',
      'Find the first note on one string, then compare each next note as higher, lower, or repeated before searching for its fret.',
      'Check your notes against the bass and chord changes. If one note clashes, replay the phrase and test a nearby fret.',
    ],
    practice: [
      'Transcribe two bars of a melody without looking up tabs or notation.',
      'Play your version with the recording and fix one difference at a time: pitch, rhythm, then articulation.',
    ],
    takeaway: 'Your voice is the reference; the guitar is a way to test what you hear.',
    tools: [{ label: 'Find the notes', view: 'fretboard' }, { label: 'Practice intervals', view: 'practice' }],
  },
  {
    id: 'voice-leading',
    level: 'Expert',
    title: 'Connect chords with voice leading',
    focus: 'Smooth changes come from moving each note as little as possible.',
    steps: [
      'Keep common notes when two chords share them.',
      'Move the other voices to the nearest chord tone instead of jumping to a new grip automatically.',
      'Track the bass separately: it can define the progression while the upper notes move by a step.',
    ],
    practice: [
      'Play C – Am – F – G in one fretboard area. Keep shared notes and move the others by the smallest distance.',
      'Repeat with triads on strings 1–3, then add a bass note and listen to how the progression changes.',
    ],
    takeaway: 'Good voice leading makes the chord change audible without making every note jump.',
    tools: [{ label: 'Compare voicings', view: 'chords' }, { label: 'Play a loop', view: 'jam' }],
  },
  {
    id: 'extensions-and-color',
    level: 'Expert',
    title: 'Add chord color without losing the song',
    focus: 'Extensions and substitutions are choices; the melody and musical function still matter.',
    steps: [
      'A seventh adds a new chord tone; a 9th adds another color above it. Suspended chords replace the third with a second or fourth.',
      'Try one added note at a time and listen for whether it supports the melody or creates a tension you want.',
      'A substitution works best when it preserves a useful connection, such as a shared tone or a similar pull toward the next chord.',
    ],
    practice: [
      'Change one plain triad in a progression to a 7th or sus chord. Keep the melody the same and compare.',
      'Try the original and the substitute back to back. Keep the richer chord only if it improves the phrase.',
    ],
    takeaway: 'More notes are not automatically better; choose color for the sound and direction it creates.',
    tools: [{ label: 'Explore chord colors', view: 'chords' }, { label: 'Test the progression', view: 'jam' }],
  },
  {
    id: 'build-your-own-music',
    level: 'Expert',
    title: 'Turn what you hear into your own music',
    focus: 'A song can grow from a melody, a rhythm, or a chord change. Build around the part that matters most.',
    steps: [
      'Start with a short motif you can hum. Find it on the guitar and keep its rhythm recognizable.',
      'Try a few chords underneath. Use bass notes and chord tones to support the melody, then change one chord to alter the mood.',
      'Arrange the parts: bass gives direction, chords set the harmony, and melody carries the idea. Leave space where the music needs it.',
    ],
    practice: [
      'Make a four-bar loop from a melody and two or three chords. Record it locally or play it into Jam Studio.',
      'Change only the bass, chord voicing, or rhythm on the next pass and notice what that one choice changes.',
    ],
    takeaway: 'Theory helps you find options; your ear decides which option belongs in the music.',
    tools: [{ label: 'Build a backing track', view: 'jam' }, { label: 'Explore voicings', view: 'chords' }],
  },
];

const LESSON_IDS = new Set(LESSONS.map((lesson) => lesson.id));
const PROGRESS_KEY = 'jammatrix-learning-lessons';

function readCompletedLessons(): string[] {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(PROGRESS_KEY) ?? '[]');
    return Array.isArray(stored)
      ? [...new Set(stored.filter((id): id is string => typeof id === 'string' && LESSON_IDS.has(id)))]
      : [];
  } catch {
    return [];
  }
}

export default function LearnStudio({ onNavigate }: { onNavigate: (view: View) => void }) {
  const [level, setLevel] = useState<Level>('Beginner');
  const [selectedId, setSelectedId] = useState(LESSONS[0].id);
  const [completed, setCompleted] = useState(readCompletedLessons);
  const [storageWarning, setStorageWarning] = useState('');
  const levelLessons = LESSONS.filter((lesson) => lesson.level === level);
  const lesson = LESSONS.find((item) => item.id === selectedId) ?? LESSONS[0];
  const lessonIndex = LESSONS.findIndex((item) => item.id === lesson.id);

  const selectLevel = (nextLevel: Level) => {
    setLevel(nextLevel);
    setSelectedId(LESSONS.find((item) => item.level === nextLevel)?.id ?? LESSONS[0].id);
  };

  const moveLesson = (offset: number) => {
    const nextLesson = LESSONS[lessonIndex + offset];
    if (!nextLesson) return;
    setLevel(nextLesson.level);
    setSelectedId(nextLesson.id);
  };

  const toggleComplete = () => {
    const next = completed.includes(lesson.id)
      ? completed.filter((id) => id !== lesson.id)
      : [...completed, lesson.id];
    setCompleted(next);
    try {
      window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(next));
      setStorageWarning('');
    } catch {
      setStorageWarning('Progress could not be saved on this device. It will remain until you leave this page.');
    }
  };

  return (
    <main className="learn-page">
      <header className="feature-heading">
        <div>
          <span className="eyebrow">LEARN · FROM FIRST NOTES TO MUSICAL FLUENCY</span>
          <h1>Make the guitar make music.</h1>
          <p>Short, practical lessons for finding notes, hearing chords, learning songs, and making your own music.</p>
        </div>
        <div className="learn-progress" aria-live="polite">
          <b>{completed.length}<span>/{LESSONS.length}</span></b>
          <span>lessons practiced</span>
        </div>
      </header>

      <section className="learn-path-panel" aria-label="Guitar learning path">
        <div className="learn-route" aria-label="A useful way to approach a song">
          <span>LISTEN</span><i aria-hidden="true">→</i><span>FIND THE BASS</span><i aria-hidden="true">→</i><span>ADD CHORDS</span><i aria-hidden="true">→</i><span>FOLLOW THE MELODY</span>
        </div>

        <div className="learn-levels" role="group" aria-label="Choose a learning level">
          {LEVELS.map((item) => {
            const count = LESSONS.filter((candidate) => candidate.level === item.name).length;
            const done = LESSONS.filter((candidate) => candidate.level === item.name && completed.includes(candidate.id)).length;
            return <button key={item.name} type="button" className={`learn-level${item.name === level ? ' active' : ''}`} aria-pressed={item.name === level} onClick={() => selectLevel(item.name)}>
              <span>{item.name.toUpperCase()}</span><b>{item.description}</b><small>{done} / {count} practiced</small>
            </button>;
          })}
        </div>

        <div className="learn-layout">
          <nav className="learn-lesson-nav" aria-label={`${level} lessons`}>
            <div className="section-title"><div><span className="eyebrow">{level.toUpperCase()}</span><h2>Lessons</h2></div><span>{levelLessons.length}</span></div>
            <div className="learn-lesson-list">
              {levelLessons.map((item) => <button key={item.id} type="button" className={`learn-lesson-choice${item.id === lesson.id ? ' active' : ''}`} aria-pressed={item.id === lesson.id} onClick={() => setSelectedId(item.id)}>
                <span className="learn-lesson-index">{String(LESSONS.indexOf(item) + 1).padStart(2, '0')}</span>
                <span><b>{item.title}</b><small>{completed.includes(item.id) ? 'PRACTICED' : item.focus}</small></span>
              </button>)}
            </div>
          </nav>

          <article className="learn-lesson-detail">
            <header className="learn-lesson-heading">
              <div><span className="eyebrow">{lesson.level.toUpperCase()} · LESSON {String(lessonIndex + 1).padStart(2, '0')}</span><h2>{lesson.title}</h2><p>{lesson.focus}</p></div>
              {completed.includes(lesson.id) && <span className="learn-complete-badge">PRACTICED</span>}
            </header>

            <ol className="learn-steps">
              {lesson.steps.map((step, index) => <li key={step}><span>{String(index + 1).padStart(2, '0')}</span><p>{step}</p></li>)}
            </ol>

            <section className="learn-practice" aria-labelledby="learn-practice-title">
              <span className="eyebrow" id="learn-practice-title">TRY IT ON YOUR GUITAR</span>
              <ul>{lesson.practice.map((item) => <li key={item}>{item}</li>)}</ul>
            </section>

            <p className="learn-takeaway"><b>REMEMBER</b><span>{lesson.takeaway}</span></p>

            <div className="learn-tools" aria-label="Related tools">
              <span>OPEN A TOOL</span>
              {lesson.tools.map((tool) => <button key={`${lesson.id}-${tool.view}`} type="button" onClick={() => onNavigate(tool.view)}>{tool.label}<b aria-hidden="true">↗</b></button>)}
            </div>

            <div className="learn-lesson-actions">
              <button type="button" className="secondary-button" onClick={toggleComplete}>{completed.includes(lesson.id) ? 'Mark not practiced' : 'Mark practiced'}</button>
              <button type="button" className="primary-button" disabled={lessonIndex === LESSONS.length - 1} onClick={() => moveLesson(1)}>Next lesson <span aria-hidden="true">→</span></button>
            </div>
            {storageWarning && <p className="learn-storage-warning" role="status">{storageWarning}</p>}
          </article>
        </div>
      </section>
    </main>
  );
}
