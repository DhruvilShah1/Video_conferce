import { useEffect, useRef } from "react";

function initialsFor(name = "") {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "?"
  );
}

function MicrophoneIcon({ muted = false, className = "" }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="9" y="3" width="6" height="12" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3m-4 0h8" />
      {muted && <path d="m4 4 16 16" />}
    </svg>
  );
}

function CameraIcon({ className = "" }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="6" width="13" height="12" rx="2" />
      <path d="m16 10 5-3v10l-5-3" />
    </svg>
  );
}

export default function VideoCard({
  participant,
  stream,
  isLocal = false,
  cameraEnabled = true,
  microphoneEnabled = true
}) {
  const videoRef = useRef(null);
  const hasVideo = Boolean(
    stream?.getVideoTracks().length && (!isLocal || cameraEnabled)
  );
  const name = participant?.userName || "Guest";

  useEffect(() => {
    const videoElement = videoRef.current;
    if (videoElement) {
      videoElement.srcObject = stream || null;
    }

    return () => {
      if (videoElement) videoElement.srcObject = null;
    };
  }, [stream]);

  return (
    <article className="group relative isolate aspect-video min-h-[220px] overflow-hidden rounded-[1.4rem] border border-white/[0.09] bg-[#111722] shadow-[0_24px_70px_-32px_rgba(0,0,0,0.9)] transition duration-300 hover:-translate-y-0.5 hover:border-white/[0.18]">
      {stream && (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={isLocal}
          className={`absolute object-cover transition duration-500 ${
            hasVideo
              ? "inset-0 h-full w-full opacity-100"
              : "pointer-events-none left-0 top-0 h-px w-px opacity-0"
          }`}
        />
      )}

      {!hasVideo && (
        <div className="absolute inset-0 flex items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_50%_35%,rgba(83,69,137,0.38),transparent_58%),linear-gradient(145deg,#17202d,#0c111a)]">
          <div className="absolute h-44 w-44 rounded-full border border-white/[0.06]" />
          <div className="absolute h-32 w-32 rounded-full border border-white/[0.08]" />
          <div className="relative flex h-24 w-24 items-center justify-center rounded-full border border-white/15 bg-white/[0.08] text-3xl font-semibold tracking-wide text-white shadow-2xl backdrop-blur">
            {initialsFor(name)}
          </div>
          <span className="absolute bottom-16 text-xs font-medium tracking-wide text-slate-400">
            {isLocal && !cameraEnabled ? "Camera is off" : "Camera unavailable"}
          </span>
        </div>
      )}

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/75" />

      <div className="absolute left-4 top-4 flex items-center gap-2">
        {isLocal && (
          <span className="rounded-full border border-white/10 bg-black/35 px-3 py-1 text-[11px] font-semibold tracking-wide text-white/90 backdrop-blur-md">
            YOU
          </span>
        )}
        {hasVideo && (
          <span className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/35 px-2.5 py-1 text-[11px] font-medium text-white/90 backdrop-blur-md">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.8)]" />
            Live
          </span>
        )}
      </div>

      <div className="absolute bottom-0 left-0 right-0 flex items-end justify-between gap-3 p-4 sm:p-5">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-white sm:text-base">
            {name}
            {isLocal ? " (You)" : ""}
          </p>
          <p className="mt-0.5 text-xs text-white/60">
            {isLocal ? "Your camera and microphone" : "Meeting participant"}
          </p>
        </div>
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border backdrop-blur-md ${
            isLocal && !microphoneEnabled
              ? "border-red-300/20 bg-red-500/20 text-red-200"
              : "border-white/10 bg-black/35 text-white/80"
          }`}
          title={
            isLocal && !microphoneEnabled
              ? "Microphone muted"
              : "Microphone on"
          }
        >
          <MicrophoneIcon
            muted={isLocal && !microphoneEnabled}
            className="h-4 w-4"
          />
        </span>
      </div>

      {!hasVideo && (
        <CameraIcon className="absolute right-4 top-4 h-4 w-4 text-white/60" />
      )}
    </article>
  );
}