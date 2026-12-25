import { useState } from 'react';
import Offline from './pages/Offline.jsx';
import Online from './pages/Online.jsx';
import Ludo from './pages/Ludo.jsx';
import Bhabhi from './pages/Bhabhi.jsx';
import AdRail from './components/AdRail.jsx';

export default function App() {
  const [screen,setScreen]=useState('menu');
  const home=()=>setScreen('menu');
  let content;
  if(screen==='offline')content=<Offline onExit={home}/>;
  else if(screen==='online')content=<Online onExit={home}/>;
  else if(screen==='ludo')content=<Ludo onExit={home}/>;
  else if(screen==='bhabhi')content=<Bhabhi onExit={home} onOpenSocial={()=>setScreen('online')}/>;
  else content=(
    <main className="page center home-page">
      <div className="home-brand"><span className="home-brand-mark" aria-hidden="true">♠</span><p className="eyebrow">CARDS • FRIENDS • FUN</p><h1 className="title">POLA TAU KAAT</h1><p className="muted">Apni chaal chalo. Baazi jeeto.</p></div>
      <section className="game-picker" aria-label="Choose a game">
        <article className="game-tile game-tile-active"><div className="game-tile-art" aria-hidden="true">♠ ♥ ♣ ♦</div><div className="game-tile-copy"><span className="game-status">ONLINE + OFFLINE</span><h2>Call Break</h2><p>Classic four-player card game. Computer ke saath ya doston ke saath.</p><div className="game-actions"><button className="gold big" onClick={()=>setScreen('offline')}>Play vs computer</button><button className="big" onClick={()=>setScreen('online')}>Play with friends</button></div></div></article>
        <article className="game-tile"><div className="game-tile-art">🂡</div><div className="game-tile-copy"><span className="game-status">PLAYABLE · LOCAL</span><h2>Bhabhi</h2><p>Follow suit, win tricks and avoid being the last player holding cards.</p><div className="game-actions"><button className="gold" onClick={()=>setScreen('bhabhi')}>Play Bhabhi</button></div></div></article>
        <article className="game-tile"><div className="game-tile-art">🎲</div><div className="game-tile-copy"><span className="game-status">PLAYABLE · LOCAL</span><h2>Ludo</h2><p>Race four tokens home against three computer opponents.</p><div className="game-actions"><button className="gold" onClick={()=>setScreen('ludo')}>Play Ludo</button></div></div></article>
      </section>
      <p className="home-footnote">Ads stay outside the playing area and never interrupt a live match.</p>
    </main>
  );
  return <div className="site-layout"><AdRail side="left"/><div className="site-content">{content}</div><AdRail side="right"/></div>;
}
