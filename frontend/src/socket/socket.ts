import { io, Socket } from 'socket.io-client';

let socket: Socket | null = null;

export const getSocket = (): Socket => {
  if (!socket) {
    socket = io('http://localhost:3001', {
      auth: { token: localStorage.getItem('accessToken') },
      transports: ['websocket'],
      autoConnect: false,
      reconnectionAttempts: 3,
      reconnectionDelay: 3000,
      timeout: 5000,
    });

    socket.on('connect_error', (err) => {
      console.warn('[socket] not available:', err.message);
    });
  }
  return socket;
};

export const connectSocket = () => getSocket().connect();
export const disconnectSocket = () => socket?.disconnect();
