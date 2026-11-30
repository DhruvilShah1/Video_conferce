import { io } from "socket.io-client";

const configuredServerUrl = import.meta.env.VITE_SOCKET_URL?.trim();

const getSocketConfigurationError = () => {
  if (import.meta.env.DEV) return null;
  if (!configuredServerUrl) {
    return "VITE_SOCKET_URL is missing. Set it to your separately hosted backend URL in Vercel.";
  }

  try {
    if (
      new URL(configuredServerUrl, window.location.origin).origin ===
      window.location.origin
    ) {
      return "VITE_SOCKET_URL points to the frontend. Set it to your backend host instead.";
    }
  } catch {
    return "VITE_SOCKET_URL must be a valid backend URL.";
  }

  return null;
};

export const socketConfigurationError = getSocketConfigurationError();
const serverUrl = configuredServerUrl || "http://localhost:5000";

export const socket = io(serverUrl, {
  autoConnect: false,
  transports: ["websocket"]
});