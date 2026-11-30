import { createRouter } from "../mediasoup/mediasoupManager.js";

const rooms = new Map();
const pendingRooms = new Map();

export const createRoom = async (roomId) => {
  const existingRoom = rooms.get(roomId);
  if (existingRoom) return existingRoom;

  const pendingRoom = pendingRooms.get(roomId);
  if (pendingRoom) return pendingRoom;

  const roomPromise = createRouter()
    .then((router) => {
      const room = {
        id: roomId,
        router,
        peers: new Map()
      };
      rooms.set(roomId, room);
      return room;
    })
    .finally(() => {
      pendingRooms.delete(roomId);
    });

  pendingRooms.set(roomId, roomPromise);
  return roomPromise;
};

export const getRoom = (roomId) => rooms.get(roomId);

export const deleteRoom = (roomId) => {
  const room = rooms.get(roomId);
  if (!room) return;

  rooms.delete(roomId);
  room.router.close();
};