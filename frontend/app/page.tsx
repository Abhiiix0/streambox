import { Suspense } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { VideoGrid } from "@/components/video/VideoGrid";
import { VideoGridSkeleton } from "@/components/video/VideoGridSkeleton";
import { getVideos } from "@/lib/api/videos";

export default function HomePage() {
  return (
    <>
      <PageHeader title="Videos" description="All uploaded videos." />
      <Suspense fallback={<VideoGridSkeleton />}>
        <VideoList />
      </Suspense>
    </>
  );
}

async function VideoList() {
  const videos = await getVideos();
  return <VideoGrid videos={videos} />;
}
