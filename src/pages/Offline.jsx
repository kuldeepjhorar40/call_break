import { useEffect, useRef, useState } from 'react';
import Table from '../components/Table.jsx';
import { createMatch, playAction, startNextRound, clientView, MATCH_LENGTHS } from '../game/match.js';
import { viewFor } from '../game/view.js';
import { chooseAction } from '../ai/bot.js';
import { recordRoundLearning } from '../ai/learning.js';
import { useSpeed } from '../hooks/useSpeed.js';

const SEATS = [
  { name: 'You', avatar: '🙂', bot: false },
  { name: 'Asha', avatar: '🤖', bot: true },
  { name: 'Bunty', avatar: '🤖', bot: true },
  { name: 'Chintu', avatar: '🤖', bot: true },
];

export default function Offline({ onExit }) {
  const [rounds, setRounds] = useState(7);
  const [difficulty, setDifficulty] = useState('normal');
  const speed = useSpeed();
  const [match, setMatch] = useState(null);
  const learnedRounds = useRef(0);

  useEffect(() => {
    if (!match?.history?.length) { learnedRounds.current = 0; return; }
    if (match.history.length < learnedRounds.current) learnedRounds.current = 0;
    for (const row of match.history.slice(learnedRounds.current)) recordRoundLearning(row);
    learnedRounds.current = match.history.length;
  }, [match?.history]);

  useEffect(() => {
    if (!match || match.round.phase === 'complete') return;
    const { round } = match;
    const seat =
      round.phase === 'final-bid' ? [1, 2, 3].find((s) => round.finalBids[s] === null) : round.turn || undefined;
    if (seat === undefined) return; // waiting for the human (seat 0)
    const delay = round.phase === 'final-bid' ? speed.times.bid : !round.trick.length && round.completedTricks.length ? speed.times.collect : speed.times.bot;
    const timer = setTimeout(
      () => setMatch(playAction(match, seat, chooseAction(viewFor(round, seat), difficulty))),
      delay,
    );
    return () => clearTimeout(timer);
  }, [match, difficulty, speed.times]);

  if (!match) {
    return (
      <main className="page center">
        <h2>New match</h2>
        <p>Rounds</p>
        <div className="row">
          {MATCH_LENGTHS.map((n) => (
            <button key={n} className={rounds === n ? 'gold' : ''} onClick={() => setRounds(n)}>{n}</button>
          ))}
        </div>
        <p>Computer level</p>
        <div className="row">
          {['easy', 'normal'].map((d) => (
            <button key={d} className={difficulty === d ? 'gold' : ''} onClick={() => setDifficulty(d)}>{d}</button>
          ))}
        </div>
        <button className="gold big" onClick={() => setMatch(createMatch(rounds))}>Deal</button>
        <button onClick={onExit}>Back</button>
      </main>
    );
  }

  return (
    <Table
      view={clientView(match, 0)}
      seats={SEATS}
      onAction={(action) => setMatch((m) => playAction(m, 0, action))}
      onExit={() => window.confirm('Leave this match?') && onExit()}
      resultButtons={
        match.finished ? (
          <>
            <button className="gold" onClick={() => setMatch(createMatch(match.totalRounds))}>Rematch</button>
            <button onClick={onExit}>Menu</button>
          </>
        ) : (
          <button className="gold big" onClick={() => setMatch(startNextRound(match))}>Next round</button>
        )
      }
    />
  );
}
