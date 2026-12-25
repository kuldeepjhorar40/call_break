import Table from '../components/Table.jsx';
import { rpc, game } from '../services/supabase.js';
import { useOnlineGame } from '../hooks/useOnline.js';
import VoiceRoom from '../components/VoiceRoom.jsx';

export default function OnlineMatch({ userId, social, onExit }) {
  const { squad } = social.snapshot;
  const { view, send, connected, error } = useOnlineGame(squad.match_id, userId, squad);
  if (!view) return <main className="page center">Loading the table…</main>;

  const seats = view.seats.map((s) => ({
    ...s,
    online: s.bot || squad.members.some((m) => m.user_id === s.userId && m.online),
  }));
  const isHost = squad.host_id === userId;
  const hostOnline = seats.some((s) => s.userId === view.hostId && s.online);

  const run = async (task) => {
    try {
      await task();
    } catch (e) {
      window.alert(e.message);
    }
    social.refresh();
  };

  // Leaving a running match hands your seat to a bot.
  const leave = () => {
    if (!window.confirm('Leave the squad? A bot will take your seat.')) return;
    run(async () => {
      if (view.finished) await rpc('leave_squad');
      else await game({ type: 'leave', matchId: squad.match_id });
      onExit();
    });
  };

  let buttons = <p className="muted">Waiting for the host…</p>;
  if (view.finished && isHost) {
    buttons = (
      <>
        <button className="gold" onClick={() => run(() => game({ type: 'start', squadId: squad.id }))}>Rematch</button>
        <button onClick={() => run(() => rpc('back_to_lobby'))}>Back to lobby</button>
      </>
    );
  } else if (view.finished) {
    buttons = <button onClick={leave}>Leave squad</button>;
  } else if (view.hostId === userId || !hostOnline) {
    buttons = <button className="gold big" onClick={() => send({ type: 'next' })}>Next round</button>;
  }

  return (
    <>
    <Table
      view={view}
      matchId={squad.match_id}
      userId={userId}
      seats={seats}
      onAction={(action) => send({ type: 'act', action })}
      onExit={leave}
      resultButtons={buttons}
      banner={!connected || !navigator.onLine ? '⟳ Reconnecting…' : error}
    />
      <VoiceRoom matchId={squad.match_id} userId={userId} />
    </>
  );
}
