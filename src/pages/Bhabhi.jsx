import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const SUITS = ['S', 'H', 'C', 'D'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SYMBOL = { S: '♠', H: '♥', C: '♣', D: '♦' };
const SUIT_NAME = { S: 'Hukum', H: 'Paan', C: 'Chidi', D: 'Eent' };
const RANK_NAME = {
  A: 'Ekka', K: 'Badshah', Q: 'Begum', J: 'Jakka',
  '10': 'Das', '9': 'Nau', '8': 'Aath', '7': 'Saat', '6': 'Chhe',
  '5': 'Paanch', '4': 'Chaar', '3': 'Teen', '2': 'Do',
};
const NAMES = ['You', 'Bot 1', 'Bot 2', 'Bot 3'];
const suit = (card) => card.slice(-1);
const rank = (card) => card.slice(0, -1);
const value = (card) => RANKS.indexOf(rank(card));
const shuffle = (cards) => {
  const result = [...cards];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};
const nextActive = (seat, out) => {
  let next = (seat + 1) % 4;
  while (out.includes(next)) next = (next + 1) % 4;
  return next;
};
function makeGame() {
  const deck = shuffle(SUITS.flatMap((s) => RANKS.map((r) => r + s)));
  const hands = [0, 1, 2, 3].map((i) => deck.slice(i * 13, (i + 1) * 13));
  const starter = hands.findIndex((hand) => hand.includes('AS'));
  return {
    hands, turn: starter, trick: [], leader: starter, out: [],
    done: false, loser: null, firstLead: true,
    log: starter === 0 ? 'A♠ tumhare paas hai — Hukum ka Ekka chalao!' : 'Hukum ka Ekka (A♠) Bot ke paas hai.',
    announcement: '', lastKaat: '', resolving: false,
  };
}
function legalCards(game, seat) {
  const hand = game.hands[seat];
  if (game.firstLead && game.trick.length === 0) return hand.includes('AS') ? ['AS'] : [];
  if (!game.trick.length) return hand;
  const ledSuit = suit(game.trick[0].card);
  const follow = hand.filter((card) => suit(card) === ledSuit);
  return follow.length ? follow : hand;
}
function trickWinner(trick) {
  const ledSuit = suit(trick[0].card);
  return trick.filter((item) => suit(item.card) === ledSuit)
    .reduce((best, item) => value(item.card) > value(best.card) ? item : best).seat;
}
function cardAnnouncement(card) {
  const s = suit(card);
  const r = rank(card);
  const phrase = `Le ${SUIT_NAME[s]} ka ${RANK_NAME[r]}!`;
  return phrase;
}
function playCard(game, seat, card) {
  if (game.done || game.resolving || game.turn !== seat || !legalCards(game, seat).includes(card)) return game;
  const hands = game.hands.map((hand) => [...hand]);
  hands[seat] = hands[seat].filter((item) => item !== card);
  const trick = [...game.trick, { seat, card }];
  const out = hands[seat].length === 0 && !game.out.includes(seat) ? [...game.out, seat] : game.out;
  const isKaat = trick.length > 1 && suit(card) !== suit(trick[0].card);
  const announcement = isKaat ? cardAnnouncement(card) : '';
  return {
    ...game, hands, trick, out, firstLead: false,
    turn: trick.length === 4 ? seat : nextActive(seat, out),
    resolving: trick.length === 4,
    announcement,
    lastKaat: isKaat ? announcement : game.lastKaat,
    log: isKaat ? `${NAMES[seat]} ne kaat lagayi — ${announcement}` : `${NAMES[seat]} played ${rank(card)}${SYMBOL[suit(card)]}`,
  };
}
function finishTrick(game) {
  const winner = trickWinner(game.trick);
  const out = [...game.out];
  game.hands.forEach((hand, seat) => {
    if (hand.length === 0 && !out.includes(seat)) out.push(seat);
  });
  const remaining = [0, 1, 2, 3].filter((seat) => !out.includes(seat));
  const done = remaining.length <= 1;
  const loser = done ? remaining[0] : null;
  const turn = done ? winner : out.includes(winner) ? nextActive(winner, out) : winner;
  return {
    ...game, out, done, loser, turn, leader: turn, trick: [], resolving: false,
    log: done
      ? (loser === 0 ? 'Tum Bhabhi ho! Last player holding cards.' : `${NAMES[loser]} Bhabhi hai!`)
      : `${NAMES[winner]} ne baazi jeeti — agla lead unka.`,
    announcement: done ? 'Game over!' : game.announcement,
  };
}
function botChoice(game, seat) {
  const cards = legalCards(game, seat);
  if (!cards.length) return null;
  if (game.firstLead && cards.includes('AS')) return 'AS';
  if (!game.trick.length) return [...cards].sort((a, b) => value(a) - value(b))[0];
  const led = suit(game.trick[0].card);
  const follow = cards.filter((card) => suit(card) === led);
  // Bots shed low cards when following and throw their lowest card when cutting.
  return [...(follow.length ? follow : cards)].sort((a, b) => value(a) - value(b))[0];
}
function speak(text) {
  if (!text || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'hi-IN';
  utterance.rate = 1.18;
  utterance.pitch = 1.02;
  const voice = window.speechSynthesis.getVoices().find((item) => item.lang?.toLowerCase().startsWith('hi'));
  if (voice) utterance.voice = voice;
  window.speechSynthesis.speak(utterance);
}

export default function Bhabhi({ onExit }) {
  const [game, setGame] = useState(makeGame);
  const [showRules, setShowRules] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);
  const [speed, setSpeed] = useState('ultra');
  const pointer = useRef(null);
  const suppressClick = useRef(false);
  const options = useMemo(() => legalCards(game, 0), [game]);
  const sortedHand = useMemo(() => [...game.hands[0]].sort((a, b) =>
    SUITS.indexOf(suit(a)) - SUITS.indexOf(suit(b)) || value(a) - value(b)), [game.hands]);

  const choose = useCallback((card) => {
    setGame((current) => playCard(current, 0, card));
  }, []);

  useEffect(() => {
    if (game.done || !game.resolving) return undefined;
    const timer = window.setTimeout(() => setGame((current) => current.resolving ? finishTrick(current) : current), speed === 'ultra' ? 160 : speed === 'fast' ? 300 : 550);
    return () => window.clearTimeout(timer);
  }, [game, speed]);

  useEffect(() => {
    if (game.done || game.resolving || game.turn === 0) return undefined;
    const timer = window.setTimeout(() => {
      setGame((current) => {
        if (current.done || current.resolving || current.turn === 0) return current;
        const card = botChoice(current, current.turn);
        return card ? playCard(current, current.turn, card) : current;
      });
    }, speed === 'ultra' ? 95 : speed === 'fast' ? 230 : 500);
    return () => window.clearTimeout(timer);
  }, [game, speed]);

  useEffect(() => {
    if (voiceOn && game.announcement && game.announcement !== 'Game over!') speak(game.announcement);
  }, [game.announcement, voiceOn]);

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
      choose(card);
    }
  };

  return (
    <main className="page mini-game-page bhabhi-page">
      <header className="bar bhabhi-header">
        <button onClick={onExit}>← Menu</button>
        <b>🂡 Bhabhi / Thulla</b>
        <button onClick={() => setShowRules((value) => !value)}>Rules</button>
      </header>
      <div className="bhabhi-toolbar">
        <span>Fast local match · 4 players</span>
        <div className="row">
          {['slow', 'fast', 'ultra'].map((item) => <button key={item} className={speed === item ? 'gold' : ''} onClick={() => setSpeed(item)}>{item === 'ultra' ? 'Ultra' : item[0].toUpperCase() + item.slice(1)}</button>)}
          <button className={voiceOn ? 'gold' : ''} onClick={() => setVoiceOn((value) => !value)} aria-pressed={voiceOn}>{voiceOn ? '🔊 Voice on' : '🔇 Voice off'}</button>
        </div>
      </div>
      <section className="bhabhi-table">
        <div className="bhabhi-opponents">
          {[1, 2, 3].map((seat) => (
            <div className={game.turn === seat ? 'bhabhi-seat active' : 'bhabhi-seat'} key={seat}>
              <b>{NAMES[seat]}</b><span>{game.out.includes(seat) ? 'SAFE · OUT' : `${game.hands[seat].length} cards`}</span>
            </div>
          ))}
        </div>
        <div className="bhabhi-trick" aria-live="polite">
          {game.trick.length ? game.trick.map((item, index) => (
            <div className="bhabhi-played" key={`${item.seat}-${item.card}`}>
              <b>{NAMES[item.seat]}</b>
              <span className={suit(item.card) === 'H' || suit(item.card) === 'D' ? 'red-card' : ''}>{rank(item.card)}{SYMBOL[suit(item.card)]}</span>
            </div>
          )) : <p className="muted">{game.done ? 'Match complete' : `${NAMES[game.turn]} ki baari`}</p>}
        </div>
        <div className={game.turn === 0 ? 'bhabhi-seat active bhabhi-you' : 'bhabhi-seat bhabhi-you'}>
          <b>You {game.out.includes(0) ? '✓ SAFE' : ''}</b><span>{game.hands[0].length} cards · {game.turn === 0 ? 'Your turn' : 'Wait...'}</span>
        </div>
      </section>
      <div className="bhabhi-announcement" aria-live="assertive">
        <strong>{game.announcement || game.log}</strong>
        {game.lastKaat && <small>Last kaat: {game.lastKaat}</small>}
      </div>
      <p className="bhabhi-hint">{game.firstLead ? 'Opening card: Hukum ka Ekka (A♠) — fixed first lead.' : game.trick.length ? `Follow ${SUIT_NAME[suit(game.trick[0].card)]} if you have it. No suit? Kaat any card!` : 'Swipe any playable card slightly upward, or tap it.'}</p>
      <div className="bhabhi-hand" aria-label="Your cards">
        {sortedHand.map((card) => {
          const playable = game.turn === 0 && options.includes(card) && !game.done && !game.resolving;
          const red = suit(card) === 'H' || suit(card) === 'D';
          return (
            <button key={card} type="button"
              className={`bhabhi-card ${red ? 'red-card' : ''} ${playable ? 'playable' : ''}`}
              disabled={!playable}
              onPointerDown={(event) => pointerDown(event, card)}
              onPointerMove={pointerMove}
              onPointerUp={pointerUp}
              onPointerCancel={() => { pointer.current = null; }}
              onClick={() => { if (suppressClick.current) { suppressClick.current = false; return; } choose(card); }}
              aria-label={`${rank(card)} of ${SUIT_NAME[suit(card)]}`}>
              <b>{rank(card)}</b><span>{SYMBOL[suit(card)]}</span>
            </button>
          );
        })}
      </div>
      {showRules && <div className="bhabhi-rules">
        <b>Bhabhi / Thulla rules</b>
        <ol>
          <li>All 52 cards are dealt equally. The player holding A♠ (Hukum ka Ekka) leads first.</li>
          <li>Follow the led suit whenever you have a card of that suit.</li>
          <li>If you cannot follow suit, throw any card — this is called a kaat / cut.</li>
          <li>Highest card of the led suit wins the trick. The winner leads the next trick.</li>
          <li>When your hand becomes empty, you are safe. The last player with cards is Bhabhi.</li>
          <li>On a kaat, the game announces the discarded card in desi style, e.g. “Le Hukum ka Ekka!”</li>
        </ol>
      </div>}
      {game.done && <div className="bhabhi-finish">
        <h2>{game.loser === 0 ? '😅 Tum Bhabhi ho!' : `🏆 ${NAMES[game.loser]} Bhabhi hai!`}</h2>
        <p>{game.loser === 0 ? 'Next round mein bach ke!' : 'You escaped being Bhabhi.'}</p>
        <div className="row"><button className="gold big" onClick={() => setGame(makeGame())}>Play again</button><button onClick={onExit}>Menu</button></div>
      </div>}
      <p className="muted bhabhi-footnote">Local game vs 3 bots · Swipe threshold 8px · Ultra mode plays quickly. Voice requires sound enabled in your phone.</p>
    </main>
  );
}
