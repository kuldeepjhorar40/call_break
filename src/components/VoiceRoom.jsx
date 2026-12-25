import { useEffect, useRef, useState } from 'react';
import { supabase } from '../services/supabase.js';

const ICE = [{ urls: 'stun:stun.l.google.com:19302' }];
export default function VoiceRoom({ matchId, userId }) {
  const [enabled,setEnabled]=useState(false);
  const [status,setStatus]=useState('Voice off');
  const [muted,setMuted]=useState(false);
  const [peerIds,setPeerIds]=useState([]);
  const [remoteStreams,setRemoteStreams]=useState({});
  const peers=useRef(new Map());
  const streamRef=useRef(null);
  const channelRef=useRef(null);
  const audioRef=useRef(new Map());

  useEffect(()=>{
    if(!enabled||!supabase||!matchId||!userId)return undefined;
    let alive=true;
    let channel;
    const send=(event,payload)=>channel?.send({type:'broadcast',event,payload:{...payload,from:userId}});
    const makePeer=(peerId)=>{
      if(peers.current.has(peerId))return peers.current.get(peerId);
      const pc=new RTCPeerConnection({iceServers:ICE});
      streamRef.current?.getTracks().forEach(track=>pc.addTrack(track,streamRef.current));
      pc.onicecandidate=e=>{if(e.candidate)send('signal',{to:peerId,kind:'candidate',candidate:e.candidate});};
      pc.ontrack=e=>setRemoteStreams(old=>({...old,[peerId]:e.streams[0]}));
      pc.onconnectionstatechange=()=>{
        if(pc.connectionState==='connected')setStatus('Voice connected');
        if(['failed','disconnected','closed'].includes(pc.connectionState))setStatus('Reconnecting voice…');
      };
      peers.current.set(peerId,pc);
      setPeerIds(ids=>ids.includes(peerId)?ids:[...ids,peerId]);
      return pc;
    };
    const connect=async()=>{
      try{
        streamRef.current=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
        if(!alive)return;
        channel=supabase.channel('voice-'+matchId,{config:{broadcast:{self:false},presence:{key:userId}}});
        channelRef.current=channel;
        channel.on('broadcast',{event:'signal'},async({payload})=>{
          if(!alive||payload.to!==userId||payload.from===userId)return;
          const pc=makePeer(payload.from);
          try{
            if(payload.kind==='offer'){
              await pc.setRemoteDescription(payload.sdp);
              const answer=await pc.createAnswer();await pc.setLocalDescription(answer);
              await send('signal',{to:payload.from,kind:'answer',sdp:pc.localDescription});
            }else if(payload.kind==='answer'&&pc.signalingState==='have-local-offer'){
              await pc.setRemoteDescription(payload.sdp);
            }else if(payload.kind==='candidate'&&payload.candidate){
              await pc.addIceCandidate(payload.candidate);
            }
          }catch(err){console.warn('Voice negotiation failed',err);setStatus('Voice connection failed');}
        });
        channel.on('presence',{event:'sync'},async()=>{
          const ids=Object.keys(channel.presenceState()).filter(id=>id!==userId);
          for(const id of ids){
            if(userId.localeCompare(id)>=0||peers.current.has(id))continue;
            try{
              const pc=makePeer(id);const offer=await pc.createOffer();await pc.setLocalDescription(offer);
              await send('signal',{to:id,kind:'offer',sdp:pc.localDescription});
            }catch(err){console.warn('Voice offer failed',err);}
          }
          setStatus(ids.length?'Connecting to '+ids.length+' player(s)…':'Waiting for other players…');
        });
        const result=await channel.subscribe(async state=>{
          if(state==='SUBSCRIBED'){await channel.track({username:'player',voice:true});setStatus('Voice room ready');}
          else if(state==='CHANNEL_ERROR'||state==='TIMED_OUT')setStatus('Voice signalling unavailable');
        });
      }catch(err){
        setStatus(err.name==='NotAllowedError'?'Microphone permission denied':err.name==='NotFoundError'?'No microphone found':'Could not start microphone');
        setEnabled(false);
      }
    };
    connect();
    return ()=>{
      alive=false;
      if(channel) supabase.removeChannel(channel);
      channelRef.current=null;
      peers.current.forEach(pc=>pc.close());peers.current.clear();setPeerIds([]);setRemoteStreams({});
      streamRef.current?.getTracks().forEach(t=>t.stop());streamRef.current=null;
    };
  },[enabled,matchId,userId]);

  useEffect(()=>{Object.entries(remoteStreams).forEach(([id,stream])=>{const audio=audioRef.current.get(id);if(audio&&audio.srcObject!==stream)audio.srcObject=stream;});},[remoteStreams,peerIds]);

  const toggleMute=()=>{const next=!muted;setMuted(next);streamRef.current?.getAudioTracks().forEach(t=>t.enabled=!next);};
  return <section className="voice-room">
    <div><b>🎙️ Table voice</b><small>{status}</small></div>
    <div className="row">
      {!enabled?<button className="gold" onClick={()=>{if(!navigator.mediaDevices?.getUserMedia){setStatus('Microphone is not supported in this browser');return;}setEnabled(true);}}>Join voice</button>:<>
        <button onClick={toggleMute}>{muted?'Unmute mic':'Mute mic'}</button>
        <button onClick={()=>setEnabled(false)}>Leave voice</button>
      </>}
    </div>
    {peerIds.map(id=><audio key={id} autoPlay playsInline ref={node=>{if(node){audioRef.current.set(id,node);if(remoteStreams[id])node.srcObject=remoteStreams[id];}else audioRef.current.delete(id);}} />)}
    <small className="muted">Beta · Uses peer-to-peer WebRTC and browser microphone permission. Network restrictions may prevent some connections.</small>
  </section>;
}
