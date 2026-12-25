import { useRef, useState } from 'react';
import { suitOf, SUIT_INFO } from '../game/deck/deck.js';

export default function Card({ card, small, dim, selected, live, fan, onClick, onSwipeUp }) {
  const [drag, setDrag] = useState(0);
  const start = useRef(null);
  const moved = useRef(false);

  const swipe = onSwipeUp && {
    onPointerDown: (e) => {
      if (e.pointerType === 'touch') return;
      start.current = e.clientY;
      moved.current = false;
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e) => {
      if (start.current === null || e.pointerType === 'touch') return;
      const dy = Math.min(0, e.clientY - start.current);
      if (dy < -12) moved.current = true;
      setDrag(dy);
    },
    onPointerUp: (e) => {
      if (start.current !== null && e.pointerType !== 'touch' && e.clientY - start.current < -100) onSwipeUp();
      start.current = null;
      setDrag(0);
    },
    onPointerCancel: () => {
      start.current = null;
      setDrag(0);
    },
  };

  const suit = suitOf(card);
  const rank = card.slice(0, -1);
  const { symbol, name } = SUIT_INFO[suit];

  // Traditional Call Break suit colours
  const suitColorClass =
    suit === 'H' || suit === 'D' ? 'suit-red' : 'suit-black';

  const className = [
    'card',
    suitColorClass,
    small && 'small',
    dim && 'dim',
    live && 'live',
    selected && 'selected',
  ]
    .filter(Boolean)
    .join(' ');

  const Tag = onClick ? 'button' : 'div';

  return (
    <Tag
      className={className}
      onClick={onClick && ((e) => (e.detail === 0 || !moved.current) && onClick())}
      style={{ ...fan, ...(drag && { translate: `0 ${drag}px`, zIndex: 5 }) }}
      {...swipe}
      aria-label={`${rank} of ${name}s`}
    >
      <span className="corner">
        <b>{rank}</b>
        <i>{symbol}</i>
      </span>

      <span className="pip">{symbol}</span>
    </Tag>
  );
}