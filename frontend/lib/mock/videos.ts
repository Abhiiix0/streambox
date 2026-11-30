import type { Video } from "@/types/video";

// Temporary data for building the UI. Delete once the API is connected.
const samples = [
  ["1", "Getting started with StreamBox", 252, "2026-11-28"],
  ["2", "Mountain sunrise timelapse", 96, "2026-11-24"],
  ["3", "How HLS streaming works", 734, "2026-11-19"],
  ["4", "City lights at night", 183, "2026-11-12"],
  ["5", "Weekend cooking: fresh pasta", 1105, "2026-11-03"],
  ["6", "Ocean waves in slow motion", 3725, "2026-10-21"],
] as const;

export const mockVideos: Video[] = samples.map(
  ([id, title, durationSeconds, date]) => ({
    id,
    title,
    description:
      "This is a sample description. It will be replaced by the real video details from your backend.",
    thumbnailUrl: null,
    hlsUrl: null,
    durationSeconds,
    createdAt: `${date}T00:00:00.000Z`,
  }),
);
