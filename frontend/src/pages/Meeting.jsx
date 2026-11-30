import { useEffect, useRef, useState } from "react";
import VideoGrid from "../components/VideoGrid";
import { socket, socketConfigurationError } from "../services/socket";

const emitWithAck = (event, payload) =>
  new Promise((resolve, reject) => {
    socket.emit(event, payload, (response) => {
      if (!response) {
        reject(new Error(`${event} did not return a response`));
      } else if (response.error) {
        reject(new Error(response.error));
      } else {
        resolve(response);
      }
    });
  });

function BrandMark() {
  return (
    <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-500 text-white shadow-lg shadow-violet-950/40">
      <svg
        aria-hidden="true"
        className="h-5 w-5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="3" y="6" width="13" height="12" rx="3" />
        <path d="m16 10 5-3v10l-5-3" />
      </svg>
    </span>
  );
}

function ControlIcon({ type, active = true }) {
  if (type === "microphone") {
    return (
      <svg
        aria-hidden="true"
        className="h-5 w-5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="9" y="3" width="6" height="12" rx="3" />
        <path d="M5 11a7 7 0 0 0 14 0M12 18v3m-4 0h8" />
        {!active && <path d="m4 4 16 16" />}
      </svg>
    );
  }

  if (type === "camera") {
    return (
      <svg
        aria-hidden="true"
        className="h-5 w-5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="3" y="6" width="13" height="12" rx="2" />
        <path d="m16 10 5-3v10l-5-3" />
        {!active && <path d="m4 4 16 16" />}
      </svg>
    );
  }

  return (
    <svg
      aria-hidden="true"
      className="h-5 w-5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M10 17l5-5-5-5M15 12H3" />
      <path d="M12 3h6a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3h-6" />
    </svg>
  );
}

