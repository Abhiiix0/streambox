export const APP_NAME = "StreamBox";

export const ROUTES = {
  home: "/",
  upload: "/upload",
  watch: (id: string) => `/watch/${encodeURIComponent(id)}`,
} as const;
