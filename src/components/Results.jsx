import { leaderboard } from '../game/match.js';
import { formatScore } from '../game/scoring/scoring.js';
import { scoringTargets } from '../game/trump/trump.js';
import { suitLabel } from './Panels.jsx';

export default function Results({ view, names, children }) {
  const last = view.history.at(-1);
  const targets = scoringTargets(last.bids, last.special);
  const board = leaderboard({ totals: view.totals });
  const winners = board.filter((p) => p.rank === 1).map((p) => names[p.seat]);
  const made = (seat) => view.history.filter((r) => r.scores[seat] > 0 && r.tricksWon[seat] >= scoringTargets(r.bids, r.special)[seat]).length;

  return (
    <div className="overlay">
      <div className="sheet">
        <h2>{view.finished ? `🏆 ${winners.join(' & ')} ${winners.length > 1 ? 'share the win' : 'wins'}` : `Round ${view.roundNumber}/${view.totalRounds}`}</h2>
        <p className="muted">
          KAAT {suitLabel(last.trump)}
          {last.special && ` · special contract: ${names[last.special.seat]} (${last.special.bid})`}
        </p>
        <table>
          <thead><tr><th>Player</th><th>Bid</th><th>Target</th><th>Won</th><th>Score</th></tr></thead>
          <tbody>
            {names.map((name, s) => (
              <tr key={s}>
                <td>{name}</td><td>{last.bids[s]}</td><td>{targets[s]}</td><td>{last.tricksWon[s]}</td>
                <td>{formatScore(last.scores[s])}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3>{view.finished ? 'Final rankings' : 'Leaderboard'}</h3>
        <table>
          <tbody>
            {board.map((p) => (
              <tr key={p.seat}>
                <td>#{p.rank}</td><td>{names[p.seat]}</td><td>{formatScore(p.total)}</td>
                {view.finished && <td className="muted">{made(p.seat)}/{view.history.length} contracts made</td>}
              </tr>
            ))}
          </tbody>
        </table>
        <details>
          <summary>Round history (bid / won / score)</summary>
          <table>
            <thead><tr><th>#</th>{names.map((n, s) => <th key={s}>{n}</th>)}</tr></thead>
            <tbody>
              {view.history.map((r) => (
                <tr key={r.round}>
                  <td>{r.round}</td>
                  {names.map((_, s) => <td key={s}>{r.bids[s]}/{r.tricksWon[s]}/{formatScore(r.scores[s])}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </details>
        <div className="row">{children}</div>
      </div>
    </div>
  );
}
