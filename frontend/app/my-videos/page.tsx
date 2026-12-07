import type { Metadata } from "next";
import { Suspense } from "react";
import { MyVideoList } from "@/components/video/MyVideoList";
import { RefreshButton } from "@/components/video/RefreshButton";
import { VideoGridSkeleton } from "@/components/video/VideoGridSkeleton";
import { getMyVideos } from "@/lib/api/videos";

export const metadata: Metadata = { title: "My videos" };

export default function MyVideosPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-8 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">My videos</h1>
          <p className="mt-1 text-sm text-muted">
            Every upload and where it is in the process.
          </p>
        </div>
        <RefreshButton />
      </div>
      <Suspense fallback={<VideoGridSkeleton count={3} />}>
        <VideoList />
      </Suspense>
    </div>
  );
}

async function VideoList() {
  const videos = await getMyVideos();
  return <MyVideoList videos={videos} />;
}
