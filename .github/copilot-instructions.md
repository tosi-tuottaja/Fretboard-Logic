# Fretboard Logic project instructions

- This is a local-first guitar learning app built with React 19, TypeScript, Vite, and Tone.js. Keep music audio and user practice data in the browser unless a task explicitly introduces a backend.
- Keep music-theory calculations in `src/musicTheory.ts`; add UI in React components under `src/`. Use the existing `TUNINGS`, `SCALES`, and note-conversion helpers instead of duplicating them.
- Keep the learning experience direct and welcoming: use accurate music terminology, clear labels, and useful feedback. Avoid filler copy, jokes, fake status messages, and claims that are not supported by the current activity.
- Use original interface styling and browser-generated audio; don't add unlicensed music, samples, or third-party artwork.
- Keep shared visual tokens in `src/theme.css` and component styling in `src/App.css`; preserve the rack-inspired graphite theme, current layout, responsive behavior, and WCAG AA contrast with visible keyboard focus.
- Use `src/acousticGuitar.ts` for guitar-pitched audio across fretboard notes, exercises, and Jam Studio so the plucked-string model and room treatment stay consistent.
- Make controls keyboard accessible, label form fields, and preserve responsive layouts. Audio must start from a user gesture and provide a clear stop or mute control.
- Persist only useful user preferences or practice data in `localStorage`; handle missing or malformed stored values without preventing the app from starting.
- Keep the app deployable as a static Vite site on Cloudflare Pages. Preserve the `dist` build output and review `public/_headers` when changing asset or script requirements.
- Run `npm run build` and `npm run lint` after application changes. There is no test script configured in `package.json`.
