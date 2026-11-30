"use client";

import { FiPlay } from "react-icons/fi";

interface VideoPlayerProps {
  /** URL of the HLS playlist (.m3u8). */
  src: string | null;
  poster?: string | null;
  title: string;
}

export function VideoPlayer({ src, poster, title }: VideoPlayerProps) {
  return (
    <div className="relative aspect-video overflow-hidden rounded-xl bg-black">
      <video
        controls
        playsInline
        poster={poster ?? undefined}
        aria-label={title}
        className="h-full w-full"
      />
      {!src && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-zinc-900 text-zinc-400">
          <FiPlay aria-hidden className="text-4xl" />
          <p className="text-sm">No video source yet</p>
        </div>
      )}
    </div>
  );
}
