import { useEffect, useState } from 'react';
import Card from './Card.jsx';
import Panel, { suitLabel } from './Panels.jsx';
import Results from './Results.jsx';
import { formatScore } from '../game/scoring/scoring.js';
import { rankValue, suitOf } from '../game/deck/deck.js';

const PLACES = ['bottom', 'left', 'top', 'right']; // clockwise from me
const order = 'SHCD';
const sortHand = (hand) =>
  [...hand].sort((a, b) => order.indexOf(suitOf(a)) - order.indexOf(suitOf(b)) || rankValue(a) - rankValue(b));

export default function Table({ view, seats, onAction, onExit, resultButtons, banner }) {
  const [selected, setSelected] = useState(null);
  const [showResults, setShowResults] = useState(false);
  const tricks = view.completedTricks.length;
  const [settled, setSettled] = useState(tricks); // tricks already collected on screen
  const collecting = tricks > settled && view.trick.length === 0;
  const names = seats.map((s) => s.name);
  const place = (seat) => PLACES[(seat - view.seat + 4) % 4];
  const playable = new Set(view.phase === 'playing' ? view.legalActions.map((a) => a.card) : []);

  useEffect(() => {
    setSelected(null);
    if (view.phase !== 'complete') return setShowResults(false);
    const timer = setTimeout(() => setShowResults(true), 1900); // let the last trick be seen
    return () => clearTimeout(timer);
  }, [view.phase, view.roundNumber, view.turn]);

  useEffect(() => {
    if (!collecting) return setSettled(tricks);
    const timer = setTimeout(() => setSettled(tricks), 1500);
    return () => clearTimeout(timer);
  }, [tricks, collecting]);

  // A finished trick stays just long enough to fly to its winner, then the table clears.
  const previous = collecting ? view.completedTricks.at(-1) : null;
  const onTable = previous ? previous.cards : view.trick;

  const tap = (card) => {
    if (!playable.has(card) || collecting) return;
    if (selected === card) play(card);
    else setSelected(card);
  };
  const play = (card) => {
    if (!playable.has(card) || collecting) return;
    setSelected(null);
    onAction({ type: 'play', card });
  };

  return (
    <main className="page table-page">
      <header className="bar">
        <button onClick={onExit}>✕ Exit</button>
        <span>Round {view.roundNumber}/{view.totalRounds}</span>
        <span className="kaat">KAAT {view.trump ? suitLabel(view.trump) : '—'}</span>
        <span>Trick {view.completedTricks.length}/13</span>
      </header>
      {banner && <div className="banner">{banner}</div>}

      <section className="felt">
        {seats.map((p, s) => (
          <div key={s} className={`seat ${place(s)} ${view.turn === s ? 'turn' : ''}`}>
            <div>
              {p.avatar} <b>{p.name}</b> {view.dealer === s && <span className="badge">D</span>}
              {p.bot ? <small> BOT</small> : <i className={p.online === false ? 'dot off' : 'dot'} />}
            </div>
            <small>
              {view.phase === 'first-auction' && (view.auction.passed[s] ? 'Passed' : view.auction.firstBids[s] ? `Bid ${view.auction.firstBids[s]}` : '…')}
              {view.phase === 'final-bid' && (view.finalBidLocked[s] ? '🔒 locked' : 'bidding…')}
              {` ${formatScore(view.totals[s])}`}
            </small>
            {['special-trump', 'playing', 'complete'].includes(view.phase) && (() => {
              const target = view.special && view.special.seat !== s ? 2 : view.finalBids[s];
              const won = view.tricksWon[s] - (previous?.winner === s ? 1 : 0);
              return (
                <div key={won} className={`score ${won >= target ? 'met' : ''}`} aria-label={`Won ${won}, required ${target}`}>
                  {won} / {target}
                </div>
              );
            })()}
          </div>
        ))}
        {onTable.map((p) => (
          <div key={p.card} className={`played at-${place(p.seat)} ${previous ? `fly to-${place(previous.winner)}` : ''}`}>
            <Card card={p.card} small />
          </div>
        ))}
        <div className="middle">
          {view.trickWinning !== null && <small>Winning: {names[view.trickWinning]}<br />Led by {names[view.trickLeader]}</small>}
          {previous && <small>{names[previous.winner]} won the trick</small>}
        </div>
      </section>

      <Panel view={view} onAction={onAction} names={names} />

      {view.reservedPreview && (
        <div className="reserved">
          <Card card={view.reservedPreview} small />
          <span>Your reserved 6th card. It is hidden after KAAT is chosen and delivered last.</span>
        </div>
      )}
      <section className="hand">
        {sortHand(view.hand).map((card) => (
          <Card
            key={card}
            card={card}
            selected={selected === card}
            dim={view.phase === 'playing' && view.turn === view.seat && !playable.has(card)}
            onClick={() => tap(card)}
            onSwipeUp={() => play(card)}
          />
        ))}
      </section>

      {showResults && view.phase === 'complete' && (
        <Results view={view} names={names}>{resultButtons}</Results>
      )}
    </main>
  );
}
