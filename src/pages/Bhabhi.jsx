import { useEffect, useMemo, useRef, useState } from 'react';
import BhabhiSocial from '../components/BhabhiSocial.jsx';
import {
  createBhabhiGame, legalCards, playBhabhiCard, requestHandCall,
  respondHandCall, chooseBotCard, activePlayerCount, NAMES,
  suitOf, rankOf, SYMBOL, SUIT_NAME,
} from '../game/bhabhiEngine.js';

const SPEEDS = { slow: 520, fast: 220, ultra: 95 };
const RANK_WORD = {
  A: 'Ekka', K: 'Badshah', Q: 'Begum', J: 'Jakka', '10': 'Das',
  '9': 'Nau', '8': 'Aath', '7': 'Saat', '6': 'Chhe', '5': 'Paanch',
  '4': 'Chaar', '3': 'Teen', '2': 'Do',
};
const cardText = (card) => `${rankOf(card)}${SYMBOL[suitOf(card)]}`;
const isRed = (card) => ['H', 'D'].includes(suitOf(card));
function announcementFor(card) {
  const suit = SUIT_NAME[suitOf(card)];
  const rank = rankOf(card);
  return rank === 'Q' ? `Le ${suit} ki Begum!` : `Le ${suit} ka ${RANK_WORD[rank]}!`;
}
function speakKaat(card) {
  if (typeof window === 'undefined' || !window.speechSynthesis || !card) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(announcementFor(card));
  utterance.lang = 'hi-IN';
  utterance.rate = 1.12;
  utterance.pitch = 1.02;
  const voice = window.speechSynthesis.getVoices().find((item) => item.lang?.toLowerCase().startsWith('hi'));
  if (voice) utterance.voice = voice;
  window.speechSynthesis.speak(utterance);
}
const shuffleHand = (hand) => [...hand].sort((a, b) => {
  const order = ['S', 'H', 'C', 'D'];
  return order.indexOf(suitOf(a)) - order.indexOf(suitOf(b)) ||
    ['2','3','4','5','6','7','8','9','10','J','Q','K','A'].indexOf(rankOf(a)) -
    ['2','3','4','5','6','7','8','9','10','J','Q','K','A'].indexOf(rankOf(b));
});

