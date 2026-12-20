# JamMatrix

A local-first electric guitar practice app built with React 19, TypeScript, Vite, and Tone.js.

## Run locally

```sh
npm install
npm run dev
```

## Features

- Home screen with dedicated practice, fretboard, chord, and jam spaces
- Learn Studio with beginner-to-expert guides for fretboard notes, open chords, harmony, ear training, melody, and chord voicings
- Technique library with beginner-to-advanced exercises, including six sweep-picking patterns
- Interactive six-string tablature with note highlighting during exercise playback
- Browser-generated acoustic guitar-model tones for fretboard notes, chord playbacks, exercise previews, and Jam Studio
- Jam Studio with manual and scale-specific backing progressions, tempo, loop length, six backing styles, and quick improvisation guidance
- Chord Studio with standard chord qualities, voicings that require their defining tones and fit four-finger playing limits, explicit omitted tones and barre options, chord identification, and progression starters
- Full-width 24-fret map with scale and chromatic note-name views; practice and chord tools sit below the neck
- A responsive, graphite rack-inspired interface with tactile controls and backlit practice readouts
- Standard, alternate, seven-string, and saved custom tunings
- Scale and mode maps with note-by-note audio previews, live fretboard highlighting, and harmonic-function colors
- CAGED and 3-notes-per-string position overlays
- Reverse chord finder and progression Roman-numeral view
- Root drone, metronome, note playback, chord strumming, and arpeggiation
- Root/octave, chord-tone, single-string, B-string-shift, and interval-ear drills
- Local browser persistence for custom tunings, progressions, drill stats, and completed exercises

## Checks

```sh
npm run build
npm run lint
npm test
```

## Support

The optional footer support panel appears when a wallet address or alternative support link is configured. Set the public Solana receive address, network details, and any alternative link in [`src/supportConfig.ts`](./src/supportConfig.ts). Never commit a seed phrase or private key; only a public receive address belongs in that file.

## Deploy to Cloudflare Workers static assets

Build the static site with `npm run build` and configure Cloudflare Workers static assets to serve the generated `dist` directory. Ensure `public/_headers` is applied to deployed responses; Vite copies it into `dist`. Its CSP permits `blob:` in `script-src` and `connect-src` because Tone.js creates and loads the guitar `AudioWorklet` from a blob URL; this is required for guitar audio. No secrets or application environment variables are required.

To check the production build locally, run `npm run build` followed by `npm run preview`.