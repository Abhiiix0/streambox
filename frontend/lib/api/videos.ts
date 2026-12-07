import { API_URL } from "@/lib/constants";
import type { Video } from "@/types/video";

export async function getVideos(): Promise<Video[]> {
  const response = await fetch(`${API_URL}/videos`, { cache: "no-store" });
  if (!response.ok) throw new Error(`Could not load videos (${response.status})`);
  return response.json();
}

export async function getVideoById(id: string): Promise<Video | null> {
  const response = await fetch(`${API_URL}/videos/${encodeURIComponent(id)}`, {
    cache: "no-store",
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Could not load video (${response.status})`);
  return response.json();
}

/** Every video in any status (uploading, processing, ready, failed), newest first. */
export async function getMyVideos(): Promise<Video[]> {
  const response = await fetch(`${API_URL}/videos?status=all`, {
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Could not load videos (${response.status})`);
  return response.json();
}
