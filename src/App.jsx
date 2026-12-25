import { useState } from 'react';
import Offline from './pages/Offline.jsx';
import Online from './pages/Online.jsx';
import AdRail from './components/AdRail.jsx';

export default function App() {
  const [screen, setScreen] = useState('menu');
  const home = () => setScreen('menu');
  let content;

  if (screen === 'offline') content = <Offline onExit={home} />;
  else if (screen === 'online') content = <Online onExit={home} />;
  else {
    content = (
      <main className="page center">
        <h1 className="title">Call Break</h1>
        <p className="muted">♠ Hukum ♥ Paan ♣ Chidi ♦ Eent</p>
        <button className="gold big" onClick={() => setScreen('offline')}>Play vs computer</button>
        <button className="big" onClick={() => setScreen('online')}>Play with friends</button>
      </main>
    );
  }

  return (
    <div className="site-layout">
      <div className="site-content">{content}</div>
      <AdRail />
    </div>
  );
}
