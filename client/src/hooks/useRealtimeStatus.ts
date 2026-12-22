import { useEffect, useState, useSyncExternalStore } from 'react';
import { connectSocket } from '@/services/socket';
import {
  getRealtimeSnapshot,
  subscribeRealtime,
  type RealtimeState,
  type ServerInfoEvent,
} from '@/services/realtimeStatus';

export type { RealtimeState };

interface PongEvent {
  sentAt: number;
  serverAt: number;
}

const PING_INTERVAL_MS = 3000;

/**
 * Tracks the real Socket.IO connection state and round-trip latency.
 * The state comes from the shared realtime store, so it stays correct when
 * the hook mounts after the socket already connected.
 */
export function useRealtimeStatus() {
  const snapshot = useSyncExternalStore(
    subscribeRealtime,
    getRealtimeSnapshot,
    getRealtimeSnapshot,
  );
  const [latencyMs, setLatencyMs] = useState<number | null>(null);

  useEffect(() => {
    if (snapshot.state !== 'connected') {
      setLatencyMs(null);
      return;
    }
    const socket = connectSocket();

    const onPong = (payload: PongEvent) => {
      const roundTrip = Date.now() - payload.sentAt;
      setLatencyMs(Math.max(0, Math.round(roundTrip / 2)));
    };
    const measure = () => {
      if (socket.connected) {
        socket.emit('ping', Date.now());
      }
    };

    socket.on('pong', onPong);
    measure();
    const timer = window.setInterval(measure, PING_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
      socket.off('pong', onPong);
    };
  }, [snapshot.state]);

  return {
    state: snapshot.state,
    latencyMs,
    serverInfo: snapshot.serverInfo as ServerInfoEvent | null,
  };
}
