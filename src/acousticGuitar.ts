import type { ToneModule } from './audioEngine';

export type AcousticGuitar = {
  pluckFrequency: (frequency: number, time?: number) => void;
  setVolume: (decibels: number) => void;
  dispose: () => void;
};

export function createAcousticGuitar(Tone: ToneModule, polyphony = 8): AcousticGuitar {
  const body = new Tone.EQ3({ low: 1.5, mid: -0.5, high: -2 });
  const room = new Tone.Freeverb({ roomSize: 0.45, dampening: 5200, wet: 0.12 }).toDestination();
  body.connect(room);

  const voices = Array.from({ length: polyphony }, () => {
    const voice = new Tone.PluckSynth({
      attackNoise: 0.8,
      dampening: 6200,
      resonance: 0.985,
      release: 1.8,
      volume: -5,
    });
    voice.connect(body);
    return voice;
  });
  let nextVoice = 0;

  return {
    pluckFrequency(frequency, time = Tone.now()) {
      voices[nextVoice].triggerAttack(frequency, time);
      nextVoice = (nextVoice + 1) % voices.length;
    },
    setVolume(decibels) {
      voices.forEach((voice) => { voice.volume.value = decibels; });
    },
    dispose() {
      voices.forEach((voice) => voice.dispose());
      body.dispose();
      room.dispose();
    },
  };
}
