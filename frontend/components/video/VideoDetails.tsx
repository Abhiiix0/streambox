import { formatDate } from "@/lib/utils/format";
import type { Video } from "@/types/video";

export function VideoDetails({ video }: { video: Video }) {
  return (
    <div className="mt-5">
      <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
        {video.title}
      </h1>
      <p className="mt-1 text-sm text-muted">
        Uploaded on {formatDate(video.createdAt)}
      </p>
      {video.description && (
        <p className="mt-4 rounded-xl border border-border bg-surface p-4 text-sm leading-6 whitespace-pre-line">
          {video.description}
        </p>
      )}
    </div>
  );
}
