import { useEffect, useRef } from 'react';
import { soundsFor } from '../audio/events.js';
import { playSound, stopSounds } from '../audio/sound.js';

export function useTableSounds(view, hold) {
  const seen = useRef(null);
  const timer = useRef(null);

  useEffect(() => {
    const { next, sounds } = soundsFor(seen.current, view);
    seen.current = next;
    for (const name of sounds) {
      // the collection sound waits until the cards start moving to the winner
      if (name === 'collect') timer.current = setTimeout(() => playSound(name), hold);
      else playSound(name);
    }
  }, [view, hold]);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      stopSounds();
    },
    [],
  );
}
