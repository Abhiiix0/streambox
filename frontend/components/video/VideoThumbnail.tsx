import Image from "next/image";
import { FiFilm } from "react-icons/fi";
import { formatDuration } from "@/lib/utils/format";
import type { Video } from "@/types/video";

export function VideoThumbnail({ video }: { video: Video }) {
  return (
    <div className="relative aspect-video overflow-hidden rounded-xl bg-muted-surface">
      {video.thumbnailUrl ? (
        <Image
          src={video.thumbnailUrl}
          alt=""
          fill
          unoptimized
          className="object-cover transition-transform duration-300 group-hover:scale-105"
        />
      ) : (
        <div className="flex h-full items-center justify-center text-3xl text-muted">
          <FiFilm aria-hidden />
        </div>
      )}
      <span className="absolute right-2 bottom-2 rounded-md bg-black/75 px-1.5 py-0.5 text-xs font-medium text-white tabular-nums">
        {formatDuration(video.durationSeconds)}
      </span>
    </div>
  );
}
