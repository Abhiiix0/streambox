import Link from "next/link";
import { FiFilm, FiUpload } from "react-icons/fi";
import { buttonStyles } from "@/components/ui/button-styles";
import { EmptyState } from "@/components/ui/EmptyState";
import { ROUTES } from "@/lib/constants";
import type { Video } from "@/types/video";
import { VideoCard } from "./VideoCard";
import { videoGridClassName } from "./video-grid-styles";

export function VideoGrid({ videos }: { videos: Video[] }) {
  if (videos.length === 0) {
    return (
      <EmptyState
        icon={<FiFilm aria-hidden />}
        title="No videos yet"
        description="Videos you upload will show up here."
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
    <ul className={videoGridClassName}>
      {videos.map((video) => (
        <li key={video.id}>
          <VideoCard video={video} />
        </li>
      ))}
    </ul>
  );
}
