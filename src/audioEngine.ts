export type ToneModule = Pick<
  typeof import('tone'),
  | 'EQ3'
  | 'Frequency'
  | 'Freeverb'
  | 'Loop'
  | 'MembraneSynth'
  | 'MetalSynth'
  | 'NoiseSynth'
  | 'PluckSynth'
  | 'Synth'
  | 'Transport'
  | 'now'
  | 'start'
>;
export type AudioStatus = {
  state: 'idle' | 'loading' | 'ready' | 'error';
  message: string;
};

type NetworkConnection = {
  saveData?: boolean;
  effectiveType?: string;
};
type IdleCallbackWindow = Window & {
  requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
};

const IDLE_STATUS: AudioStatus = { state: 'idle', message: '' };
let audioStatus = IDLE_STATUS;
let toneModule: ToneModule | null = null;
let toneModulePromise: Promise<ToneModule> | null = null;
let retryHintPending = false;
let idlePreloadScheduled = false;
const audioStatusListeners = new Set<() => void>();

function updateAudioStatus(status: AudioStatus): void {
  audioStatus = status;
  audioStatusListeners.forEach((listener) => listener());
}

export function getAudioStatus(): AudioStatus {
  return audioStatus;
}

export function subscribeToAudioStatus(listener: () => void): () => void {
  audioStatusListeners.add(listener);
  return () => audioStatusListeners.delete(listener);
}

export function preloadToneModule(): Promise<ToneModule> {
  if (toneModule) return Promise.resolve(toneModule);
  if (toneModulePromise) return toneModulePromise;

  updateAudioStatus({ state: 'loading', message: 'Loading audio…' });
  toneModulePromise = import('tone')
    .then((loaded) => {
      const module: ToneModule = {
        EQ3: loaded.EQ3,
        Frequency: loaded.Frequency,
        Freeverb: loaded.Freeverb,
        Loop: loaded.Loop,
        MembraneSynth: loaded.MembraneSynth,
        MetalSynth: loaded.MetalSynth,
        NoiseSynth: loaded.NoiseSynth,
        PluckSynth: loaded.PluckSynth,
        Synth: loaded.Synth,
        Transport: loaded.Transport,
        now: loaded.now,
        start: loaded.start,
      };
      toneModule = module;
      toneModulePromise = null;
      updateAudioStatus(retryHintPending
        ? { state: 'ready', message: 'Audio is ready. Press the playback control again to play.' }
        : IDLE_STATUS);
      retryHintPending = false;
      return module;
    })
    .catch((error: unknown) => {
      toneModulePromise = null;
      retryHintPending = false;
      reportAudioError(error, 'Audio could not be loaded. Check your connection and try again.');
      throw error;
    });

  return toneModulePromise;
}

export function preloadToneOnIntent(): void {
  void preloadToneModule().catch(() => {});
}

export function preloadToneWhenIdle(): void {
  if (idlePreloadScheduled) return;
  idlePreloadScheduled = true;

  try {
    const connection = typeof navigator === 'undefined'
      ? undefined
      : (navigator as Navigator & { connection?: NetworkConnection }).connection;
    if (connection?.saveData || connection?.effectiveType === 'slow-2g' || connection?.effectiveType === '2g') return;
    if (typeof window === 'undefined') return;

    const startPreload = () => preloadToneOnIntent();
    const idleWindow = window as IdleCallbackWindow;
    if (typeof idleWindow.requestIdleCallback === 'function') {
      idleWindow.requestIdleCallback(startPreload, { timeout: 1500 });
    } else {
      window.setTimeout(startPreload, 1500);
    }
  } catch (error) {
    console.error('Could not schedule the idle audio preload.', error);
    try {
      if (typeof window !== 'undefined') window.setTimeout(preloadToneOnIntent, 1500);
    } catch (fallbackError) {
      console.error('Could not schedule the audio preload fallback.', fallbackError);
    }
  }
}

export function startToneFromGesture(): Promise<ToneModule> | null {
  if (!toneModule) {
    retryHintPending = true;
    updateAudioStatus({ state: 'loading', message: 'Audio is loading. Try again when it finishes.' });
    preloadToneOnIntent();
    return null;
  }

  const tone = toneModule;
  try {
    // Call start before any await so the browser sees the active user gesture.
    return tone.start()
      .then(() => {
        updateAudioStatus(IDLE_STATUS);
        return tone;
      });
  } catch (error) {
    reportAudioError(error, 'Audio could not start. Try the playback control again.');
    return Promise.reject(error);
  }
}

export function reportAudioError(error: unknown, message = 'Audio could not be played.'): void {
  console.error('Audio operation failed.', error);
  updateAudioStatus({ state: 'error', message });
}
