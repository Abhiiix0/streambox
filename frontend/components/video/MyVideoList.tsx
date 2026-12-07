import Link from "next/link";
import { FiFilm, FiUpload } from "react-icons/fi";
import { buttonStyles } from "@/components/ui/button-styles";
import { EmptyState } from "@/components/ui/EmptyState";
import { ROUTES } from "@/lib/constants";
import { formatDate, formatDuration } from "@/lib/utils/format";
import type { Video } from "@/types/video";
import { StatusBadge } from "./StatusBadge";
import { VideoThumbnail } from "./VideoThumbnail";

const statusHints: Partial<Record<Video["status"], string>> = {
  uploading: "The upload has not finished.",
  processing: "Converting for streaming. Refresh to check again.",
  failed: "Something went wrong. Upload this video again.",
};

function VideoRow({ video }: { video: Video }) {
  const isReady = video.status === "ready";
  const hint = statusHints[video.status];

  return (
    <li className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4 sm:flex-row">
      <div className="w-full shrink-0 sm:w-56">
        <VideoThumbnail video={video} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <h2 className="line-clamp-2 font-medium wrap-break-word">
            {video.title}
          </h2>
          <StatusBadge status={video.status} />
        </div>

        {video.description && (
          <p className="mt-1 line-clamp-2 text-sm text-muted wrap-break-word">
            {video.description}
          </p>
        )}

        <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted">
          <div className="flex gap-1.5">
            <dt>Uploaded</dt>
            <dd className="text-foreground">{formatDate(video.createdAt)}</dd>
          </div>
          {isReady && (
            <div className="flex gap-1.5">
              <dt>Length</dt>
              <dd className="text-foreground tabular-nums">
                {formatDuration(video.durationSeconds)}
              </dd>
            </div>
          )}
        </dl>

        {hint && <p className="mt-3 text-sm text-muted">{hint}</p>}

        {isReady && (
          <Link
            href={ROUTES.watch(video.id)}
            prefetch={false}
            className={`${buttonStyles("secondary")} mt-3`}
          >
            Watch
          </Link>
        )}
      </div>
    </li>
  );
}

export function MyVideoList({ videos }: { videos: Video[] }) {
  if (videos.length === 0) {
    return (
      <EmptyState
        icon={<FiFilm aria-hidden />}
        title="No videos yet"
        description="Videos you upload will show up here with their status."
        action={
          <Link href={ROUTES.upload} className={buttonStyles()}>
            <FiUpload aria-hidden />
            Upload a video
          </Link>
        }
      />
    );
  }

  return (
    <ul className="space-y-4">
      {videos.map((video) => (
        <VideoRow key={video.id} video={video} />
      ))}
    </ul>
  );
}
