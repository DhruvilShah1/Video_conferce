import { io } from "socket.io-client";

const SERVER_URL = "https://video-conferce-5qek.vercel.app/";

export const socket = io(SERVER_URL, {
  autoConnect: false,
  transports: ["websocket"]
});