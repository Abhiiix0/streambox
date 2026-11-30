export function UploadProgress({ percent }: { percent: number }) {
  return (
    <div>
      <div className="mb-2 flex justify-between text-xs text-muted">
        <span>Uploading…</span>
        <span className="tabular-nums">{percent}%</span>
      </div>
      <progress
        value={percent}
        max={100}
        aria-label="Upload progress"
        className="block h-2 w-full overflow-hidden rounded-full [&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:bg-muted-surface [&::-webkit-progress-value]:bg-accent"
      />
    </div>
  );
}
