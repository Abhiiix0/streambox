import { videoGridClassName } from "./video-grid-styles";

export function VideoGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div role="status" aria-label="Loading videos" className={videoGridClassName}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="animate-pulse">
          <div className="aspect-video rounded-xl bg-muted-surface" />
          <div className="mt-3 h-4 w-3/4 rounded bg-muted-surface" />
          <div className="mt-2 h-3 w-1/3 rounded bg-muted-surface" />
        </div>
      ))}
    </div>
  );
}
