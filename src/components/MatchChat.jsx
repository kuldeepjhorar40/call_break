import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../services/supabase.js';

const EMOJIS = ['😂', '👏', '🔥', '😈', '😭', '🤝', '❤️', '💀', '🫡', '😎', '🥳', '🃏'];
const CALLOUTS = ['Kaat! 🂡', 'Wah! 👏', 'Nice play 🔥', 'Oho! 😅'];

export default function MatchChat({ matchId, userId, username, onBubble }) {
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef(null);
  const alive = useRef(true);
  const seenMessageIds = useRef(new Set());
  const initialLoadComplete = useRef(false);

  const mergeMessages = useCallback((rows, notify = false) => {
    if (!rows?.length) return;
    rows.forEach((message) => {
      const id = String(message.id);
      if (!seenMessageIds.current.has(id)) {
        seenMessageIds.current.add(id);
        if (notify) onBubble?.(message);
      }
    });
    setMessages((old) => {
      const byId = new Map(old.map((message) => [String(message.id), message]));
      rows.forEach((message) => byId.set(String(message.id), message));
      return [...byId.values()].sort((a, b) => new Date(a.created_at) - new Date(b.created_at)).slice(-60);
    });
  }, [onBubble]);

  const loadMessages = useCallback(async () => {
    if (!supabase || !matchId || !userId) return;
    const { data, error: loadError } = await supabase.from('match_messages')
      .select('id, user_id, username, kind, body, created_at')
      .eq('match_id', matchId).order('created_at', { ascending: false }).limit(60);
    if (!alive.current) return;
    if (loadError) setError('Chat load failed: ' + loadError.message);
    else { mergeMessages((data || []).reverse(), initialLoadComplete.current); initialLoadComplete.current = true; setError(''); }
  }, [matchId, userId, mergeMessages]);

  useEffect(() => {
    alive.current = true;
    if (!matchId || !userId || !supabase) return undefined;
    loadMessages();
    const channel = supabase.channel('match-chat-' + matchId)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'match_messages', filter: 'match_id=eq.' + matchId,
      }, ({ new: row }) => mergeMessages([row], true))
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setError('Live chat reconnecting…');
        if (status === 'SUBSCRIBED') loadMessages();
      });
    // Polling is a safety net: a message still appears if a Realtime event is missed.
    const poll = window.setInterval(loadMessages, 2500);
    return () => {
      alive.current = false;
      window.clearInterval(poll);
      supabase.removeChannel(channel);
    };
  }, [matchId, userId, loadMessages, mergeMessages]);

  useEffect(() => {
    if (expanded) endRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [messages, expanded]);

  const send = async (body, kind = 'message') => {
    const clean = String(body || '').trim().slice(0, 240);
    if (!clean || sending) return;
    if (!supabase) { setError('Chat is not connected: Supabase client is missing.'); return; }
    if (!matchId || !userId) { setError('Chat cannot send: match or signed-in player ID is missing.'); return; }
    setSending(true);
    setError('');
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData?.user) throw new Error('Your session expired. Sign in again.');
      if (authData.user.id !== userId) throw new Error('Player session mismatch. Refresh the game and sign in again.');
      const safeName = String(username || 'Player').trim().slice(0, 32) || 'Player';
      // Do not request INSERT ... RETURNING. The insert policy is authoritative;
      // fetching the row separately avoids a failed RETURNING/SELECT being
      // mistaken for a failed message write.
      const { error: insertError } = await supabase.from('match_messages').insert({
        match_id: matchId, user_id: authData.user.id, username: safeName, kind, body: clean,
      });
      if (insertError) throw insertError;
      if (kind === 'message') setDraft('');
      await loadMessages();
      setError('');
    } catch (sendError) {
      console.error('Match chat send failed:', sendError);
      setError('Message not sent: ' + (sendError?.message || sendError?.code || 'Network error'));
    } finally {
      setSending(false);
    }
  };

  return (
    <section className={`match-chat ${expanded ? 'is-expanded' : ''}`} aria-label="Match chat">
      <div className="match-chat-heading">
        <b>💬 Table chat</b>
        <button type="button" onClick={() => setExpanded((value) => !value)}>{expanded ? 'Hide chat' : `Open chat · ${messages.length}`}</button>
      </div>
      {error && <small className="error" role="alert">{error}</small>}
      {expanded && <>
        <div className="match-chat-tools">
          <button type="button" className={emojiOpen ? 'gold' : ''} onClick={() => setEmojiOpen((value) => !value)} aria-expanded={emojiOpen}>😊 Emoji</button>
          {CALLOUTS.map((callout) => <button key={callout} type="button" disabled={sending} onClick={() => send(callout, 'callout')}>{callout}</button>)}
        </div>
        {emojiOpen && <div className="match-emoji-picker" aria-label="Choose an emoji">
          {EMOJIS.map((emoji) => <button key={emoji} type="button" disabled={sending} onClick={() => { send(emoji, 'reaction'); setEmojiOpen(false); }} aria-label={`Send ${emoji}`}>{emoji}</button>)}
        </div>}
        <div className="match-chat-log" aria-live="polite">
          {messages.length === 0 && <p className="muted">No messages yet. Say hello!</p>}
          {messages.map((message) => <div key={message.id} className={`chat-message chat-${message.kind}`}>
            <span>{message.kind === 'reaction' ? <><b>{message.username}</b> {message.body}</> : <><b>{message.username}</b> {message.body}</>}</span>
            <time>{new Date(message.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
          </div>)}
          <div ref={endRef} />
        </div>
        <form className="match-chat-compose" onSubmit={(event) => { event.preventDefault(); send(draft); }}>
          <input aria-label="Write a match message" maxLength={240} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Type a message…" />
          <button className="gold" disabled={!draft.trim() || sending}>Send</button>
        </form>
      </>}
    </section>
  );
}
