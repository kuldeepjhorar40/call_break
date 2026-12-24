import { supabase } from '../services/supabase.js';
import { useSession, useSocial } from '../hooks/useOnline.js';
import { SignIn, CreateProfile } from './Auth.jsx';
import Lobby from './Lobby.jsx';
import OnlineMatch from './OnlineMatch.jsx';

function SignedIn({ userId, onExit }) {
  const social = useSocial(userId);
  const { snapshot } = social;
  if (!snapshot) return <main className="page center">{social.error || 'Connecting…'}</main>;
  if (!snapshot.me) return <CreateProfile onDone={social.refresh} />;
  if (snapshot.squad?.status === 'playing' && snapshot.squad.match_id) {
    return <OnlineMatch userId={userId} social={social} onExit={onExit} />;
  }
  return <Lobby social={social} onExit={onExit} />;
}

export default function Online({ onExit }) {
  if (!supabase) {
    return (
      <main className="page center">
        <p>Online play is not set up yet. Add the two Supabase variables (see HOSTING.md).</p>
        <button onClick={onExit}>Back</button>
      </main>
    );
  }
  return <Session onExit={onExit} />;
}

function Session({ onExit }) {
  const session = useSession();
  if (session === undefined) return <main className="page center">Loading…</main>;
  if (!session) return <SignIn onExit={onExit} />;
  return <SignedIn key={session.user.id} userId={session.user.id} onExit={onExit} />;
}
