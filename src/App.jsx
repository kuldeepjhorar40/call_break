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
      <main className="page center home-page">
        <div className="home-brand">
          <span className="home-brand-mark" aria-hidden="true">♠</span>
          <p className="eyebrow">CARDS • FRIENDS • FUN</p>
          <h1 className="title">POLA TAU KAAT</h1>
          <p className="muted">Apni chaal chalo. Baazi jeeto.</p>
        </div>

        <section className="game-picker" aria-label="Choose a game">
          <article className="game-tile game-tile-active">
            <div className="game-tile-art" aria-hidden="true">♠ ♥ ♣ ♦</div>
            <div className="game-tile-copy">
              <span className="game-status">PLAY NOW</span>
              <h2>Call Break</h2>
              <p>Classic 4-player card game. Computer ke saath ya doston ke saath.</p>
              <div className="game-actions">
                <button className="gold big" onClick={() => setScreen('offline')}>Play vs computer</button>
                <button className="big" onClick={() => setScreen('online')}>Play with friends</button>
              </div>
            </div>
          </article>

          <article className="game-tile game-tile-soon">
            <div className="game-tile-art" aria-hidden="true">🂡</div>
            <div className="game-tile-copy">
              <span className="game-status">COMING SOON</span>
              <h2>Bhabhi</h2>
              <p>Traditional trick-taking card game.</p>
            </div>
          </article>

          <article className="game-tile game-tile-soon">
            <div className="game-tile-art" aria-hidden="true">🎲</div>
            <div className="game-tile-copy">
              <span className="game-status">COMING SOON</span>
              <h2>Ludo</h2>
              <p>Classic board game for friends and family.</p>
            </div>
          </article>
        </section>
        <p className="home-footnote">More games are on the way. Ads stay outside the playing area.</p>
      </main>
    );
  }

  return (
    <div className="site-layout">
      <AdRail side="left" />
      <div className="site-content">{content}</div>
      <AdRail side="right" />
    </div>
  );
}
