import { useEffect, useRef, useState } from 'react';
import { supabase } from '../services/supabase.js';

const EMOJIS = ['😂', '👏', '🔥', '😈', '😭', '🤝', '❤️', '💀', '🫡', '😎', '🥳', '🃏'];
const CALLOUTS = ['Kaat! 🂡', 'Wah! 👏', 'Nice play 🔥', 'Oho! 😅'];

export default function MatchChat({ matchId, userId, username, onBubble }) {
  const [draft, setDraft] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState('');
  const channelRef = useRef(null);
  const onBubbleRef = useRef(onBubble);

  useEffect(() => { onBubbleRef.current = onBubble; }, [onBubble]);

  useEffect(() => {
    if (!supabase || !matchId || !userId) return undefined;
    let active = true;
    const channel = supabase.channel('match-chat-' + matchId, {
      config: { broadcast: { self: true, ack: true }, private: false },
    });
    channel
      .on('broadcast', { event: 'chat-message' }, ({ payload }) => {
        if (!active || !payload?.user_id || !payload?.body) return;
        onBubbleRef.current?.(payload);
      })
      .subscribe((status) => {
        if (!active) return;
        const ready = status === 'SUBSCRIBED';
        setConnected(ready);
        if (ready) setError('');
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setError('Quick chat disconnected. Reconnecting…');
        }
      });
    channelRef.current = channel;
    return () => {
      active = false;
      channelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [matchId, userId]);

  const send = async (body, kind = 'message') => {
    const clean = String(body || '').trim().slice(0, 120);
    if (!clean || sending) return;
    if (!channelRef.current || !connected) {
      setError('Quick chat is connecting. Try again in a moment.');
      return;
    }
    setSending(true);
    setError('');
    try {
      const { data, error: authError } = await supabase.auth.getUser();
      if (authError || !data?.user || data.user.id !== userId) {
        throw new Error('Your session expired. Sign in again.');
      }
      const payload = {
        user_id: userId,
        username: String(username || 'Player').trim().slice(0, 32) || 'Player',
        kind,
        body: clean,
        sent_at: new Date().toISOString(),
      };
      const result = await channelRef.current.send({
        type: 'broadcast',
        event: 'chat-message',
        payload,
      });
      if (result !== 'ok') throw new Error('Realtime did not accept the message. Try again.');
      if (kind === 'message') setDraft('');
      setError('');
    } catch (sendError) {
      console.error('Ephemeral match chat failed:', sendError);
      setError('Message not sent: ' + (sendError?.message || 'Connection error'));
    } finally {
      setSending(false);
    }
  };

  return (
    <section className={`match-chat ${expanded ? 'is-expanded' : ''}`} aria-label="Temporary match chat">
      <div className="match-chat-heading">
        <b>💬 Quick chat <span className={`match-chat-status ${connected ? 'online' : ''}`} aria-label={connected ? 'Connected' : 'Connecting'} /></b>
        <button type="button" aria-expanded={expanded} onClick={() => { setExpanded((value) => !value); if (expanded) setEmojiOpen(false); }}>{expanded ? 'Close' : 'Chat'}</button>
      </div>
      {error && <small className="error" role="alert">{error}</small>}
      {expanded && <>
        <div className="match-chat-tools">
          <button type="button" className={emojiOpen ? 'gold' : ''} onClick={() => setEmojiOpen((value) => !value)} aria-expanded={emojiOpen}>😊 Emoji</button>
          {CALLOUTS.map((callout) => <button key={callout} type="button" disabled={sending || !connected} onClick={() => send(callout, 'callout')}>{callout}</button>)}
        </div>
        {emojiOpen && <div className="match-emoji-picker" aria-label="Choose an emoji">
          {EMOJIS.map((emoji) => <button key={emoji} type="button" disabled={sending || !connected} onClick={() => { send(emoji, 'reaction'); setEmojiOpen(false); }} aria-label={`Send ${emoji}`}>{emoji}</button>)}
        </div>}
        <form className="match-chat-compose" onSubmit={(event) => { event.preventDefault(); send(draft); }}>
          <input aria-label="Write a quick match message" maxLength={120} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={connected ? 'Type a quick message…' : 'Connecting chat…'} />
          <button className="gold" disabled={!draft.trim() || sending || !connected}>Send</button>
        </form>
      </>}
    </section>
  );
}
