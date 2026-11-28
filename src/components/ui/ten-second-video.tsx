"use client";

import { useRef, useState } from "react";

interface TenSecondVideoProps {
  src: string;
  className?: string;
  maxSeconds?: number;
}

export function TenSecondVideo({ src, className, maxSeconds = 10 }: TenSecondVideoProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const startPlayback = async () => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = 0;
    await video.play();
    setIsPlaying(true);
  };

  return (
    <div className="relative">
      <video
        ref={videoRef}
        src={src}
        className={className}
        muted
        playsInline
        preload="metadata"
        onTimeUpdate={() => {
          const video = videoRef.current;
          if (!video) return;
          if (video.currentTime >= maxSeconds) {
            video.pause();
            video.currentTime = 0;
            setIsPlaying(false);
          }
        }}
      />

      {!isPlaying && (
        <button
          type="button"
          onClick={() => void startPlayback()}
          aria-label="Reproduzir video"
          className="absolute left-1/2 top-1/2 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/70 bg-black/45 text-white shadow-[0_10px_24px_rgba(0,0,0,.35)] transition hover:bg-black/60"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-7 w-7 fill-current">
            <path d="M8 5.5v13l10-6.5-10-6.5z" />
          </svg>
        </button>
      )}
    </div>
  );
}
