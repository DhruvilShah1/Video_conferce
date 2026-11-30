
import mediasoup from "mediasoup";

let worker;

const getPortSetting = (name, defaultValue) => {
  const value = process.env[name];
  if (value === undefined || value === "") return defaultValue;

  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`${name} must be a valid TCP/UDP port`);
  }

  return port;
};

const mediaCodecs = [
  {
    kind: "audio",
    mimeType: "audio/opus",
    clockRate: 48000,
    channels: 2
  },
  {
    kind: "video",
    mimeType: "video/VP8",
    clockRate: 90000,
    parameters: {}
  }
];

export const initializeMediasoup = async () => {
  if (worker) return;

  const rtcMinPort = getPortSetting("MEDIASOUP_MIN_PORT", 10000);
  const rtcMaxPort = getPortSetting("MEDIASOUP_MAX_PORT", 59999);
  if (rtcMinPort >= rtcMaxPort) {
    throw new Error("MEDIASOUP_MIN_PORT must be lower than MEDIASOUP_MAX_PORT");
  }

  worker = await mediasoup.createWorker({
    rtcMinPort,
    rtcMaxPort
  });
  console.log("Mediasoup worker created:", worker.pid);
};

export const createRouter = async () => {
  if (!worker) {
    throw new Error("Mediasoup has not been initialized");
  }

  return worker.createRouter({ mediaCodecs });
};

export const createWebRtcTransport = async (router) => {
  const announcedAddress =
    process.env.MEDIASOUP_ANNOUNCED_ADDRESS || "127.0.0.1";
  const transport = await router.createWebRtcTransport({
    listenInfos: [
      {
        protocol: "udp",
        ip: "0.0.0.0",
        announcedAddress
      },
      {
        protocol: "tcp",
        ip: "0.0.0.0",
        announcedAddress
      }
    ],
    enableUdp: true,
    enableTcp: true,
    preferUdp: true
  });

  console.log("WebRTC transport created:", transport.id);

  return transport;
};
