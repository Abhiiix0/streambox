import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FiArrowLeft } from "react-icons/fi";
import { VideoDetails } from "@/components/video/VideoDetails";
import { VideoPlayer } from "@/components/video/VideoPlayer";
import { WatchSkeleton } from "@/components/video/WatchSkeleton";
import { getVideoById } from "@/lib/api/videos";
import { ROUTES } from "@/lib/constants";

export const metadata: Metadata = { title: "Watch" };

export default function WatchPage({ params }: PageProps<"/watch/[id]">) {
  return (
    <div className="mx-auto max-w-4xl">
      <Link
        href={ROUTES.home}
        className="mb-4 inline-flex items-center gap-2 text-sm text-muted hover:text-foreground"
      >
        <FiArrowLeft aria-hidden />
        All videos
      </Link>
      <Suspense fallback={<WatchSkeleton />}>
        {params.then(({ id }) => (
          <WatchContent id={id} />
        ))}
      </Suspense>
    </div>
  );
}

async function WatchContent({ id }: { id: string }) {
  const video = await getVideoById(id);
  if (!video) notFound();

  return (
    <>
      <VideoPlayer
        key={video.id}
        src={video.hlsUrl}
        poster={video.thumbnailUrl}
        title={video.title}
      />
      <VideoDetails video={video} />
    </>
  );
}
