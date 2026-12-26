// Small sounds made in code, so there are no files to load or license.
// Every tune uses the same soft, wooden note, to sound like one game.

const MUTED = "terraseekers-muted";
const VOLUME = 0.2;

type Note = { pitch: number; at: number; length: number };

const [G3, B3, G4, C5, E5, G5, C6] = [196, 246.9, 392, 523.3, 659.3, 784, 1046.5];
const tune = (pitches: number[], gap: number, length = 0.35): Note[] =>
  pitches.map((pitch, index) => ({ pitch, at: index * gap, length }));

// The right answers build one tune: each step of a round plays a little more of it.
const SOUNDS = {
  start: tune([G4, C5, G5], 0.1),
  next: tune([G4, C5], 0.08, 0.2), // the opening of the start tune
  submit: tune([G4], 0, 0.08),
  continent: tune([C5, E5], 0.09),
  country: tune([C5, E5, G5], 0.09),
  town: tune([C5, E5, G5, C6], 0.09, 0.5),
  wrong: tune([B3, G3], 0.14, 0.3),
};
export type Sound = keyof typeof SOUNDS;

let audio: AudioContext | null = null;
const listeners = new Set<() => void>();

export function isMuted(): boolean {
  try {
    return localStorage.getItem(MUTED) === "yes";
  } catch {
    return false; // storage can be blocked
  }
}

export function setMuted(muted: boolean) {
  try {
    localStorage.setItem(MUTED, muted ? "yes" : "no");
  } catch {
    // The choice then lasts only as long as the browser allows.
  }
  listeners.forEach((listener) => listener());
}

export function onMutedChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Plays a sound. Never throws: a game without sound still works. */
export function playSound(name: Sound) {
  if (isMuted()) return;
  try {
    audio ??= new AudioContext();
    // Browsers keep sound paused until the player has clicked or pressed a key.
    if (audio.state !== "running") void audio.resume().catch(() => {});
    for (const note of SOUNDS[name]) playNote(audio, note);
  } catch (cause) {
    console.warn("Sound is not available:", cause);
  }
}

function playNote(context: AudioContext, { pitch, at, length }: Note) {
  const start = context.currentTime + at;
  // A quiet, short overtone gives the note its wooden knock.
  for (const [multiple, volume, duration] of [
    [1, VOLUME, length],
    [4, VOLUME / 5, length / 4],
  ]) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = pitch * multiple;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }
}
