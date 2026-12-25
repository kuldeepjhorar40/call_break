import { useEffect, useRef, useState } from 'react';
import { supabase } from '../services/supabase.js';

const QUICK_REACTIONS = ['😂', '👏', '🔥', '😈', '😭', '🤝'];
const CALLOUTS = ['Kaat! 🂡', 'Wah! 👏', 'Nice play 🔥', 'Oho! 😅'];

export default function MatchChat({ matchId, userId, username }) {
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef(null);

  useEffect(() => {
    if (!matchId || !userId) return undefined;
    let live = true;
    supabase.from('match_messages')
      .select('id, user_id, username, kind, body, created_at')
      .eq('match_id', matchId).order('created_at', { ascending: true }).limit(40)
      .then(({ data, error: loadError }) => {
        if (!live) return;
        if (loadError) setError('Chat unavailable');
        else setMessages(data ?? []);
      });
    const channel = supabase.channel(`match-chat-${matchId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'match_messages', filter: `match_id=eq.${matchId}` },
        ({ new: row }) => setMessages((old) => old.some((m) => m.id === row.id) ? old : [...old.slice(-39), row]))
      .subscribe();
    return () => { live = false; supabase.removeChannel(channel); };
  }, [matchId, userId]);

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [messages, expanded]);

  const send = async (body, kind = 'message') => {
    const clean = body.trim().slice(0, 240);
    if (!clean || sending) return;
    setSending(true);
    setError('');
    const { error: insertError } = await supabase.from('match_messages').insert({
      match_id: matchId, user_id: userId, username: username || 'Player', kind, body: clean,
    });
    if (insertError) setError('Message could not be sent');
    setSending(false);
    if (kind === 'message') setDraft('');
  };

  return (
    <section className={`match-chat ${expanded ? 'is-expanded' : ''}`} aria-label="Match chat">
      <div className="match-chat-heading">
        <b>Table chat</b>
        <button type="button" onClick={() => setExpanded((v) => !v)}>{expanded ? 'Hide' : `Chat · ${messages.length}`}</button>
      </div>
      <div className="match-chat-tools">
        {QUICK_REACTIONS.map((emoji) => <button key={emoji} type="button" disabled={sending} onClick={() => send(emoji, 'reaction')} aria-label={`Send ${emoji} reaction`}>{emoji}</button>)}
        {CALLOUTS.map((callout) => <button key={callout} type="button" disabled={sending} onClick={() => send(callout, 'callout')}>{callout}</button>)}
      </div>
      {expanded && (
        <>
          <div className="match-chat-log" aria-live="polite">
            {messages.length === 0 && <p className="muted">No messages yet. Send the first reaction!</p>}
            {messages.map((m) => (
              <div key={m.id} className={`chat-message chat-${m.kind}`}>
                <span>{m.kind === 'reaction' ? m.body : <><b>{m.username}</b> {m.body}</>}</span>
                <time>{new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
              </div>
            ))}
            <div ref={endRef} />
          </div>
          <form className="match-chat-compose" onSubmit={(e) => { e.preventDefault(); send(draft); }}>
            <input aria-label="Write a match message" maxLength={240} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Say something…" />
            <button className="gold" disabled={!draft.trim() || sending}>Send</button>
          </form>
          {error && <small className="error">{error}</small>}
        </>
      )}
    </section>
  );
}
