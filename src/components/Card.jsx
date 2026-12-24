import { suitOf, SUIT_INFO } from '../game/deck/deck.js';

export default function Card({ card, small, dim, selected, onClick }) {
  const suit = suitOf(card);
  const rank = card.slice(0, -1);
  const { symbol, name } = SUIT_INFO[suit];
  const className = ['card', 'HD'.includes(suit) && 'red', small && 'small', dim && 'dim', selected && 'selected']
    .filter(Boolean)
    .join(' ');
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className={className} onClick={onClick} aria-label={`${rank} of ${name}s`}>
      <b>{rank}</b>
      <span>{symbol}</span>
    </Tag>
  );
}
