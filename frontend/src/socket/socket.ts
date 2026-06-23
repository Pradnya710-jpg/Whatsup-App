import { io, Socket } from 'socket.io-client';

let socket: Socket | null = null;

export const getSocket = (): Socket => {
  if (!socket) throw new Error('Socket not initialised — call connectSocket first');
  return socket;
};

/**
 * Always creates a fresh socket with the current token.
 * Cleans up any previous instance so stale tokens never persist.
 */
export const connectSocket = (): Socket => {
  // Tear down any existing socket before creating a new one
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }

  const token = localStorage.getItem('accessToken') ?? '';

  socket = io('http://localhost:3001', {
    auth: { token },
    transports: ['websocket'],
    autoConnect: true,
    reconnectionAttempts: Infinity,  // keep retrying — don't give up after 3
    reconnectionDelay: 2000,
    reconnectionDelayMax: 10000,
    timeout: 8000,
  });

  socket.on('connect_error', (err) => {
    console.warn('[socket] connection error:', err.message);
  });

  return socket;
};

export const disconnectSocket = (): void => {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
};
