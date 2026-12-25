import { useEffect, useMemo, useState } from 'react';

const COLORS = ['#e34b4b', '#f2c94c', '#3b82d8', '#39a96b'];
const NAMES = ['You', 'Bot 1', 'Bot 2', 'Bot 3'];
const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
const START = [0, 13, 26, 39];
const TRACK = Array.from({ length: 52 }, (_, i) => {
  const a = (i / 52) * Math.PI * 2 - Math.PI / 2;
  return [250 + Math.cos(a) * 174, 250 + Math.sin(a) * 174];
});
const HOME = [[95,95],[405,95],[405,405],[95,405]];
const initial = () => ({ tokens: Array.from({length:4},()=>[-1,-1,-1,-1]), turn:0, dice:null, winner:null, log:'Roll the dice. You play red.' });
function legal(tokens, player, dice) {
  return tokens[player].map((p,i)=>({p,i})).filter(({p}) => p === -1 ? dice===6 : p+dice<=57);
}
function globalPos(player, progress) { return (START[player]+progress)%52; }
function move(state, tokenIndex) {
  const next={...state,tokens:state.tokens.map(a=>[...a])};
  const p=next.tokens[state.turn][tokenIndex];
  const q=p===-1?0:p+state.dice;
  next.tokens[state.turn][tokenIndex]=q;
  let captured=0;
  if(q>=0&&q<=51&&!SAFE.has(globalPos(state.turn,q))){
    for(let seat=0;seat<4;seat++) if(seat!==state.turn){
      next.tokens[seat]=next.tokens[seat].map(v=>{
        if(v>=0&&v<=51&&globalPos(seat,v)===globalPos(state.turn,q)){captured++;return -1;} return v;
      });
    }
  }
  if(next.tokens[state.turn].every(v=>v===57)) next.winner=state.turn;
  next.log=next.winner!==null?NAMES[next.winner]+' wins!':captured?'Capture! Opponent sent home.':q===57?'Token reached home!':'Token moved.';
  if(state.dice!==6) next.turn=(state.turn+1)%4;
  next.dice=null;
  return next;
}
function roll(state) {
  const dice=1+Math.floor(Math.random()*6);
  return {...state,dice,log:NAMES[state.turn]+' rolled '+dice+'.'};
}
function point(player,progress,index) {
  if(progress===-1){const [x,y]=HOME[player];return [x+(index%2)*25-12,y+Math.floor(index/2)*25-12];}
  if(progress>=52){const [x,y]=HOME[player];const t=progress-51;return [x+(250-x)*t/7,y+(250-y)*t/7];}
  return TRACK[globalPos(player,progress)];
}
export default function Ludo({onExit}) {
 const [game,setGame]=useState(initial);
 const [busy,setBusy]=useState(false);
 const options=game.dice===null?[]:legal(game.tokens,game.turn,game.dice);
 const rollDice=()=>{if(game.turn!==0||game.dice!==null||game.winner!==null)return;setGame(s=>roll(s));};
 const choose=i=>{if(game.turn!==0||game.dice===null||!options.some(x=>x.i===i))return;setGame(s=>move(s,i));};
 useEffect(()=>{
  if(game.turn===0||game.winner!==null)return;
  const timer=setTimeout(()=>{
   if(game.dice===null){setGame(s=>roll(s));return;}
   const opts=legal(game.tokens,game.turn,game.dice);
   if(!opts.length){setGame(s=>({...s,dice:null,turn:(s.turn+1)%4,log:'No legal move.'}));return;}
   const pick=opts.find(x=>x.p>=0&&x.p<=51&&game.tokens.some((arr,seat)=>seat!==game.turn&&arr.some(v=>v>=0&&v<=51&&globalPos(seat,v)===globalPos(game.turn,x.p+game.dice))))||opts.sort((a,b)=>b.p-a.p)[0];
   setGame(s=>move(s,pick.i));
  },game.dice===null?650:550);
  return ()=>clearTimeout(timer);
 },[game]);
 const restart=()=>setGame(initial());
 return <main className="page mini-game-page">
  <div className="bar"><button onClick={onExit}>← Menu</button><b>🎲 POLA TAU KAAT · Ludo</b><button onClick={restart}>Restart</button></div>
  <p className="muted">You vs 3 computer players · Roll a 6 to release a token · Reach home with an exact roll.</p>
  <div className="ludo-shell">
   <svg className="ludo-board" viewBox="0 0 500 500" role="img" aria-label="Ludo board">
    <rect x="5" y="5" width="490" height="490" rx="30" fill="#0b3925" stroke="#e3b341" strokeWidth="5"/>
    {HOME.map(([x,y],i)=><g key={i}><rect x={x-62} y={y-62} width="124" height="124" rx="20" fill={COLORS[i]} opacity=".2" stroke={COLORS[i]} strokeWidth="4"/>{[0,1,2,3].map(k=><circle key={k} cx={x+(k%2)*38-19} cy={y+Math.floor(k/2)*38-19} r="13" fill={COLORS[i]} stroke="#fff" strokeWidth="2" opacity=".9"/>)}</g>)}
    {TRACK.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="11" fill={SAFE.has(i)?'#f7df9a':'#e9e6d9'} stroke={SAFE.has(i)?'#b88a2e':'#53685a'} strokeWidth="2"/>)}
    <path d="M250 205 L295 250 L250 295 L205 250 Z" fill="#e3b341"/>
    {game.tokens.map((arr,seat)=>arr.map((progress,index)=>{
      const [x,y]=point(seat,progress,index);
      const clickable=seat===0&&game.dice!==null&&options.some(o=>o.i===index);
      return <g key={seat+'-'+index} onClick={()=>choose(index)} style={{cursor:clickable?'pointer':'default'}}>
       {clickable&&<circle cx={x} cy={y} r="18" fill="none" stroke="#fff" strokeWidth="3"/>}
       <circle cx={x} cy={y} r="12" fill={COLORS[seat]} stroke="#fff" strokeWidth="2"/>
       <text x={x} y={y+4} textAnchor="middle" fontSize="10" fontWeight="bold" fill="#101010">{index+1}</text>
      </g>;
    }))}
   </svg>
  </div>
  <div className="ludo-status">
   {NAMES.map((name,i)=><div key={name} className={game.turn===i?'ludo-player active':'ludo-player'}><span style={{background:COLORS[i]}}/>{name}<small>{game.tokens[i].filter(v=>v===57).length}/4 home</small></div>)}
  </div>
  <div className="ludo-controls"><div className="ludo-dice">{game.dice??'🎲'}</div><button className="gold big" onClick={rollDice} disabled={game.turn!==0||game.dice!==null||game.winner!==null}>Roll dice</button>
   {game.dice!==null&&game.turn===0&&<div className="row">{options.map(o=><button className="gold" key={o.i} onClick={()=>choose(o.i)}>Move token {o.i+1}</button>)}</div>}
  </div>
  <p className="ludo-log" aria-live="polite">{game.winner!==null?'🏆 '+NAMES[game.winner]+' is the winner!':game.log}</p>
  {game.winner!==null&&<button className="gold big" onClick={restart}>Play again</button>}
  <p className="muted">Local mode: 3 bots. Online multiplayer is not enabled in this first Ludo build.</p>
 </main>;
}
