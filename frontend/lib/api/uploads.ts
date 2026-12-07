import { API_URL } from "@/lib/constants";

/** How many chunks are in flight at once. */
const PARALLEL_CHUNKS = 3;
/** How many times one chunk is tried before the whole upload fails. */
const MAX_ATTEMPTS = 3;

export class UploadCancelledError extends Error {
  constructor() {
    super("Upload cancelled");
    this.name = "UploadCancelledError";
  }
}

export interface UploadVideoOptions {
  file: File;
  title: string;
  description: string;
  /** Called with 0 to 100 as bytes reach storage. */
  onProgress?: (percent: number) => void;
  /** Called once the video record exists, so the caller can cancel it by id. */
  onInitiated?: (videoId: string) => void;
  signal?: AbortSignal;
}

interface InitiateResponse {
  id: string;
  chunkSize: number;
  totalParts: number;
}

async function postJson<T>(
  path: string,
  body: unknown,
  signal?: AbortSignal,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}/videos${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw new UploadCancelledError();
    throw error;
  }

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.message ?? `Request failed (${response.status})`);
  }
  return response.json();
}

/** Sends one chunk straight to storage with a presigned URL. */
function putChunk(
  url: string,
  chunk: Blob,
  onProgress: (loaded: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new UploadCancelledError());

    const xhr = new XMLHttpRequest();
    const onAbort = () => xhr.abort();
    signal?.addEventListener("abort", onAbort);
    const done = () => signal?.removeEventListener("abort", onAbort);

    xhr.open("PUT", url);
    xhr.upload.onprogress = (event) => onProgress(event.loaded);
    xhr.onload = () => {
      done();
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(`Chunk upload failed (${xhr.status})`));
    };
    xhr.onerror = () => {
      done();
      reject(new Error("Network error while uploading"));
    };
    xhr.onabort = () => {
      done();
      reject(new UploadCancelledError());
    };
    xhr.send(chunk);
  });
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Tells the server to throw away a half-finished upload. Never throws. */
export async function abortUpload(
  videoId: string,
  { keepalive = false } = {},
): Promise<void> {
  try {
    await fetch(`${API_URL}/videos/${encodeURIComponent(videoId)}/abort-upload`, {
      method: "POST",
      keepalive,
    });
  } catch {
    // best effort: the upload is already over for the user
  }
}

/**
 * Uploads a video in chunks straight to object storage:
 * initiate, then sign + PUT each chunk, then complete.
 * Resolves with the video id once the server has started processing it.
 */
export async function uploadVideo({
  file,
  title,
  description,
  onProgress,
  onInitiated,
  signal,
}: UploadVideoOptions): Promise<string> {
  const { id, chunkSize, totalParts } = await postJson<InitiateResponse>(
    "/initiate-upload",
    {
      title,
      description,
      fileName: file.name,
      contentType: file.type,
      size: file.size,
    },
    signal,
  );
  onInitiated?.(id);
  onProgress?.(0);

  // bytes of each chunk that have reached storage; a retry resets its own chunk to 0
  const loaded = new Array<number>(totalParts).fill(0);
  const reportProgress = () => {
    const sent = loaded.reduce((sum, bytes) => sum + bytes, 0);
    onProgress?.(Math.min(100, Math.floor((sent / file.size) * 100)));
  };

  // one controller so a failed chunk stops the others
  const controller = new AbortController();
  const stop = () => controller.abort();
  signal?.addEventListener("abort", stop);

  let nextPart = 1;
  async function worker() {
    while (nextPart <= totalParts && !controller.signal.aborted) {
      const partNumber = nextPart++;
      const index = partNumber - 1;
      const chunk = file.slice(index * chunkSize, (index + 1) * chunkSize);

      for (let attempt = 1; ; attempt++) {
        try {
          const { url } = await postJson<{ url: string }>(
            `/${encodeURIComponent(id)}/sign-part`,
            { partNumber },
            controller.signal,
          );
          await putChunk(
            url,
            chunk,
            (bytes) => {
              loaded[index] = bytes;
              reportProgress();
            },
            controller.signal,
          );
          loaded[index] = chunk.size;
          reportProgress();
          break;
        } catch (error) {
          loaded[index] = 0;
          reportProgress();
          if (
            error instanceof UploadCancelledError ||
            controller.signal.aborted ||
            attempt >= MAX_ATTEMPTS
          ) {
            throw error;
          }
          await wait(1000 * attempt);
        }
      }
    }
  }

  try {
    const results = await Promise.allSettled(
      Array.from({ length: Math.min(PARALLEL_CHUNKS, totalParts) }, async () => {
        try {
          await worker();
        } catch (error) {
          stop();
          throw error;
        }
      }),
    );

    if (signal?.aborted) throw new UploadCancelledError();
    // report the real failure, not the "cancelled" errors it caused in the other workers
    const failure = results.find(
      (result): result is PromiseRejectedResult =>
        result.status === "rejected" &&
        !(result.reason instanceof UploadCancelledError),
    );
    if (failure) throw failure.reason;

    await postJson(`/${encodeURIComponent(id)}/complete-upload`, { totalParts });
    onProgress?.(100);
    return id;
  } catch (error) {
    // don't leave half-sent chunks sitting in storage
    await abortUpload(id);
    throw error;
  } finally {
    signal?.removeEventListener("abort", stop);
  }
}
