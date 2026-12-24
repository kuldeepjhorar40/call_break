import { useState } from 'react';
import { supabase, rpc } from '../services/supabase.js';

export function SignIn({ onExit }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');

  const submit = async (method) => {
    const address = email.trim();
    if (!address.includes('@')) return setMessage('Type your email address first');
    if (password.length < 6) return setMessage('Password needs at least 6 characters');
    const { data, error } = await supabase.auth[method]({ email: address, password });
    if (error) return setMessage(error.message);
    // No session after sign-up means Supabase is still asking for email confirmation.
    setMessage(data.session ? '' : 'Check your email to confirm, or turn off "Confirm email" in Supabase');
  };

  return (
    <main className="page center">
      <h2>Sign in</h2>
      <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <input type="password" placeholder="Password (6+ characters)" value={password} onChange={(e) => setPassword(e.target.value)} />
      <button className="gold big" onClick={() => submit('signInWithPassword')}>Sign in</button>
      <button className="big" onClick={() => submit('signUp')}>Create account</button>
      <p className="error">{message}</p>
      <button onClick={onExit}>Back</button>
    </main>
  );
}

const AVATARS = ['🙂', '😎', '🦁', '🐯', '🦊', '🐼', '👑', '🎩'];

export function CreateProfile({ onDone }) {
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState(AVATARS[0]);
  const [message, setMessage] = useState('');

  const save = async () => {
    try {
      await rpc('create_profile', { p_username: name, p_avatar: avatar });
      onDone();
    } catch (e) {
      setMessage(e.message);
    }
  };

  return (
    <main className="page center">
      <h2>Your player profile</h2>
      <input placeholder="Username (3-16 letters, numbers, _)" value={name} maxLength={16} onChange={(e) => setName(e.target.value)} />
      <div className="row">
        {AVATARS.map((a) => (
          <button key={a} className={a === avatar ? 'gold' : ''} onClick={() => setAvatar(a)}>{a}</button>
        ))}
      </div>
      <button className="gold big" onClick={save}>Save</button>
      <p className="error">{message}</p>
    </main>
  );
}
