import VideoCard from "./VideoCard";

export default function VideoGrid({
  participants = [],
  localStream,
  remoteStreams = [],
  currentSocketId,
  cameraEnabled,
  microphoneEnabled
}) {
  const streamsBySocketId = new Map(
    remoteStreams.map((remote) => [remote.socketId, remote.stream])
  );

  return (
    <section aria-label="Meeting participants">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-wide text-white">
          In this meeting
        </h2>
        <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-slate-400">
          {participants.length}{" "}
          {participants.length === 1 ? "participant" : "participants"}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {participants.map((participant) => {
          const isLocal = participant.socketId === currentSocketId;

          return (
            <VideoCard
              key={participant.socketId}
              participant={participant}
              stream={
                isLocal
                  ? localStream
                  : streamsBySocketId.get(participant.socketId)
              }
              isLocal={isLocal}
              cameraEnabled={cameraEnabled}
              microphoneEnabled={microphoneEnabled}
            />
          );
        })}
      </div>
    </section>
  );
}