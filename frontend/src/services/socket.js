import { io } from "socket.io-client";

const SERVER_URL =
  import.meta.env.VITE_SOCKET_URL ||
  (import.meta.env.DEV ? "http://localhost:5000" : window.location.origin);

export const socket = io(SERVER_URL, {
  autoConnect: false,
  transports: ["websocket"]
});