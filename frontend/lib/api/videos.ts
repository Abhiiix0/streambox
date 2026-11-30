
import { mockVideos } from "@/lib/mock/videos";
import type { Video } from "@/types/video";

export async function getVideos(): Promise<Video[]> {
  return mockVideos;
}

export async function getVideoById(id: string): Promise<Video | null> {
  return mockVideos.find((video) => video.id === id) ?? null;
}
