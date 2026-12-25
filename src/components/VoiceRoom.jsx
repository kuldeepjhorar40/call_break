import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../services/supabase.js';

// STUN works on many networks. Configure VITE_TURN_URL / VITE_TURN_USERNAME /
// VITE_TURN_CREDENTIAL for networks that require a TURN relay.
const iceServers = [
  { urls: 'stun:stun.l.google.com:19302' },
  ...(import.meta.env.VITE_TURN_URL ? [{
    urls: import.meta.env.VITE_TURN_URL,
    username: import.meta.env.VITE_TURN_USERNAME,
    credential: import.meta.env.VITE_TURN_CREDENTIAL,
  }] : []),
];

export default function VoiceRoom({ matchId, userId }) {
  const [enabled, setEnabled] = useState(false);
  const [status, setStatus] = useState('Voice off');
  const [muted, setMuted] = useState(false);
  const [peerIds, setPeerIds] = useState([]);
  const [remoteStreams, setRemoteStreams] = useState({});
  const [speakerReady, setSpeakerReady] = useState(true);
  const peers = useRef(new Map());
  const pendingCandidates = useRef(new Map());
  const streamRef = useRef(null);
  const channelRef = useRef(null);
  const audioRefs = useRef(new Map());
  const aliveRef = useRef(false);

  const sendSignal = useCallback(async (payload) => {
    const channel = channelRef.current;
    if (!channel) throw new Error('Voice signalling is not connected');
    const result = await channel.send({
      type: 'broadcast',
      event: 'signal',
      payload: { ...payload, from: userId },
    });
    if (result !== 'ok') throw new Error('Voice signal could not be delivered');
  }, [userId]);

  useEffect(() => {
    if (!enabled) return undefined;
    if (!supabase || !matchId || !userId) {
      setStatus('Voice service is not configured');
      setEnabled(false);
      return undefined;
    }
    let channel;
    aliveRef.current = true;

    const makePeer = (peerId) => {
      let pc = peers.current.get(peerId);
      if (pc) return pc;
      pc = new RTCPeerConnection({ iceServers });
      streamRef.current?.getAudioTracks().forEach((track) => pc.addTrack(track, streamRef.current));
      pc.onicecandidate = ({ candidate }) => {
        if (candidate) sendSignal({ to: peerId, kind: 'candidate', candidate }).catch(() => setStatus('Voice signal interrupted'));
      };
      pc.ontrack = ({ streams }) => {
        const stream = streams[0];
        if (stream) setRemoteStreams((old) => ({ ...old, [peerId]: stream }));
      };
      pc.onconnectionstatechange = () => {
        if (!aliveRef.current) return;
        if (pc.connectionState === 'connected') setStatus('Voice connected');
        else if (pc.connectionState === 'failed') setStatus('Voice failed — check network / TURN');
        else if (pc.connectionState === 'disconnected') setStatus('Reconnecting voice…');
      };
      peers.current.set(peerId, pc);
      setPeerIds((old) => old.includes(peerId) ? old : [...old, peerId]);
      return pc;
    };

    const flushCandidates = async (peerId, pc) => {
      const queued = pendingCandidates.current.get(peerId) || [];
      pendingCandidates.current.delete(peerId);
      for (const candidate of queued) {
        try { await pc.addIceCandidate(candidate); } catch (error) { console.warn('ICE candidate skipped', error); }
      }
    };

    const connect = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microphone requires HTTPS and a supported browser');
        setStatus('Requesting microphone permission…');
        const localStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: false,
        });
        if (!aliveRef.current) {
          localStream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = localStream;

        channel = supabase.channel('voice-' + matchId, {
          config: { broadcast: { self: false, ack: true }, presence: { key: userId } },
        });
        channelRef.current = channel;

        channel.on('broadcast', { event: 'signal' }, async ({ payload }) => {
          if (!aliveRef.current || payload.to !== userId || payload.from === userId) return;
          const peerId = payload.from;
          try {
            const pc = makePeer(peerId);
            if (payload.kind === 'offer') {
              await pc.setRemoteDescription(payload.sdp);
              await flushCandidates(peerId, pc);
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              await sendSignal({ to: peerId, kind: 'answer', sdp: pc.localDescription });
              setStatus('Connecting voice…');
            } else if (payload.kind === 'answer' && pc.signalingState === 'have-local-offer') {
              await pc.setRemoteDescription(payload.sdp);
              await flushCandidates(peerId, pc);
            } else if (payload.kind === 'candidate' && payload.candidate) {
              if (pc.remoteDescription) await pc.addIceCandidate(payload.candidate);
              else pendingCandidates.current.set(peerId, [...(pendingCandidates.current.get(peerId) || []), payload.candidate]);
            }
          } catch (error) {
            console.error('Voice negotiation failed', error);
            setStatus('Voice setup failed — leave and rejoin');
          }
        });

        channel.on('presence', { event: 'sync' }, async () => {
          const ids = Object.keys(channel.presenceState()).filter((id) => id !== userId);
          if (!ids.length) setStatus('Mic on · waiting for another player');
          for (const peerId of ids) {
            // Deterministic offerer prevents both devices creating competing offers.
            if (userId.localeCompare(peerId) >= 0 || peers.current.has(peerId)) continue;
            try {
              const pc = makePeer(peerId);
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);
              await sendSignal({ to: peerId, kind: 'offer', sdp: pc.localDescription });
              setStatus('Calling ' + ids.length + ' player(s)…');
            } catch (error) {
              console.error('Voice offer failed', error);
              setStatus('Could not start voice call');
            }
          }
        });

        channel.subscribe(async (state) => {
          if (!aliveRef.current) return;
          if (state === 'SUBSCRIBED') {
            const presence = await channel.track({ user_id: userId, joined_at: new Date().toISOString() });
            if (presence !== 'ok') setStatus('Mic ready; presence could not sync');
            else setStatus('Mic on · waiting for players');
          } else if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT' || state === 'CLOSED') {
            setStatus('Voice signalling unavailable — check Supabase Realtime');
          }
        });
      } catch (error) {
        console.error('Voice start failed', error);
        setStatus(error.name === 'NotAllowedError' ? 'Microphone permission denied — allow mic in browser' :
          error.name === 'NotFoundError' ? 'No microphone found' : error.message || 'Could not start microphone');
        setEnabled(false);
      }
    };
    connect();

    return () => {
      aliveRef.current = false;
      if (channel) supabase.removeChannel(channel);
      channelRef.current = null;
      peers.current.forEach((pc) => pc.close());
      peers.current.clear();
      pendingCandidates.current.clear();
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setPeerIds([]);
      setRemoteStreams({});
    };
  }, [enabled, matchId, userId, sendSignal]);

  useEffect(() => {
    for (const [id, stream] of Object.entries(remoteStreams)) {
      const audio = audioRefs.current.get(id);
      if (audio && audio.srcObject !== stream) {
        audio.srcObject = stream;
        audio.play().then(() => setSpeakerReady(true)).catch(() => setSpeakerReady(false));
      }
    }
  }, [remoteStreams]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    streamRef.current?.getAudioTracks().forEach((track) => { track.enabled = !next; });
  };

  return (
    <section className="voice-room" aria-label="Voice calling">
      <div className="voice-room-info">
        <b>🎙️ Voice call</b>
        <small aria-live="polite">{status}</small>
      </div>
      <div className="row voice-room-actions">
        {!enabled ? <button className="gold" onClick={() => { setMuted(false); setEnabled(true); }}>Start voice call</button> : <>
          <button onClick={toggleMute}>{muted ? 'Unmute mic' : 'Mute mic'}</button>
          {!speakerReady && <button onClick={() => Promise.all([...audioRefs.current.values()].map((audio) => audio.play())).then(() => setSpeakerReady(true)).catch(() => {})}>Enable speaker</button>}
          <button onClick={() => setEnabled(false)}>End call</button>
        </>}
      </div>
      {peerIds.map((id) => <audio key={id} autoPlay playsInline ref={(node) => {
        if (node) { audioRefs.current.set(id, node); if (remoteStreams[id]) node.srcObject = remoteStreams[id]; }
        else audioRefs.current.delete(id);
      }} />)}
      <small className="muted">Allow microphone access. Some networks need TURN relay configuration for calls to connect.</small>
    </section>
  );
}
