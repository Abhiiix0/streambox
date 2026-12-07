import type { VideoStatus } from "@/types/video";

const statuses: Record<VideoStatus, { label: string; className: string }> = {
  uploading: {
    label: "Uploading",
    className: "bg-muted-surface text-muted",
  },
  processing: {
    label: "Processing",
    className: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  },
  ready: {
    label: "Ready",
    className: "bg-green-500/15 text-green-600 dark:text-green-400",
  },
  failed: {
    label: "Failed",
    className: "bg-red-500/15 text-red-600 dark:text-red-400",
  },
};

export function StatusBadge({ status }: { status: VideoStatus }) {
  const { label, className } = statuses[status];

  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${className}`}
    >
      {label}
    </span>
  );
}
