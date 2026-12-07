export const APP_NAME = "StreamBox";

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080/api";

export const ROUTES = {
  home: "/",
  upload: "/upload",
  myVideos: "/my-videos",
  watch: (id: string) => `/watch/${encodeURIComponent(id)}`,
} as const;
