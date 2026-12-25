import { useEffect, useRef, useState } from 'react';
import { supabase, rpc } from '../services/supabase.js';
import { useSession, useSocial } from '../hooks/useOnline.js';
import VoiceRoom from '../components/VoiceRoom.jsx';

const REACTIONS = ['😂', '👏', '🔥', '😈', '😭', '🤝', '🂡', '💯'];

function SignedOut({ onOpenSocial }) {
  return (
    <section className="bhabhi-social">
      <div className="bhabhi-social-head"><b>Friends, voice & chat</b><span className="muted">Sign in to connect</span></div>
      <p className="muted">Add friends, chat with emojis and start a voice call while playing against bots.</p>
      <button className="gold" onClick={onOpenSocial}>Sign in / Open friends</button>
    </section>
  );
}

function DirectChat({ userId, friend }) {
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [status, setStatus] = useState('Connecting chat…');
  const [sending, setSending] = useState(false);
  const pair = [userId, friend.id].sort().join('-');
  const channelName = `bhabhi-chat-${pair}`;

  useEffect(() => {
    let live = true;
    const channel = supabase.channel(channelName, {
      config: { broadcast: { self: false, ack: true }, presence: { key: userId } },
    });
    channelRef.current = channel;\n    channel.on('broadcast', { event: 'message' }, ({ payload }) => {
      if (!live || !payload?.body) return;
      setMessages((old) => [...old.slice(-49), payload]);
    });
    channel.subscribe(async (state) => {
      if (!live) return;
      if (state === 'SUBSCRIBED') {
        const result = await channel.track({ user_id: userId, joined_at: new Date().toISOString() });
        setStatus(result === 'ok' ? (friend.online ? 'Connected · messages are live' : 'Chat ready · friend is offline') : 'Chat presence unavailable');
      } else if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT') setStatus('Chat connection unavailable');
    });
    return () => { live = false; channelRef.current = null; supabase.removeChannel(channel); };
  }, [channelName, userId, friend.online]);

  const send = async (body, kind = 'text') => {
    const clean = body.trim().slice(0, 240);
    if (!clean || sending) return;
    setSending(true);
    const channel = supabase.channel(channelName, { config: { broadcast: { self: false, ack: true } } });
    // Reuse the subscribed channel where possible via the shared topic.
    const payload = { id: crypto.randomUUID(), from: userId, username: 'You', body: clean, kind, time: new Date().toISOString() };
    const result = await channel.send({ type: 'broadcast', event: 'message', payload });
    if (result === 'ok') {
      setMessages((old) => [...old.slice(-49), payload]);
      if (kind === 'text') setDraft('');
    } else setStatus('Message not sent — reconnect chat');
    setSending(false);
  };

  return (
    <div className="bhabhi-direct">
      <div className="bhabhi-direct-title"><b>Chat with {friend.avatar} {friend.username}</b><small>{status}</small></div>
      <div className="bhabhi-reactions">
        {REACTIONS.map((emoji) => <button key={emoji} type="button" disabled={sending} onClick={() => send(emoji, 'emoji')}>{emoji}</button>)}
      </div>
      <div className="bhabhi-chat-log" aria-live="polite">
        {messages.length === 0 && <small className="muted">Send the first emoji or message.</small>}
        {messages.map((message) => <div className={message.from === userId ? 'bhabhi-chat-bubble mine' : 'bhabhi-chat-bubble'} key={message.id}>
          <b>{message.from === userId ? 'You' : friend.username}</b><span>{message.body}</span>
        </div>)}
      </div>
      <form className="bhabhi-chat-compose" onSubmit={(event) => { event.preventDefault(); send(draft); }}>
        <input value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={240} placeholder="Message your friend…" />
        <button className="gold" disabled={sending || !draft.trim()}>Send</button>
      </form>
      <VoiceRoom matchId={pair} userId={userId} />
      <small className="muted">Direct chat is live while both friends have this chat open; messages are not stored as match history.</small>
    </div>
  );
}

function FriendsPanel({ userId, onOpenSocial }) {
  const social = useSocial(userId);
  const { snapshot, refresh, error } = social;
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const run = async (task) => {
    setBusy(true);
    try { await task(); setMessage(''); await refresh(); }
    catch (e) { setMessage(e.message); }
    finally { setBusy(false); }
  };

  if (!snapshot) return <section className="bhabhi-social"><b>Friends & voice</b><p className="muted">{error || 'Loading friends…'}</p></section>;
  if (!snapshot.me) return <section className="bhabhi-social"><b>Finish your player profile</b><p className="muted">Create a player ID before adding friends.</p><button className="gold" onClick={onOpenSocial}>Create profile</button></section>;

  const search = async () => {
    await run(async () => setResults(await rpc('search_players', { p_query: query.trim() })));
  };
  const addFriend = (id) => run(() => rpc('send_friend_request', { p_to: id }));
  const respond = (id, accept) => run(() => rpc('respond_friend_request', { p_from: id, p_accept: accept }));

  return (
    <section className="bhabhi-social">
      <div className="bhabhi-social-head"><b>Friends, voice & chat</b><span>{snapshot.friends.length} friends</span></div>
      {(message || error) && <p className="error">{message || error}</p>}
      <form className="bhabhi-friend-search" onSubmit={(event) => { event.preventDefault(); search(); }}>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search username or Player ID" minLength={3} />
        <button disabled={busy || query.trim().length < 3}>Search</button>
      </form>
      {results.map((player) => <div className="bhabhi-friend-row" key={player.id}>
        <span>{player.avatar} {player.username} · {player.player_code}</span>
        <button disabled={busy} onClick={() => addFriend(player.id)}>Add friend</button>
      </div>)}
      {snapshot.requests.map((request) => <div className="bhabhi-friend-row" key={request.id}>
        <span>{request.avatar} {request.username} · request</span>
        <div className="row"><button className="gold" disabled={busy} onClick={() => respond(request.id, true)}>Accept</button><button disabled={busy} onClick={() => respond(request.id, false)}>Decline</button></div>
      </div>)}
      {snapshot.friends.map((friend) => <div className={selected?.id === friend.id ? 'bhabhi-friend-row selected' : 'bhabhi-friend-row'} key={friend.id}>
        <span>{friend.avatar} {friend.username} <i className={friend.online ? 'dot' : 'dot off'} /> <small>{friend.online ? 'online' : 'offline'}</small></span>
        <button className={selected?.id === friend.id ? 'gold' : ''} onClick={() => setSelected(friend)}>{selected?.id === friend.id ? 'Selected' : 'Chat / Call'}</button>
      </div>)}
      {snapshot.friends.length === 0 && <p className="muted">No friends yet. Search by username or Player ID to add one.</p>}
      {selected && <DirectChat key={selected.id} userId={userId} friend={selected} />}
    </section>
  );
}

export default function BhabhiSocial({ onOpenSocial }) {
  if (!supabase) return <SignedOut onOpenSocial={onOpenSocial} />;
  return <SessionGate onOpenSocial={onOpenSocial} />;
}

function SessionGate({ onOpenSocial }) {
  const session = useSession();
  if (session === undefined) return <section className="bhabhi-social">Connecting to friends…</section>;
  if (!session) return <SignedOut onOpenSocial={onOpenSocial} />;
  return <FriendsPanel userId={session.user.id} onOpenSocial={onOpenSocial} />;
}
