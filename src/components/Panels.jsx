import { useState } from 'react';
import { SUIT_INFO, SUITS } from '../game/deck/deck.js';

export const suitLabel = (s) => `${SUIT_INFO[s].symbol} ${SUIT_INFO[s].indian}`;

// Whatever this player must decide right now.
export default function Panel({ view, onAction, names }) {
  const [amount, setAmount] = useState(null);
  const options = view.legalActions;
  const waiting = (text) => <div className="panel muted">{text}</div>;

  if (view.phase === 'playing') {
    return waiting(view.turn === view.seat ? 'Your turn: tap a card, then tap again to play' : `${names[view.turn]} is playing…`);
  }
  if (view.phase === 'complete') return null;

  if (view.phase === 'final-bid') {
    if (view.finalBidLocked[view.seat]) return waiting(`Your bid ${view.finalBids[view.seat]} is locked. Waiting for others…`);
    const chosen = options.some((a) => a.amount === amount) ? amount : null;
    return (
      <div className="panel">
        <p>Final bid ({options[0].amount} to 13). 11 or more starts the special KAAT contract.</p>
        <div className="row">
          {options.map((a) => (
            <button key={a.amount} className={chosen === a.amount ? 'gold' : ''} onClick={() => setAmount(a.amount)}>
              {a.amount}
            </button>
          ))}
        </div>
        <button className="gold big" disabled={chosen === null} onClick={() => onAction({ type: 'finalBid', amount: chosen })}>
          Lock bid {chosen}
        </button>
      </div>
    );
  }

  if (!options.length) {
    const what = view.phase === 'first-auction' ? 'bidding' : 'choosing the KAAT';
    return waiting(`${names[view.turn]} is ${what}…`);
  }

  if (view.phase === 'first-auction') {
    return (
      <div className="panel">
        <p>First auction{view.auction.highBid ? `: highest ${view.auction.highBid}` : ''}</p>
        <div className="row">
          {options.map((a) => (
            <button key={a.amount ?? 'pass'} onClick={() => onAction(a)}>
              {a.type === 'pass' ? 'Pass' : a.amount}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="panel">
      <p>{view.phase === 'special-trump' ? 'You won the special contract. Choose your special KAAT' : 'Choose KAAT (trump)'}</p>
      <div className="row">
        {SUITS.map((s) => (
          <button key={s} className="gold" onClick={() => onAction(options.find((a) => a.suit === s))}>
            {suitLabel(s)}
          </button>
        ))}
      </div>
    </div>
  );
}
