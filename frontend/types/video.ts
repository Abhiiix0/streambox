export type VideoStatus = "uploading" | "processing" | "ready" | "failed";

export interface Video {
  id: string;
  title: string;
  description: string;
  status: VideoStatus;
  thumbnailUrl: string | null;
  hlsUrl: string | null;
  durationSeconds: number;
  createdAt: string;
}
