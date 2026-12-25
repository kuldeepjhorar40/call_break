const KEY='polatau-kaat-bot-learning-v1';
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
function read(){
 try{return JSON.parse(localStorage.getItem(KEY)||'{}');}catch{return {};}
}
function write(data){try{localStorage.setItem(KEY,JSON.stringify(data));}catch{/* Private browsing may disable storage. */}}
export function getBidBias(seat){
 if(typeof localStorage==='undefined')return 0;
 return clamp(Number(read()[seat]?.bidBias)||0,-2,2);
}
export function recordRoundLearning(round){
 if(typeof localStorage==='undefined'||!round?.bids||!round?.tricksWon)return;
 const memory=read();
 for(let seat=1;seat<4;seat++){
  const bid=Number(round.bids[seat]),won=Number(round.tricksWon[seat]);
  if(!Number.isFinite(bid)||!Number.isFinite(won))continue;
  const old=memory[seat]||{bidBias:0,samples:0,success:0};
  // Repeatedly missing the contract teaches the bot to bid more cautiously.
  // Consistently taking extra tricks teaches it to bid a little more boldly.
  const outcome=won<bid?-0.35:won>bid+1?0.2:0.05;
  old.bidBias=clamp(old.bidBias+outcome,-2,2);
  old.samples+=1;
  if(won>=bid)old.success+=1;
  memory[seat]=old;
 }
 write(memory);
}
export function getLearningSummary(){
 if(typeof localStorage==='undefined')return [];
 const memory=read();
 return [1,2,3].map(seat=>({seat,samples:memory[seat]?.samples||0,bias:getBidBias(seat)}));
}
