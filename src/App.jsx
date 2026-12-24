import { useState } from 'react';
import Offline from './pages/Offline.jsx';
import Online from './pages/Online.jsx';

export default function App() {
  const [screen, setScreen] = useState('menu');
  const home = () => setScreen('menu');
  if (screen === 'offline') return <Offline onExit={home} />;
  if (screen === 'online') return <Online onExit={home} />;
  return (
    <main className="page center">
      <h1 className="title">Call Break</h1>
      <p className="muted">♠ Hukum ♥ Paan ♣ Chidi ♦ Eent</p>
      <button className="gold big" onClick={() => setScreen('offline')}>Play vs computer</button>
      <button className="big" onClick={() => setScreen('online')}>Play with friends</button>
    </main>
  );
}
