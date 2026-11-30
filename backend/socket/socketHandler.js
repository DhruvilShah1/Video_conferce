
import {
 createRoom,
 getRoom,
 deleteRoom
} from "../rooms/roomManager.js";
import {
  createWebRtcTransport
} from "../mediasoup/mediasoupManager.js";

export const registerSocketHandlers = (io) => {
  io.on("connection", (socket) => {
    console.log("Connected:", socket.id);

    socket.on("joinRoom", async ({ roomId, userName }, callback) => {
      try {
        if (!roomId || !userName) {
          return callback({
            error: "Room ID and user name are required"
          });
        }

        const room = await createRoom(roomId);

        const existingPeers = Array.from(room.peers.values()).map((peer) => ({
          socketId: peer.socketId,
          userName: peer.userName
        }));
        const existingProducers = Array.from(room.peers.values()).flatMap(
          (peer) =>
            Array.from(peer.producers.values()).map((producer) => ({
              producerId: producer.id,
              socketId: peer.socketId,
              userName: peer.userName,
              kind: producer.kind
            }))
        );

        const peer = {
          socketId: socket.id,
          userName,
          transports: new Map(),
          producers: new Map(),
          consumers: new Map()
        };

        room.peers.set(socket.id, peer);

        socket.join(roomId);
        socket.data.roomId = roomId;
        socket.data.userName = userName;

        socket.to(roomId).emit("userJoined", {
          socketId: socket.id,
          userName
        });

        callback({
          success: true,
          roomId,
          peers: existingPeers,
          producers: existingProducers,
          routerRtpCapabilities: room.router.rtpCapabilities
        });

        console.log(`${userName} joined ${roomId}`);
      } catch (error) {
        console.error("joinRoom error:", error);

        callback({
          error: "Unable to join room"
        });
      }
    });

    socket.on("leaveRoom", (...args) => {
      handleLeave(io, socket);
      const callback = args.find((argument) => typeof argument === "function");
      if (typeof callback === "function") {
        callback({ success: true });
      }
    });


socket.on("createWebRtcTransport", async ({ roomId }, callback) => {
  try {
    const room = getRoom(roomId);
    const peer = room?.peers.get(socket.id);

    if (!room || !peer) {
      return callback({ error: "Room or peer not found" });
    }

    const transport = await createWebRtcTransport(room.router);

    peer.transports.set(transport.id, transport);

    transport.on("dtlsstatechange", (state) => {
      if (state === "closed") {
        transport.close();
      }
    });

    callback({
      id: transport.id,
      iceParameters: transport.iceParameters,
      iceCandidates: transport.iceCandidates,
      dtlsParameters: transport.dtlsParameters
    });
  } catch (error) {
    console.error("createWebRtcTransport error:", error);
    callback({ error: error.message });
  }
});

socket.on("connectTransport", async ({ roomId, transportId, dtlsParameters }, callback) => {
  try {
    const room = getRoom(roomId);
    const peer = room?.peers.get(socket.id);

    if (!peer) {
      return callback({ error: "Peer not found" });
    }

    const transport = peer.transports.get(transportId);

    if (!transport) {
      return callback({ error: "Transport not found" });
    }

    await transport.connect({ dtlsParameters });

    callback({ success: true });
  } catch (error) {
    console.error("connectTransport error:", error);
    callback({ error: error.message });
  }
});

socket.on("produce", async (
  { roomId, transportId, kind, rtpParameters, appData },
  callback
) => {
  try {
    const room = getRoom(roomId);
    const peer = room?.peers.get(socket.id);

    if (!room || !peer) {
      return callback({ error: "Room or peer not found" });
    }

    const transport = peer.transports.get(transportId);

    if (!transport) {
      return callback({ error: "Transport not found" });
    }

    const producer = await transport.produce({
      kind,
      rtpParameters,
      appData
    });

    peer.producers.set(producer.id, producer);

    producer.on("transportclose", () => {
      peer.producers.delete(producer.id);
    });

    socket.to(roomId).emit("newProducer", {
      producerId: producer.id,
      socketId: socket.id,
      userName: peer.userName,
      kind: producer.kind
    });

    callback({ producerId: producer.id });
  } catch (error) {
    console.error("produce error:", error);
    callback({ error: error.message });
  }
});

socket.on("consume", async (
  { roomId, transportId, producerId, rtpCapabilities },
  callback
) => {
  try {
    const room = getRoom(roomId);
    const peer = room?.peers.get(socket.id);
    const transport = peer?.transports.get(transportId);

    if (!room || !peer) {
      return callback({ error: "Room or peer not found" });
    }

    if (!transport) {
      return callback({ error: "Transport not found" });
    }

    if (!room.router.canConsume({ producerId, rtpCapabilities })) {
      return callback({ error: "Cannot consume this producer" });
    }

    const producerPeer = Array.from(room.peers.values()).find((candidate) =>
      candidate.producers.has(producerId)
    );

    if (!producerPeer) {
      return callback({ error: "Producer not found" });
    }

    const consumer = await transport.consume({
      producerId,
      rtpCapabilities,
      paused: true
    });

    peer.consumers.set(consumer.id, consumer);

    consumer.on("transportclose", () => {
      peer.consumers.delete(consumer.id);
    });

    consumer.on("producerclose", () => {
      peer.consumers.delete(consumer.id);
      socket.emit("consumerClosed", { consumerId: consumer.id });
    });

    callback({
      id: consumer.id,
      producerId,
      producerSocketId: producerPeer.socketId,
      producerUserName: producerPeer.userName,
      kind: consumer.kind,
      rtpParameters: consumer.rtpParameters,
      type: consumer.type,
      producerPaused: consumer.producerPaused
    });
  } catch (error) {
    console.error("consume error:", error);
    callback({ error: error.message });
  }
});

socket.on("resumeConsumer", async ({ roomId, consumerId }, callback) => {
  try {
    const room = getRoom(roomId);
    const peer = room?.peers.get(socket.id);
    const consumer = peer?.consumers.get(consumerId);

    if (!room || !peer) {
      return callback({ error: "Room or peer not found" });
    }

    if (!consumer) {
      return callback({ error: "Consumer not found" });
    }

    await consumer.resume();
    callback({ success: true });
  } catch (error) {
    console.error("resumeConsumer error:", error);
    callback({ error: error.message });
  }
});

socket.on("closeConsumer", ({ roomId, consumerId }, callback) => {
  const room = getRoom(roomId);
  const peer = room?.peers.get(socket.id);
  const consumer = peer?.consumers.get(consumerId);

  if (consumer) {
    peer.consumers.delete(consumerId);
    consumer.close();
  }

  if (typeof callback === "function") {
    callback({ success: true });
  }
});


    socket.on("disconnect", () => {
      handleLeave(io, socket);
      console.log("Disconnected:", socket.id);
    });
  });
};

const handleLeave = (io, socket) => {
  const roomId = socket.data.roomId;

  if (!roomId) return;

  const room = getRoom(roomId);

  if (!room) return;

  const peer = room.peers.get(socket.id);

  if (!peer) return;

  // Close the participant's media resources.
  for (const transport of peer.transports.values()) {
    transport.close();
  }

  room.peers.delete(socket.id);

  socket.to(roomId).emit("userLeft", {
    socketId: socket.id,
    userName: peer.userName
  });

  socket.leave(roomId);

  console.log(`${peer.userName} left ${roomId}`);

  if (room.peers.size === 0) {
    deleteRoom(roomId);
  }

  socket.data.roomId = null;
};
