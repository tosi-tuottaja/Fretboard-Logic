import { expect, it, vi } from 'vitest';

const { toneStart } = vi.hoisted(() => ({
  toneStart: vi.fn(() => Promise.resolve()),
}));

vi.mock('tone', () => {
  class ToneConstructor {}
  return {
    EQ3: ToneConstructor,
    Frequency: vi.fn(),
    Freeverb: ToneConstructor,
    Loop: ToneConstructor,
    MembraneSynth: ToneConstructor,
    MetalSynth: ToneConstructor,
    NoiseSynth: ToneConstructor,
    PluckSynth: ToneConstructor,
    Synth: ToneConstructor,
    Transport: {},
    now: vi.fn(() => 0),
    start: toneStart,
  };
});

import { getAudioStatus, preloadToneModule, startToneFromGesture } from './audioEngine';

it('waits for the chunk, then calls start synchronously on the next gesture', async () => {
  const firstGesture = startToneFromGesture();
  expect(firstGesture).toBeNull();
  expect(toneStart).not.toHaveBeenCalled();

  const firstLoad = preloadToneModule();
  const secondLoad = preloadToneModule();

  expect(secondLoad).toBe(firstLoad);
  await firstLoad;
  expect(getAudioStatus()).toMatchObject({ state: 'ready' });

  const starting = startToneFromGesture();
  expect(toneStart).toHaveBeenCalledOnce();
  expect(starting).not.toBeNull();
  await starting;
});
