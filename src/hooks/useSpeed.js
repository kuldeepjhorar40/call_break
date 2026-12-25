// Game speed, remembered on this device. All times are in milliseconds.
import { useSyncExternalStore } from 'react';

export const SPEEDS = {
  slow: { label: 'Slow', bot: 1100, bid: 700, collect: 2400, hold: 1200, fly: 800 },
  fast: { label: 'Fast', bot: 550, bid: 250, collect: 1500, hold: 700, fly: 600 },
  ultra: { label: 'Ultra fast', bot: 150, bid: 80, collect: 500, hold: 200, fly: 250 },
};

const listeners = new Set();
let current = 'ultra';
try {
  const saved = localStorage.getItem('speed-v2');
  if (Object.hasOwn(SPEEDS, saved)) current = saved;
} catch {
  // storage blocked: keep the default
}

function setSpeed(name) {
  current = name;
  try {
    localStorage.setItem('speed-v2', name);
  } catch {
    // not saved, still works for this visit
  }
  listeners.forEach((notify) => notify());
}

const subscribe = (notify) => {
  listeners.add(notify);
  return () => listeners.delete(notify);
};

export function useSpeed() {
  const name = useSyncExternalStore(subscribe, () => current);
  return { name, times: SPEEDS[name], setSpeed };
}
