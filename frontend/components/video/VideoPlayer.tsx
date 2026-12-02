"use client";

import Hls from "hls.js";
import { useEffect, useRef, useState } from "react";
import { FiAlertCircle, FiPlay } from "react-icons/fi";

interface VideoPlayerProps {
  /** URL of the HLS playlist (.m3u8). */
  src: string | null;
  poster?: string | null;
  title: string;
}

export function VideoPlayer({ src, poster, title }: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;

    // Safari and iOS play HLS natively
    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = src;
      return () => video.removeAttribute("src");
    }

    if (!Hls.isSupported()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHasError(true);
      return;
    }

    const hls = new Hls();
    hls.on(Hls.Events.ERROR, (_event, data) => {
      if (data.fatal) setHasError(true);
    });
    hls.loadSource(src);
    hls.attachMedia(video);

    return () => hls.destroy();
  }, [src]);

  return (
    <div className="relative aspect-video overflow-hidden rounded-xl bg-black">
      <video
        ref={videoRef}
        controls
        playsInline
        poster={poster ?? undefined}
        aria-label={title}
        className="h-full w-full"
      />
      {(!src || hasError) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-zinc-900 px-4 text-center text-zinc-400">
          {hasError ? (
            <FiAlertCircle aria-hidden className="text-4xl" />
          ) : (
            <FiPlay aria-hidden className="text-4xl" />
          )}
          <p className="text-sm">
            {hasError ? "This video could not be played" : "No video source yet"}
          </p>
        </div>
      )}
    </div>
  );
}
