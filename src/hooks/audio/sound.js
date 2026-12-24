// Card sounds are generated in the browser. "Kaat!" uses public/sounds/kaat.mp3
// if you add your own recording, otherwise the device's Hindi voice.
import { useSyncExternalStore } from 'react';

const listeners = new Set();
let muted = false;
try {
  muted = localStorage.getItem('muted') === '1';
} catch {
  // storage blocked: sound stays on
}

let context = null;
let recording = null; // decoded kaat.mp3, if present

function audio() {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return null;
  if (!context) {
    context = new AudioContext();
    fetch('/sounds/kaat.mp3')
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
      .then((data) => context.decodeAudioData(data))
      .then((buffer) => (recording = buffer))
      .catch(() => {}); // no recording: use the device voice
  }
  if (context.state === 'suspended') context.resume().catch(() => {});
  return context;
}

// Browsers only allow sound after the player has touched the page.
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => !muted && audio(), { passive: true });
}

function tone(ctx, frequency, at, length, volume) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(volume, ctx.currentTime + at);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(ctx.currentTime + at);
  osc.stop(ctx.currentTime + at + length);
}

function swish(ctx, length, volume, frequency) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  filter.type = 'bandpass';
  filter.frequency.value = frequency;
  gain.gain.value = volume;
  source.buffer = buffer;
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start();
}

function sayKaat(ctx) {
  if (recording) {
    const source = ctx.createBufferSource();
    source.buffer = recording;
    source.connect(ctx.destination);
    source.start();
    return;
  }
  const speech = window.speechSynthesis;
  if (!speech) return tone(ctx, 180, 0, 0.3, 0.3);
  const hindi = speech.getVoices().find((v) => v.lang.toLowerCase().startsWith('hi'));
  const words = new SpeechSynthesisUtterance(hindi ? 'काट!' : 'Kaat!');
  words.lang = 'hi-IN';
  if (hindi) words.voice = hindi;
  words.rate = 1.1;
  speech.cancel(); // never stack two shouts
  speech.speak(words);
}

export function playSound(name) {
  if (muted) return;
  const ctx = audio();
  if (!ctx) return;
  if (name === 'place') swish(ctx, 0.09, 0.5, 2500);
  if (name === 'collect') {
    swish(ctx, 0.35, 0.4, 900);
    tone(ctx, 660, 0.05, 0.18, 0.12);
    tone(ctx, 990, 0.15, 0.25, 0.12);
  }
  if (name === 'kaat') {
    swish(ctx, 0.09, 0.5, 2500);
    sayKaat(ctx);
  }
}

export const stopSounds = () => window.speechSynthesis?.cancel();

function toggleMute() {
  muted = !muted;
  try {
    localStorage.setItem('muted', muted ? '1' : '0');
  } catch {
    // not saved
  }
  if (muted) stopSounds();
  listeners.forEach((notify) => notify());
}

const subscribe = (notify) => {
  listeners.add(notify);
  return () => listeners.delete(notify);
};

export const useMute = () => [useSyncExternalStore(subscribe, () => muted), toggleMute];