export default function Bhabhi({ onExit, onOpenSocial }) {
  const [game, setGame] = useState(createBhabhiGame);
  const [showRules, setShowRules] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);
  const [speed, setSpeed] = useState('ultra');
  const [showHandTargets, setShowHandTargets] = useState(false);
  const [busy, setBusy] = useState(false);
  const pointer = useRef(null);
  const suppressClick = useRef(false);
  const options = useMemo(() => legalCards(game, 0), [game]);
  const hand = useMemo(() => shuffleHand(game.hands[0]), [game.hands[0]]);
  const active = [0, 1, 2, 3].filter((seat) => !game.out.includes(seat));
  const canHandCall = !game.done && !game.firstTrick && game.turn === 0 &&
    !game.trick.length && !game.pendingCall && active.length > 2;

  useEffect(() => {
    if (!voiceOn || !game.announcement) return;
    speakKaat(game.announcement);
  }, [game.announcement, voiceOn]);

  // Bots act immediately in Ultra mode. The next player after a Thulla is
  // the pile collector, not a fixed four-card trick timer.
  useEffect(() => {
    if (game.done || game.turn === 0 || game.pendingCall) return undefined;
    const timer = window.setTimeout(() => {
      setGame((current) => {
        if (current.done || current.turn === 0 || current.pendingCall) return current;
        const botSeat = current.turn;
        const activePlayers = [0,1,2,3].filter((seat) => !current.out.includes(seat));
        if (!current.trick.length && !current.firstTrick && activePlayers.length > 2 &&
            activePlayers.includes(0) && Math.random() < 0.07) {
          return requestHandCall(current, botSeat, 0);
        }
        const card = chooseBotCard(current, botSeat);
        return card ? playBhabhiCard(current, botSeat, card) : current;
      });
    }, SPEEDS[speed]);
    return () => window.clearTimeout(timer);
  }, [game, speed]);

  // Bots accept a Hand Call occasionally; a human always gets a visible choice.
  useEffect(() => {
    if (!game.pendingCall || game.pendingCall.to === 0) return undefined;
    const { to } = game.pendingCall;
    const timer = window.setTimeout(() => {
      setGame((current) => {
        if (!current.pendingCall || current.pendingCall.to !== to) return current;
        const accept = Math.random() < 0.22;
        return respondHandCall(current, to, accept);
      });
    }, SPEEDS[speed] + 100);
    return () => window.clearTimeout(timer);
  }, [game.pendingCall, speed]);

  const play = (card) => {
    if (!options.includes(card) || game.turn !== 0 || game.done || game.pendingCall) return;
    setGame((current) => playBhabhiCard(current, 0, card));
  };
  const askForHand = (target) => {
    setGame((current) => requestHandCall(current, 0, target));
    setShowHandTargets(false);
  };
  const respond = (accept) => setGame((current) => respondHandCall(current, 0, accept));

  const pointerDown = (event, card) => {
    if (event.pointerType === 'mouse' || !options.includes(card) || game.turn !== 0) return;
    pointer.current = { id: event.pointerId, y: event.clientY, card };
    suppressClick.current = false;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const pointerMove = (event) => {
    if (!pointer.current || pointer.current.id !== event.pointerId) return;
    if (pointer.current.y - event.clientY >= 8) {
      suppressClick.current = true;
      event.preventDefault();
    }
  };
  const pointerUp = (event) => {
    if (!pointer.current || pointer.current.id !== event.pointerId) return;
    const { y, card } = pointer.current;
    const distance = y - event.clientY;
    pointer.current = null;
    if (distance >= 8) {
      suppressClick.current = true;
      play(card);
    }
  };
  const startAgain = () => {
    window.speechSynthesis?.cancel();
    setShowHandTargets(false);
    setGame(createBhabhiGame());
  };

  return (
    <main className="page mini-game-page bhabhi-page">
      <header className="bar bhabhi-header">
        <button onClick={onExit}>← Menu</button>
        <b>🂡 Bhabhi / Thulla</b>
        <button onClick={() => setShowRules((value) => !value)}>Rules</button>
      </header>
      <div className="bhabhi-toolbar">
        <span>{game.done ? 'Round complete' : `${active.length} players left · ${game.discard.length} cards cleared`}</span>
        <div className="row">
          {Object.keys(SPEEDS).map((item) => <button key={item} className={speed === item ? 'gold' : ''} onClick={() => setSpeed(item)}>{item === 'ultra' ? 'Ultra' : item[0].toUpperCase() + item.slice(1)}</button>)}
          <button className={voiceOn ? 'gold' : ''} onClick={() => setVoiceOn((value) => !value)} aria-pressed={voiceOn}>{voiceOn ? '🔊 Voice' : '🔇 Voice'}</button>
        </div>
      </div>

      <section className="bhabhi-table">
        <div className="bhabhi-opponents">
          {[1, 2, 3].map((seat) => {
            const isOut = game.out.includes(seat);
            return <div className={game.turn === seat ? 'bhabhi-seat active' : 'bhabhi-seat'} key={seat}>
              <b>{NAMES[seat]}</b>
              <span>{isOut ? 'SAFE ✓' : `${game.hands[seat].length} cards`}</span>
              {game.pendingCall?.to === seat && <small>Hand requested…</small>}
            </div>;
          })}
        </div>
        <div className="bhabhi-trick" aria-live="polite">
          {game.trick.length ? game.trick.map((item) => (
            <div className="bhabhi-played" key={`${item.seat}-${item.card}`}>
              <b>{NAMES[item.seat]}</b>
              <span className={isRed(item.card) ? 'red-card' : ''}>{cardText(item.card)}</span>
            </div>
          )) : <p className="muted">{game.done ? 'Match complete' : `${NAMES[game.turn]} ki baari`}</p>}
        </div>
        <div className={game.turn === 0 ? 'bhabhi-seat active bhabhi-you' : 'bhabhi-seat bhabhi-you'}>
          <b>You {game.out.includes(0) ? '✓ SAFE' : ''}</b>
          <span>{game.hands[0].length} cards · {game.turn === 0 ? 'Your turn' : game.pendingCall?.to === 0 ? 'Hand request' : 'Wait…'}</span>
        </div>
      </section>

      <div className="bhabhi-announcement" aria-live="assertive">
        <strong>{game.announcement ? announcementFor(game.announcement) : game.log}</strong>
        {game.lastKaat && <small>Last Thulla: {cardText(game.lastKaat)}</small>}
      </div>
      <p className="bhabhi-hint">
        {game.firstTrick ? 'First trick is safe: A♠ leads; off-suit discards do not stop the trick.' :
          game.forcedLead?.seat === 0 ? `Last-card trap: lead the random card ${cardText(game.forcedLead.card)} drawn from opponent.` :
          game.trick.length ? `Follow ${SUIT_NAME[suitOf(game.trick[0].card)]} if you have it. No card of that suit? Play any card to Thulla!` :
          game.turn === 0 ? 'Swipe a playable card just 8px upward, or tap it.' : 'Bots play automatically.'}
      </p>

      {canHandCall && <div className="bhabhi-hand-call">
        {!showHandTargets ? <button onClick={() => setShowHandTargets(true)}>🤝 Request a player’s full hand</button> : <>
          <b>Ask whom to hand over all cards?</b>
          <div className="row">{active.filter((seat) => seat !== 0).map((seat) => <button key={seat} disabled={busy} onClick={() => askForHand(seat)}>{NAMES[seat]}</button>)}</div>
          <button onClick={() => setShowHandTargets(false)}>Cancel</button>
        </>}
      </div>}

      {game.pendingCall?.to === 0 && <div className="bhabhi-call-prompt">
        <b>{NAMES[game.pendingCall.from]} is requesting your entire hand.</b>
        <p>Accept: you go SAFE, but give all your cards to {NAMES[game.pendingCall.from]}.</p>
        <div className="row"><button className="gold" onClick={() => respond(true)}>Accept hand call</button><button onClick={() => respond(false)}>Decline</button></div>
      </div>}
      {game.pendingCall?.from === 0 && <p className="bhabhi-hint">Waiting for {NAMES[game.pendingCall.to]} to accept or decline your hand request…</p>}

      <div className="bhabhi-hand" aria-label="Your cards">
        {hand.map((card) => {
          const playable = game.turn === 0 && options.includes(card) && !game.done && !game.pendingCall;
          return <button key={card} type="button"
            className={`bhabhi-card ${isRed(card) ? 'red-card' : ''} ${playable ? 'playable' : ''} ${game.forcedLead?.seat === 0 && game.forcedLead.card === card ? 'forced-lead' : ''}`}
            disabled={!playable}
            onPointerDown={(event) => pointerDown(event, card)}
            onPointerMove={pointerMove}
            onPointerUp={pointerUp}
            onPointerCancel={() => { pointer.current = null; }}
            onClick={() => { if (suppressClick.current) { suppressClick.current = false; return; } play(card); }}
            aria-label={`${rankOf(card)} of ${SUIT_NAME[suitOf(card)]}`}>
            <b>{rankOf(card)}</b><span>{SYMBOL[suitOf(card)]}</span>
          </button>;
        })}
      </div>

      {game.done && <div className="bhabhi-finish">
        <h2>{game.draw ? '🤝 Everyone got away!' : game.loser === 0 ? '😅 Tum Bhabhi ho!' : `🏆 ${NAMES[game.loser]} Bhabhi hai!`}</h2>
        <p>{game.draw ? 'No one was left holding cards.' : game.loser === 0 ? 'Next round mein bach ke!' : 'You escaped being Bhabhi.'}</p>
        <div className="row"><button className="gold big" onClick={startAgain}>Play again</button><button onClick={onExit}>Menu</button></div>
      </div>}

      {showRules && <div className="bhabhi-rules">
        <b>Detailed Bhabhi / Thulla rules</b>
        <ol>
          <li>All 52 cards are dealt. A♠ (Hukum ka Ekka) must lead.</li>
          <li>First trick is safe: play a spade if you have one; a non-spade is a dead discard, not a Thulla.</li>
          <li>From the second trick, follow the led suit when possible.</li>
          <li>If you cannot follow suit, play any card: Thulla. The trick stops immediately; players who have not played keep their cards.</li>
          <li>The highest card of the led suit in that stopped trick takes every card on the table, including the Thulla card, and leads next.</li>
          <li>Cards emptied on a clean trick or by the Thulla player go SAFE. If the highest led-suit player has emptied, they pick up and are not safe.</li>
          <li>From the second trick, a leader may request any active opponent's full hand. Accept transfers all cards to the requester and makes the giver safe; decline keeps the turn with the requester.</li>
          <li>With two players left, a higher last card triggers the last-card trap: take one random card from the opponent's hand and lead that exact card. The contest continues until someone gets trapped by a Thulla or the other player runs out.</li>
          <li>The last active player holding cards is Bhabhi.</li>
        </ol>
      </div>}

      <BhabhiSocial onOpenSocial={onOpenSocial} />
      <p className="muted bhabhi-footnote">Practice mode vs 3 bots · Voice calls use your phone's Hindi speech engine · Friends can chat and call while you play.</p>
    </main>
  );
}
