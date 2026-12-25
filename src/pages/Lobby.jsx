import { useState } from 'react';
import { supabase, rpc, game } from '../services/supabase.js';
import { MATCH_LENGTHS } from '../game/match.js';

const Status = ({ on }) => <><i className={on ? 'dot' : 'dot off'} /> <small>{on ? 'online' : 'offline'}</small></>;

export default function Lobby({ social, onExit }) {
  const { snapshot, refresh } = social;
  const { me, friends, requests, invites, squad } = snapshot;
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [customRounds, setCustomRounds] = useState(String(squad?.total_rounds ?? 7));

  const run = async (task) => {
    setBusy(true);
    try { await task(); setMessage(''); }
    catch (e) { setMessage(e.message); }
    await refresh();
    setBusy(false);
  };
  const call = (name, args) => () => run(() => rpc(name, args));
  const setRounds = (n) => run(() => rpc('set_options', { p_rounds: n, p_difficulty: squad.difficulty }));

  const members = squad?.members ?? [];
  const isHost = squad?.host_id === me.id;
  const mine = members.find((m) => m.user_id === me.id);
  const connected = members.filter((m) => !m.is_bot && m.online).length;
  const canStart = members.length === 4 && members.every((m) => m.is_bot || m.user_id === me.id || (m.ready && m.online));
  const parsedCustomRounds = Number(customRounds);
  const validCustomRounds = Number.isInteger(parsedCustomRounds) && parsedCustomRounds >= 1 && parsedCustomRounds <= 100;

  return (
    <main className="page lobby-page">
      <header className="bar lobby-header">
        <button onClick={onExit}>← Menu</button>
        <span>{me.avatar} {me.username} · ID {me.player_code}</span>
        <button onClick={() => supabase.auth.signOut()}>Sign out</button>
      </header>
      {(message || social.error) && <p className="error">{message || social.error}</p>}

      {invites.map((i) => (
        <div key={i.id} className="box lobby-row">
          <b>{i.from} invited you to play</b>
          <div className="lobby-row-actions">
            <button className="gold" disabled={busy} onClick={call('respond_invite', { p_invite: i.id, p_accept: true })}>Accept</button>
            <button disabled={busy} onClick={call('respond_invite', { p_invite: i.id, p_accept: false })}>Decline</button>
          </div>
        </div>
      ))}

      <section className="lobby-section">
        <div className="section-heading">
          <h2>Squad</h2>
          {squad && <span className="muted">{connected} real player(s) connected</span>}
        </div>
        {!squad ? (
          <button className="gold big" disabled={busy} onClick={call('create_squad')}>Create a squad</button>
        ) : (
          <>
            <div className="seat-list">
              {[0, 1, 2, 3].map((seat) => {
                const m = members.find((x) => x.seat === seat);
                return (
                  <div key={seat} className="box lobby-seat">
                    <div className="lobby-seat-person">
                      {!m ? <span className="muted">Seat {seat + 1}: empty</span> : m.is_bot ? (
                        <span>🤖 Bot {seat + 1} <small className="badge">BOT</small> Ready</span>
                      ) : (
                        <span>{m.avatar} {m.name} <small className="badge">HUMAN</small> {squad.host_id === m.user_id && '👑 '}
                          <Status on={m.online} /> · {m.ready || squad.host_id === m.user_id ? 'Ready' : 'Not ready'}
                        </span>
                      )}
                    </div>
                    <div className="lobby-row-actions">
                      {isHost && !m && <button disabled={busy} onClick={call('add_bot', { p_seat: seat })}>Add bot</button>}
                      {isHost && m && m.user_id !== me.id && <button disabled={busy} onClick={call('remove_seat', { p_seat: seat })}>Remove</button>}
                    </div>
                  </div>
                );
              })}
            </div>

            <section className="lobby-options">
              <h3>Match settings</h3>
              {isHost ? (
                <>
                  <div className="setting-block">
                    <span className="setting-label">Rounds</span>
                    <div className="row setting-options">
                      {MATCH_LENGTHS.map((n) => (
                        <button key={n} className={squad.total_rounds === n ? 'gold' : ''}
                          disabled={busy} onClick={() => setRounds(n)}>{n}</button>
                      ))}
                    </div>
                    <div className="custom-round-row">
                      <label htmlFor="custom-rounds">Custom rounds (1–100)</label>
                      <div className="custom-round-controls">
                        <input id="custom-rounds" type="number" min="1" max="100" step="1"
                          value={customRounds} onChange={(e) => setCustomRounds(e.target.value)} />
                        <button disabled={!validCustomRounds || busy} className={squad.total_rounds === parsedCustomRounds ? 'gold' : ''}
                          onClick={() => setRounds(parsedCustomRounds)}>Set rounds</button>
                      </div>
                    </div>
                  </div>
                  <div className="setting-block">
                    <span className="setting-label">Computer difficulty</span>
                    <div className="row setting-options">
                      {['easy', 'normal'].map((d) => (
                        <button key={d} className={squad.difficulty === d ? 'gold' : ''} disabled={busy}
                          onClick={() => run(() => rpc('set_options', { p_rounds: squad.total_rounds, p_difficulty: d }))}>{d}</button>
                      ))}
                    </div>
                  </div>
                </>
              ) : <p className="muted">Host selected {squad.total_rounds} rounds · {squad.difficulty} bots.</p>}
            </section>

            <div className="lobby-primary-actions">
              {isHost ? (
                <button className="gold lobby-start" disabled={!canStart || busy}
                  onClick={() => run(() => game({ type: 'start', squadId: squad.id }))}>Start match</button>
              ) : (
                <button className="gold lobby-start" disabled={busy}
                  onClick={call('set_ready', { p_ready: !mine?.ready })}>{mine?.ready ? 'Not ready' : 'I am ready'}</button>
              )}
              <button className="lobby-leave" disabled={busy} onClick={call('leave_squad')}>Leave squad</button>
            </div>
            {!canStart && isHost && <p className="muted lobby-hint">Fill all four seats. Every online human player must be ready.</p>}
          </>
        )}
      </section>

      <section className="lobby-section friends-section">
        <div className="section-heading">
          <h2>Friends</h2>
          <button className="gold" onClick={() => setAdding(!adding)}>{adding ? 'Close' : '+ Add Friend'}</button>
        </div>
        {adding && (
          <div className="friend-search">
            <div className="row">
              <input placeholder="Username or player ID" value={query} onChange={(e) => setQuery(e.target.value)} />
              <button disabled={busy || query.trim().length < 3} onClick={() => run(async () => setResults(await rpc('search_players', { p_query: query.trim() })))}>Search</button>
            </div>
            {results?.length === 0 && <p className="muted">No player found (type at least 3 characters).</p>}
            {results?.map((p) => (
              <div key={p.id} className="box lobby-row">
                <span>{p.avatar} {p.username} <small>{p.player_code}</small></span>
                <button disabled={busy} onClick={call('send_friend_request', { p_to: p.id })}>Send request</button>
              </div>
            ))}
          </div>
        )}
        {requests.map((r) => (
          <div key={r.id} className="box lobby-row">
            <span>{r.avatar} {r.username} wants to be friends</span>
            <div className="lobby-row-actions">
              <button className="gold" disabled={busy} onClick={call('respond_friend_request', { p_from: r.id, p_accept: true })}>Accept</button>
              <button disabled={busy} onClick={call('respond_friend_request', { p_from: r.id, p_accept: false })}>Decline</button>
            </div>
          </div>
        ))}
        {friends.length === 0 && <p className="muted">No friends yet.</p>}
        {friends.map((f) => (
          <div key={f.id} className="box lobby-row friend-row">
            <span>{f.avatar} {f.username} <Status on={f.online} /></span>
            <div className="lobby-row-actions">
              {isHost && !members.some((m) => m.user_id === f.id) && (
                <button className="gold" disabled={!f.online || busy} onClick={call('invite_friend', { p_friend: f.id })}>Invite</button>
              )}
              <button disabled={busy} onClick={() => window.confirm(`Remove ${f.username}?`) && run(() => rpc('remove_friend', { p_other: f.id }))}>Unfriend</button>
            </div>
          </div>
        ))}
      </section>
    </main>
  );
}
