
import express from "express";
import http from "http";
import cors from "cors";
import { Server } from "socket.io";

import { initializeMediasoup } from "./mediasoup/mediasoupManager.js";
import { registerSocketHandlers } from "./socket/socketHandler.js";

const app = express();
const allowedOrigins = (
  process.env.CORS_ORIGINS || "http://localhost:5173"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({ origin: allowedOrigins }));
app.use(express.json());

app.get("/", (req, res) => {
  res.send("Video Conference Server Running");
});

const httpServer = http.createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST"]
  }
});

const PORT = process.env.PORT ? Number(process.env.PORT) : 5000;
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error("PORT must be a valid TCP port");
}

const startServer = async () => {
  await initializeMediasoup();

  registerSocketHandlers(io);

  httpServer.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
};

startServer().catch((error) => {
  console.error("Server startup error:", error);
  process.exit(1);
});