export default function Meeting() {
  const [userName, setUserName] = useState("");
  const [roomId, setRoomId] = useState("");
  const [joined, setJoined] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [status, setStatus] = useState("Not connected");
  const [participants, setParticipants] = useState([]);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStreams, setRemoteStreams] = useState([]);
  const [microphoneEnabled, setMicrophoneEnabled] = useState(true);
  const [cameraEnabled, setCameraEnabled] = useState(true);

  const localStreamRef = useRef(null);
  const sendTransportRef = useRef(null);
  const recvTransportRef = useRef(null);
  const deviceRef = useRef(null);
  const roomIdRef = useRef(null);
  const remoteStreamsRef = useRef(new Map());
  const remoteConsumersRef = useRef(new Map());
  const consumingProducerIdsRef = useRef(new Set());
  const pendingProducersRef = useRef(new Map());
  const consumeProducerRef = useRef(null);

  const updateRemoteStreams = () => {
    setRemoteStreams(Array.from(remoteStreamsRef.current.values()));
  };

  const removeRemoteConsumer = (consumerId) => {
    const entry = remoteConsumersRef.current.get(consumerId);
    if (!entry) return;

    remoteConsumersRef.current.delete(consumerId);
    entry.consumer.close();
    if (roomIdRef.current) {
      socket.emit("closeConsumer", {
        roomId: roomIdRef.current,
        consumerId
      });
    }

    const remote = remoteStreamsRef.current.get(entry.socketId);
    if (remote) {
      remote.stream.removeTrack(entry.consumer.track);
      if (remote.stream.getTracks().length === 0) {
        remoteStreamsRef.current.delete(entry.socketId);
      }
      updateRemoteStreams();
    }
  };

  const consumeRemoteProducer = async (producer) => {
    const recvTransport = recvTransportRef.current;
    const device = deviceRef.current;
    const currentRoomId = roomIdRef.current;

    if (!recvTransport || !device || !currentRoomId) {
      pendingProducersRef.current.set(producer.producerId, producer);
      return;
    }

    if (
      consumingProducerIdsRef.current.has(producer.producerId) ||
      Array.from(remoteConsumersRef.current.values()).some(
        (entry) => entry.producerId === producer.producerId
      )
    ) {
      return;
    }

    consumingProducerIdsRef.current.add(producer.producerId);

    let parameters;
    let consumer;
    try {
      parameters = await emitWithAck("consume", {
        roomId: currentRoomId,
        transportId: recvTransport.id,
        producerId: producer.producerId,
        rtpCapabilities: device.rtpCapabilities
      });

      consumer = await recvTransport.consume(parameters);
      remoteConsumersRef.current.set(consumer.id, {
        consumer,
        producerId: producer.producerId,
        socketId: parameters.producerSocketId
      });

      let remote = remoteStreamsRef.current.get(parameters.producerSocketId);
      if (!remote) {
        remote = {
          socketId: parameters.producerSocketId,
          userName: parameters.producerUserName,
          stream: new MediaStream()
        };
        remoteStreamsRef.current.set(parameters.producerSocketId, remote);
      }
      remote.stream.addTrack(consumer.track);
      updateRemoteStreams();

      consumer.on("trackended", () => removeRemoteConsumer(consumer.id));
      consumer.on("transportclose", () => removeRemoteConsumer(consumer.id));

      await emitWithAck("resumeConsumer", {
        roomId: currentRoomId,
        consumerId: consumer.id
      });
    } catch (error) {
      if (consumer) {
        removeRemoteConsumer(consumer.id);
      } else if (parameters?.id) {
        socket.emit("closeConsumer", {
          roomId: currentRoomId,
          consumerId: parameters.id
        });
      }
      console.error("Unable to consume remote producer:", error);
    } finally {
      consumingProducerIdsRef.current.delete(producer.producerId);
    }
  };

  useEffect(() => {
    consumeProducerRef.current = consumeRemoteProducer;

    const onNewProducer = (producer) => {
      if (consumeProducerRef.current) {
        consumeProducerRef.current(producer);
      } else {
        pendingProducersRef.current.set(producer.producerId, producer);
      }
    };

    const onConsumerClosed = ({ consumerId }) => {
      removeRemoteConsumer(consumerId);
    };

    const onUserJoined = (participant) => {
      setParticipants((current) =>
        current.some((peer) => peer.socketId === participant.socketId)
          ? current
          : [...current, participant]
      );
    };

    const onUserLeft = ({ socketId }) => {
      setParticipants((current) =>
        current.filter((peer) => peer.socketId !== socketId)
      );
      for (const [consumerId, entry] of remoteConsumersRef.current) {
        if (entry.socketId === socketId) {
          removeRemoteConsumer(consumerId);
        }
      }
    };

    socket.on("newProducer", onNewProducer);
    socket.on("consumerClosed", onConsumerClosed);
    socket.on("userJoined", onUserJoined);
    socket.on("userLeft", onUserLeft);

    return () => {
      socket.off("newProducer", onNewProducer);
      socket.off("consumerClosed", onConsumerClosed);
      socket.off("userJoined", onUserJoined);
      socket.off("userLeft", onUserLeft);
      localStreamRef.current?.getTracks().forEach((track) => track.stop());
      sendTransportRef.current?.close();
      recvTransportRef.current?.close();
      socket.emit("leaveRoom");
      socket.disconnect();
    };
  }, []);

  const createTransport = async (device, direction, currentRoomId) => {
    const transportParams = await emitWithAck("createWebRtcTransport", {
      roomId: currentRoomId
    });

    const transport =
      direction === "send"
        ? device.createSendTransport(transportParams)
        : device.createRecvTransport(transportParams);

    transport.on("connect", ({ dtlsParameters }, callback, errback) => {
      emitWithAck("connectTransport", {
        roomId: currentRoomId,
        transportId: transport.id,
        dtlsParameters
      })
        .then(callback)
        .catch(errback);
    });

    if (direction === "send") {
      transport.on(
        "produce",
        ({ kind, rtpParameters, appData }, callback, errback) => {
          emitWithAck("produce", {
            roomId: currentRoomId,
            transportId: transport.id,
            kind,
            rtpParameters,
            appData
          })
            .then(({ producerId }) => callback({ id: producerId }))
            .catch(errback);
        }
      );
    }

    return transport;
  };

  const joinMeeting = async () => {
    const currentRoomId = roomId.trim();
    const currentUserName = userName.trim();

    if (socketConfigurationError) {
      setStatus(socketConfigurationError);
      return;
    }

    if (!currentUserName || !currentRoomId) {
      setStatus("Enter your name and room ID");
      return;
    }

    setIsJoining(true);
    let capturedStream;
    let joinedRoom = false;

    try {
      setStatus("Requesting microphone and camera...");
      capturedStream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: true
      });
      localStreamRef.current = capturedStream;

      setStatus("Connecting to server...");
      if (!socket.connected) {
        socket.connect();
        await new Promise((resolve, reject) => {
          socket.once("connect", resolve);
          socket.once("connect_error", reject);
        });
      }

      setStatus("Joining room...");
      const joinResponse = await emitWithAck("joinRoom", {
        roomId: currentRoomId,
        userName: currentUserName
      });
      joinedRoom = true;
      roomIdRef.current = currentRoomId;
      setParticipants([
        { socketId: socket.id, userName: currentUserName },
        ...joinResponse.peers
      ]);

      const { Device } = await import("mediasoup-client");
      const device = new Device();
      await device.load({
        routerRtpCapabilities: joinResponse.routerRtpCapabilities
      });
      deviceRef.current = device;

      const sendTransport = await createTransport(
        device,
        "send",
        currentRoomId
      );
      sendTransportRef.current = sendTransport;

      const recvTransport = await createTransport(
        device,
        "recv",
        currentRoomId
      );
      recvTransportRef.current = recvTransport;

      const producers = new Map(
        joinResponse.producers.map((producer) => [
          producer.producerId,
          producer
        ])
      );
      for (const [producerId, producer] of pendingProducersRef.current) {
        producers.set(producerId, producer);
      }
      pendingProducersRef.current.clear();

      const consuming = Array.from(producers.values()).map(
        consumeRemoteProducer
      );

      setStatus("Starting microphone and camera...");
      await Promise.all([
        ...consuming,
        ...capturedStream
          .getTracks()
          .map((track) => sendTransport.produce({ track }))
      ]);

      setLocalStream(capturedStream);
      setJoined(true);
      setStatus("Connected to room");
    } catch (error) {
      capturedStream?.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
      sendTransportRef.current?.close();
      recvTransportRef.current?.close();
      sendTransportRef.current = null;
      recvTransportRef.current = null;
      deviceRef.current = null;
      roomIdRef.current = null;
      remoteConsumersRef.current.clear();
      remoteStreamsRef.current.clear();
      pendingProducersRef.current.clear();
      consumingProducerIdsRef.current.clear();
      setRemoteStreams([]);
      setParticipants([]);

      if (joinedRoom) {
        socket.emit("leaveRoom");
      }

      console.error("Meeting connection error:", error);
      setStatus(error.message || "Connection failed");
    } finally {
      setIsJoining(false);
    }
  };

  const toggleMicrophone = () => {
    const tracks = localStreamRef.current?.getAudioTracks() || [];
    const enabled = tracks.some((track) => track.enabled);
    tracks.forEach((track) => {
      track.enabled = !enabled;
    });
    setMicrophoneEnabled(!enabled);
  };

  const toggleCamera = () => {
    const tracks = localStreamRef.current?.getVideoTracks() || [];
    const enabled = tracks.some((track) => track.enabled);
    tracks.forEach((track) => {
      track.enabled = !enabled;
    });
    setCameraEnabled(!enabled);
  };

  const leaveMeeting = async () => {
    sendTransportRef.current?.close();
    recvTransportRef.current?.close();
    localStreamRef.current?.getTracks().forEach((track) => track.stop());

    try {
      await emitWithAck("leaveRoom", {});
    } catch (error) {
      console.error("Unable to leave room cleanly:", error);
    }

    localStreamRef.current = null;
    sendTransportRef.current = null;
    recvTransportRef.current = null;
    deviceRef.current = null;
    roomIdRef.current = null;
    remoteConsumersRef.current.clear();
    remoteStreamsRef.current.clear();
    pendingProducersRef.current.clear();
    consumingProducerIdsRef.current.clear();
    setLocalStream(null);
    setRemoteStreams([]);
    setParticipants([]);
    setMicrophoneEnabled(true);
    setCameraEnabled(true);
    setJoined(false);
    setStatus("You left the meeting");
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#080b12] text-slate-100">
      <div className="pointer-events-none absolute -left-40 -top-40 h-[32rem] w-[32rem] rounded-full bg-violet-600/[0.12] blur-[120px]" />
      <div className="pointer-events-none absolute -right-40 top-1/3 h-[28rem] w-[28rem] rounded-full bg-cyan-500/[0.08] blur-[120px]" />

      <div className="relative mx-auto flex min-h-screen w-full max-w-[1500px] flex-col px-5 sm:px-8 lg:px-12">
        <header className="flex h-[84px] shrink-0 items-center justify-between border-b border-white/[0.07]">
          <a href="/" className="flex items-center gap-3" aria-label="Meetly home">
            <BrandMark />
            <span className="text-lg font-semibold tracking-tight text-white">
              meetly<span className="text-violet-300">.</span>
            </span>
          </a>
          {joined ? (
            <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-slate-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Room <span className="font-semibold text-white">{roomId}</span>
            </div>
          ) : (
            <span className="hidden text-sm text-slate-500 sm:block">
              HD video · Private rooms · No downloads
            </span>
          )}
        </header>

        {!joined ? (
          <main className="grid flex-1 items-center gap-12 py-12 lg:grid-cols-[1.1fr_0.9fr] lg:gap-20 lg:py-16">
            <section className="mx-auto max-w-2xl lg:mx-0">
              <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-violet-300/15 bg-violet-300/[0.07] px-3 py-1.5 text-xs font-medium text-violet-200">
                <span className="h-1.5 w-1.5 rounded-full bg-violet-300" />
                A calmer space to connect
              </div>
              <h1 className="max-w-xl text-5xl font-semibold leading-[1.06] tracking-[-0.055em] text-white sm:text-6xl lg:text-7xl">
                Good meetings
                <br />
                <span className="bg-gradient-to-r from-violet-300 via-fuchsia-200 to-cyan-200 bg-clip-text text-transparent">
                  feel effortless.
                </span>
              </h1>
              <p className="mt-6 max-w-lg text-base leading-7 text-slate-400 sm:text-lg">
                Join your people face to face. Create a room, share the room ID,
                and let the conversation flow.
              </p>

              <div className="mt-10 flex flex-wrap gap-3 text-sm text-slate-300">
                <span className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3">
                  <span className="text-emerald-300">●</span> Clear audio
                </span>
                <span className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3">
                  <span className="text-cyan-300">●</span> Live video
                </span>
                <span className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3">
                  <span className="text-violet-300">●</span> One-click join
                </span>
              </div>
            </section>

            <section className="mx-auto w-full max-w-md">
              <div className="rounded-[1.75rem] border border-white/[0.09] bg-[#111620]/90 p-6 shadow-[0_30px_100px_-40px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:p-8">
                <div className="mb-7">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-300">
                    Get started
                  </p>
                  <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">
                    Join a meeting
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-slate-400">
                    Add your name and the room ID you were given.
                  </p>
                </div>

                <form
                  className="space-y-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    joinMeeting();
                  }}
                >
                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-slate-300">
                      Your name
                    </span>
                    <input
                      className="w-full rounded-xl border border-white/10 bg-[#0b0f17] px-4 py-3.5 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-violet-400/60 focus:ring-4 focus:ring-violet-400/10"
                      placeholder="e.g. Alex Morgan"
                      autoComplete="name"
                      value={userName}
                      onChange={(event) => setUserName(event.target.value)}
                    />
                  </label>

                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-slate-300">
                      Room ID
                    </span>
                    <input
                      className="w-full rounded-xl border border-white/10 bg-[#0b0f17] px-4 py-3.5 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-violet-400/60 focus:ring-4 focus:ring-violet-400/10"
                      placeholder="Enter your meeting room"
                      autoComplete="off"
                      value={roomId}
                      onChange={(event) => setRoomId(event.target.value)}
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={isJoining}
                    className="group mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-violet-950/30 transition hover:brightness-110 disabled:cursor-wait disabled:opacity-60"
                  >
                    {isJoining ? "Connecting..." : "Join meeting"}
                    {!isJoining && (
                      <span className="transition group-hover:translate-x-1">
                        →
                      </span>
                    )}
                  </button>
                </form>

                <div className="mt-5 min-h-5 text-center text-xs text-slate-400">
                  {status !== "Not connected" && status}
                </div>
                <div className="mt-5 flex items-center justify-center gap-2 border-t border-white/[0.07] pt-5 text-xs text-slate-500">
                  <svg
                    aria-hidden="true"
                    className="h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                  >
                    <rect x="5" y="10" width="14" height="11" rx="2" />
                    <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                  </svg>
                  Your browser will ask before using your camera or mic.
                </div>
              </div>
            </section>
          </main>
        ) : (
          <main className="flex flex-1 flex-col py-7 sm:py-9">
            <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-300">
                  Live room
                </p>
                <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                  {roomId}
                </h1>
                <p className="mt-1 text-sm text-slate-400">{status}</p>
              </div>
              <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-slate-400">
                {participants.length}{" "}
                {participants.length === 1 ? "person" : "people"} in the room
              </span>
            </div>

            <VideoGrid
              participants={participants}
              localStream={localStream}
              remoteStreams={remoteStreams}
              currentSocketId={socket.id}
              cameraEnabled={cameraEnabled}
              microphoneEnabled={microphoneEnabled}
            />

            <div className="mt-auto flex justify-center pb-5 pt-10">
              <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-white/10 bg-[#131923]/95 p-2 shadow-[0_18px_60px_-24px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:gap-3 sm:px-4">
                <button
                  type="button"
                  onClick={toggleMicrophone}
                  aria-label={
                    microphoneEnabled ? "Mute microphone" : "Unmute microphone"
                  }
                  title={
                    microphoneEnabled ? "Mute microphone" : "Unmute microphone"
                  }
                  className={`flex h-12 items-center gap-2 rounded-xl px-4 text-sm font-medium transition ${
                    microphoneEnabled
                      ? "bg-white/[0.07] text-white hover:bg-white/[0.12]"
                      : "bg-red-500/15 text-red-200 ring-1 ring-red-400/20 hover:bg-red-500/25"
                  }`}
                >
                  <ControlIcon type="microphone" active={microphoneEnabled} />
                  <span className="hidden sm:inline">
                    {microphoneEnabled ? "Mic on" : "Mic off"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={toggleCamera}
                  aria-label={
                    cameraEnabled ? "Turn camera off" : "Turn camera on"
                  }
                  title={cameraEnabled ? "Turn camera off" : "Turn camera on"}
                  className={`flex h-12 items-center gap-2 rounded-xl px-4 text-sm font-medium transition ${
                    cameraEnabled
                      ? "bg-white/[0.07] text-white hover:bg-white/[0.12]"
                      : "bg-red-500/15 text-red-200 ring-1 ring-red-400/20 hover:bg-red-500/25"
                  }`}
                >
                  <ControlIcon type="camera" active={cameraEnabled} />
                  <span className="hidden sm:inline">
                    {cameraEnabled ? "Camera on" : "Camera off"}
                  </span>
                </button>
                <span className="mx-1 hidden h-7 w-px bg-white/10 sm:block" />
                <button
                  type="button"
                  onClick={leaveMeeting}
                  className="flex h-12 items-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white transition hover:bg-rose-500"
                >
                  <ControlIcon type="leave" />
                  <span>Leave</span>
                </button>
              </div>
            </div>
          </main>
        )}

        <footer className="flex min-h-14 items-center justify-between border-t border-white/[0.06] text-xs text-slate-600">
          <span>Meetly video rooms</span>
          <span>Secure connection · Built for real conversations</span>
        </footer>
      </div>
    </div>
  );
}
