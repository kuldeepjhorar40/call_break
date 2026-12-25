import { useEffect, useMemo, useState } from 'react';
const SUITS=['S','H','C','D'], RANKS=['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
const SYMBOL={S:'♠',H:'♥',C:'♣',D:'♦'};
const value=c=>RANKS.indexOf(c.slice(0,-1));
const suit=c=>c.slice(-1);
const shuffle=a=>{const b=[...a];for(let i=b.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[b[i],b[j]]=[b[j],b[i]];}return b;};
function deal(){const deck=shuffle(SUITS.flatMap(s=>RANKS.map(r=>r+s)));return {hands:[0,1,2,3].map(i=>deck.slice(i*13,(i+1)*13)),turn:0,trick:[],leader:0,out:[],lastWinner:null,log:'You lead. Play any card.',done:false};}
function legal(g,seat){const hand=g.hands[seat];if(!g.trick.length)return hand;const lead=suit(g.trick[0].card);const follow=hand.filter(c=>suit(c)===lead);return follow.length?follow:hand;}
function winner(trick){const lead=suit(trick[0].card);return trick.filter(p=>suit(p.card)===lead).sort((a,b)=>value(b.card)-value(a.card))[0].seat;}
function play(g,seat,card){
 const next={...g,hands:g.hands.map(h=>[...h]),trick:[...g.trick,{seat,card}]};
 next.hands[seat]=next.hands[seat].filter(c=>c!==card);
 if(next.trick.length===4){
  const win=winner(next.trick);next.lastWinner=win;next.leader=win;next.trick=[];next.out=[...next.out,...next.hands.map((h,i)=>h.length===0?i:-1).filter(i=>i>=0&&!next.out.includes(i))];
  const remaining=[0,1,2,3].filter(i=>!next.out.includes(i));
  next.done=remaining.length===1;
  next.turn=win;
  while(next.out.includes(next.turn))next.turn=(next.turn+1)%4;
  next.leader=next.turn;
  next.log=next.done?(remaining[0]===0?'You are Bhabhi! Last player holding cards.':NAMES[remaining[0]]+' is Bhabhi!'):(NAMES[win]+' won the trick and leads.');
 } else {
  next.turn=(seat+1)%4;
  while(next.out.includes(next.turn))next.turn=(next.turn+1)%4;
  next.log=NAMES[seat]+' played '+card.slice(0,-1)+SYMBOL[suit(card)];
 }
 return next;
}
const NAMES=['You','Bot 1','Bot 2','Bot 3'];
function botCard(g,seat){const cards=legal(g,seat);if(!g.trick.length)return [...cards].sort((a,b)=>value(a)-value(b))[0];const lead=suit(g.trick[0].card);const same=cards.filter(c=>suit(c)===lead);if(!same.length)return [...cards].sort((a,b)=>value(a)-value(b))[0];return [...same].sort((a,b)=>value(a)-value(b))[0];}
export default function Bhabhi({onExit}){
 const [game,setGame]=useState(deal);
 const [showRules,setShowRules]=useState(false);
 const options=useMemo(()=>legal(game,0),[game]);
 useEffect(()=>{if(game.done||game.turn===0)return;const timer=setTimeout(()=>{const c=botCard(game,game.turn);setGame(g=>play(g,g.turn,c));},650);return()=>clearTimeout(timer);},[game]);
 const choose=c=>{if(game.turn!==0||!options.includes(c)||game.done)return;setGame(g=>play(g,0,c));};
 return <main className="page mini-game-page">
  <div className="bar"><button onClick={onExit}>← Menu</button><b>🂡 POLA TAU KAAT · Bhabhi</b><button onClick={()=>setShowRules(v=>!v)}>Rules</button></div>
  <p className="muted">4 players · Follow the lead suit when possible · Empty your hand to get out. Last player holding cards is Bhabhi.</p>
  <section className="bhabhi-table">
   <div className="bhabhi-opponents">{[1,2,3].map(i=><div className={game.turn===i?'bhabhi-seat active':'bhabhi-seat'} key={i}><b>{NAMES[i]}</b><span>{game.out.includes(i)?'OUT':game.hands[i].length+' cards'}</span></div>)}</div>
   <div className="bhabhi-trick">{game.trick.length?game.trick.map((p,i)=><div className="bhabhi-played" key={i}><b>{NAMES[p.seat]}</b><span className={suit(p.card)==='H'||suit(p.card)==='D'?'red-card':''}>{p.card.slice(0,-1)}{SYMBOL[suit(p.card)]}</span></div>):<p className="muted">Trick area · {NAMES[game.turn]}'s turn</p>}</div>
   <div className={game.turn===0?'bhabhi-seat active':'bhabhi-seat'}><b>You</b><span>{game.out.includes(0)?'OUT':game.hands[0].length+' cards'}</span></div>
  </section>
  <p className="ludo-log" aria-live="polite">{game.log}</p>
  <div className="bhabhi-hand">{game.hands[0].slice().sort((a,b)=>SUITS.indexOf(suit(a))-SUITS.indexOf(suit(b))||value(a)-value(b)).map(c=><button key={c} className={options.includes(c)&&game.turn===0?'bhabhi-card playable':'bhabhi-card'} disabled={game.turn!==0||!options.includes(c)||game.done} onClick={()=>choose(c)}><b className={suit(c)==='H'||suit(c)==='D'?'red-card':''}>{c.slice(0,-1)}</b><span className={suit(c)==='H'||suit(c)==='D'?'red-card':''}>{SYMBOL[suit(c)]}</span></button>)}</div>
  {showRules&&<div className="bhabhi-rules"><b>How to play</b><ol><li>First player leads any card.</li><li>Other players must follow the same suit if they have it.</li><li>If unable to follow, play any card.</li><li>Highest card of the led suit wins the trick and leads next.</li><li>Players with no cards are out. The last player holding cards is Bhabhi.</li></ol></div>}
  {game.done&&<div className="row"><button className="gold big" onClick={()=>setGame(deal())}>Play again</button><button onClick={onExit}>Menu</button></div>}
  <p className="muted">Local mode against 3 bots. Online Bhabhi rooms are not enabled yet.</p>
 </main>;
}
