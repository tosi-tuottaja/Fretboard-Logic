import { afterEach, beforeEach, expect, it, vi } from 'vitest';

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

const loadAudioEngine = () => import('./audioEngine');

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('waits for the chunk, then calls start synchronously on the next gesture', async () => {
  const { getAudioStatus, preloadToneModule, startToneFromGesture } = await loadAudioEngine();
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

it('schedules the idle preload only once', async () => {
  const idleCallback = vi.fn((_callback: () => void) => 0);
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('window', { requestIdleCallback: idleCallback, setTimeout: vi.fn() });
  const { preloadToneWhenIdle } = await loadAudioEngine();

  preloadToneWhenIdle();
  preloadToneWhenIdle();

  expect(idleCallback).toHaveBeenCalledOnce();
  expect(idleCallback).toHaveBeenCalledWith(expect.any(Function), { timeout: 1500 });
  expect(toneStart).not.toHaveBeenCalled();
});

it.each([
  ['saveData', { saveData: true }],
  ['slow-2g', { effectiveType: 'slow-2g' }],
  ['2g', { effectiveType: '2g' }],
])('skips idle preload when the connection reports %s', async (_label, connection) => {
  const idleCallback = vi.fn();
  const timeout = vi.fn();
  vi.stubGlobal('navigator', { connection });
  vi.stubGlobal('window', { requestIdleCallback: idleCallback, setTimeout: timeout });
  const { getAudioStatus, preloadToneOnIntent, preloadToneWhenIdle } = await loadAudioEngine();

  preloadToneWhenIdle();

  expect(idleCallback).not.toHaveBeenCalled();
  expect(timeout).not.toHaveBeenCalled();
  expect(getAudioStatus().state).toBe('idle');

  preloadToneOnIntent();
  expect(getAudioStatus().state).toBe('loading');
});

it('uses a 1500 ms timeout when requestIdleCallback is unavailable', async () => {
  const timeout = vi.fn((callback: () => void, delay: number) => globalThis.setTimeout(callback, delay));
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('window', { setTimeout: timeout });
  const { getAudioStatus, preloadToneWhenIdle, subscribeToAudioStatus } = await loadAudioEngine();
  const observedStates: string[] = [];
  subscribeToAudioStatus(() => observedStates.push(getAudioStatus().state));

  preloadToneWhenIdle();

  expect(timeout).toHaveBeenCalledWith(expect.any(Function), 1500);
  await vi.advanceTimersByTimeAsync(1499);
  expect(observedStates).not.toContain('loading');
  await vi.advanceTimersByTimeAsync(1);
  expect(observedStates).toContain('loading');
});

it('preloads Tone without starting audio or creating an AudioContext', async () => {
  const idleCallback = vi.fn((callback: () => void) => {
    callback();
    return 0;
  });
  const audioContext = vi.fn();
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('window', { requestIdleCallback: idleCallback, setTimeout: vi.fn() });
  vi.stubGlobal('AudioContext', audioContext);
  const { preloadToneModule, preloadToneWhenIdle } = await loadAudioEngine();

  preloadToneWhenIdle();
  await preloadToneModule();

  expect(toneStart).not.toHaveBeenCalled();
  expect(audioContext).not.toHaveBeenCalled();
});
