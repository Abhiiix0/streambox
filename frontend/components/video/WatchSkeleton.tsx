export function WatchSkeleton() {
  return (
    <div role="status" aria-label="Loading video" className="animate-pulse">
      <div className="aspect-video rounded-xl bg-muted-surface" />
      <div className="mt-5 h-6 w-2/3 rounded bg-muted-surface" />
      <div className="mt-3 h-4 w-1/4 rounded bg-muted-surface" />
    </div>
  );
}
