export type Sound = 'started' | 'needs-you' | 'done';

/** Notes in hertz, played one after the other */
const NOTES: Record<Sound, number[]> = {
  started: [330, 392],
  'needs-you': [523, 523, 659],
  done: [392, 523, 659, 784]
};

const GAP = 0.1;
const LENGTH = 0.22;
const VOLUME = 0.16;

let audio: AudioContext | undefined;

/** Short wooden taps, made on the spot so the app ships no audio files */
export function playSound(sound: Sound): void {
  audio ??= new AudioContext();
  void audio.resume();
  for (const [index, frequency] of NOTES[sound].entries()) {
    const start = audio.currentTime + 0.02 + index * GAP;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.type = 'triangle';
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(VOLUME, start + 0.006);
    volume.gain.exponentialRampToValueAtTime(0.001, start + LENGTH);
    tone.connect(volume).connect(audio.destination);
    tone.start(start);
    tone.stop(start + LENGTH);
  }
}
