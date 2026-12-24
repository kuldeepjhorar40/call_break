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

  const run = async (task) => {
    setBusy(true);
    try {
      await task();
      setMessage('');
    } catch (e) {
      setMessage(e.message);
    }
    await refresh();
    setBusy(false);
  };
  const call = (name, args) => () => run(() => rpc(name, args));

  const members = squad?.members ?? [];
  const isHost = squad?.host_id === me.id;
  const mine = members.find((m) => m.user_id === me.id);
  const connected = members.filter((m) => !m.is_bot && m.online).length;
  const canStart = members.length === 4 && members.every((m) => m.is_bot || m.user_id === me.id || (m.ready && m.online));

  return (
    <main className="page">
      <header className="bar">
        <button onClick={onExit}>← Menu</button>
        <span>{me.avatar} {me.username} · ID {me.player_code}</span>
        <button onClick={() => supabase.auth.signOut()}>Sign out</button>
      </header>
      {(message || social.error) && <p className="error">{message || social.error}</p>}

      {invites.map((i) => (
        <div key={i.id} className="box">
          <b>{i.from}</b> invited you to play
          <span>
            <button className="gold" disabled={busy} onClick={call('respond_invite', { p_invite: i.id, p_accept: true })}>Accept</button>
            <button onClick={call('respond_invite', { p_invite: i.id, p_accept: false })}>Decline</button>
          </span>
        </div>
      ))}

      <h2>Squad</h2>
      {!squad ? (
        <button className="gold big" disabled={busy} onClick={call('create_squad')}>Create a squad</button>
      ) : (
        <>
          <p className="muted">{connected} real player(s) connected</p>
          {[0, 1, 2, 3].map((seat) => {
            const m = members.find((x) => x.seat === seat);
            return (
              <div key={seat} className="box">
                {!m ? <span className="muted">Seat {seat + 1}: empty</span> : m.is_bot ? (
                  <span>🤖 Bot {seat + 1} <small className="badge">BOT</small> Ready</span>
                ) : (
                  <span>
                    {m.avatar} {m.name} <small className="badge">HUMAN</small> {squad.host_id === m.user_id && '👑 '}
                    <Status on={m.online} /> · {m.ready || squad.host_id === m.user_id ? 'Ready' : 'Not ready'}
                  </span>
                )}
                {isHost && !m && <button onClick={call('add_bot', { p_seat: seat })}>Add bot</button>}
                {isHost && m && m.user_id !== me.id && <button onClick={call('remove_seat', { p_seat: seat })}>Remove</button>}
              </div>
            );
          })}
          {isHost ? (
            <>
              <p>Rounds and bot level</p>
              <div className="row">
                {MATCH_LENGTHS.map((n) => (
                  <button key={n} className={squad.total_rounds === n ? 'gold' : ''}
                    onClick={call('set_options', { p_rounds: n, p_difficulty: squad.difficulty })}>{n}</button>
                ))}
                {['easy', 'normal'].map((d) => (
                  <button key={d} className={squad.difficulty === d ? 'gold' : ''}
                    onClick={call('set_options', { p_rounds: squad.total_rounds, p_difficulty: d })}>{d}</button>
                ))}
              </div>
              <button className="gold big" disabled={!canStart || busy}
                onClick={() => run(() => game({ type: 'start', squadId: squad.id }))}>Start match</button>
            </>
          ) : (
            <button className="gold big" onClick={call('set_ready', { p_ready: !mine?.ready })}>
              {mine?.ready ? 'Not ready' : 'I am ready'}
            </button>
          )}
          <button onClick={call('leave_squad')}>Leave squad</button>
        </>
      )}

      <h2>Friends <button className="gold" onClick={() => setAdding(!adding)}>+ Add Friend</button></h2>
      {adding && (
        <div>
          <div className="row">
            <input placeholder="Username or player ID" value={query} onChange={(e) => setQuery(e.target.value)} />
            <button onClick={() => run(async () => setResults(await rpc('search_players', { p_query: query.trim() })))}>Search</button>
          </div>
          {results?.length === 0 && <p className="muted">No player found (type at least 3 characters).</p>}
          {results?.map((p) => (
            <div key={p.id} className="box">
              <span>{p.avatar} {p.username} <small>{p.player_code}</small></span>
              <button onClick={call('send_friend_request', { p_to: p.id })}>Send request</button>
            </div>
          ))}
        </div>
      )}
      {requests.map((r) => (
        <div key={r.id} className="box">
          <span>{r.avatar} {r.username} wants to be friends</span>
          <span>
            <button className="gold" onClick={call('respond_friend_request', { p_from: r.id, p_accept: true })}>Accept</button>
            <button onClick={call('respond_friend_request', { p_from: r.id, p_accept: false })}>Decline</button>
          </span>
        </div>
      ))}
      {friends.length === 0 && <p className="muted">No friends yet.</p>}
      {friends.map((f) => (
        <div key={f.id} className="box">
          <span>{f.avatar} {f.username} <Status on={f.online} /></span>
          <span>
            {isHost && !members.some((m) => m.user_id === f.id) && (
              <button className="gold" disabled={!f.online || busy} onClick={call('invite_friend', { p_friend: f.id })}>Invite</button>
            )}
            <button onClick={() => window.confirm(`Remove ${f.username}?`) && run(() => rpc('remove_friend', { p_other: f.id }))}>Unfriend</button>
          </span>
        </div>
      ))}
    </main>
  );
}
