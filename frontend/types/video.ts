export interface Video {
  id: string;
  title: string;
  description: string;
  thumbnailUrl: string | null;
  hlsUrl: string | null;
  durationSeconds: number;
  createdAt: string;
}

export interface UploadVideoInput {
  file: File;
  title: string;
  description: string;
}
