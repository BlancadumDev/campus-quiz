import { io } from 'socket.io-client';

let socketInstance = null;

export function getSocket() {
  if (!socketInstance) {
    socketInstance = io({
      transports: ['websocket', 'polling'],
      withCredentials: true,
      autoConnect: true,
      reconnectionDelay: 500,
      reconnectionDelayMax: 2000,
    });

    // Al volver a la app o recuperar la red, reconectar sin esperar al siguiente reintento
    const wakeUp = () => {
      if (document.visibilityState === 'visible' && !socketInstance.connected) {
        socketInstance.connect();
      }
    };
    document.addEventListener('visibilitychange', wakeUp);
    window.addEventListener('online', wakeUp);
  }
  return socketInstance;
}

/**
 * Convierte la hora límite del servidor a la del reloj de este dispositivo,
 * para que todos vean los mismos segundos aunque su reloj esté desajustado.
 */
export function withLocalDeadline(payload) {
  if (!payload?.endsAt || !payload.serverNow) return payload;
  return { ...payload, endsAt: Date.now() + (payload.endsAt - payload.serverNow) };
}
