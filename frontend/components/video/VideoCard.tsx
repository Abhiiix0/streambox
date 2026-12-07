import Link from "next/link";
import { ROUTES } from "@/lib/constants";
import { formatDate } from "@/lib/utils/format";
import type { Video } from "@/types/video";
import { VideoThumbnail } from "./VideoThumbnail";

export function VideoCard({ video }: { video: Video }) {
  return (
    <Link
      href={ROUTES.watch(video.id)}
      prefetch={false}
      className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
    >
      <VideoThumbnail video={video} />
      <h2 className="mt-3 line-clamp-2 text-sm font-medium group-hover:text-accent">
        {video.title}
      </h2>
      <p className="mt-1 text-xs text-muted">{formatDate(video.createdAt)}</p>
    </Link>
  );
}
