# StreamBox

A proof of concept for a video streaming app: upload a video, process it for streaming and watch it in the browser.

> **Status: working proof of concept.** You can upload a video, it is converted to HLS in the background, and it plays in the browser. Each video is converted to several qualities and the player switches between them automatically.

## Current Status

| Area | Status | Notes |
|---|---|---|
| Home, upload and watch pages | ✅ Done | Load real data from the API |
| Express API, CORS, error handling | ✅ Done | |
| Health check and startup database check | ✅ Done | |
| Database and `Video` model | ✅ Done | |
| Chunked upload to object storage | ✅ Done | The browser sends 10 MiB chunks straight to Neon Object Storage with a progress bar, and can cancel |
| Video APIs (list and single) | ✅ Done | The list returns only `ready` videos, newest first |
| FFmpeg processing to HLS | ✅ Done | Runs in the background, one video at a time. Downloads the original from the bucket and deletes it when finished |
| Serving processed files | ✅ Done | Served from the public bucket. Videos made before object storage are still served from `/processed` |
| Adaptive streaming | ✅ Done | Up to 1080p, 720p, 480p and 360p, never larger than the original |
| HLS playback | ✅ Done | `hls.js` with a quality menu (Auto, 1080p, ...). Browsers without Media Source support use their own HLS player |

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, React Hook Form |
| Backend | Node.js, Express 5, JavaScript (ES modules) |
| Storage | Neon Object Storage (S3-compatible), AWS SDK v3 |
| Queue | BullMQ on Redis |
| Database | PostgreSQL on Neon |
| ORM | Prisma 8 (release candidate) |
| Video processing | FFmpeg and `ffprobe`, called from Node with `child_process` |
| Streaming | HLS, played with `hls.js` |

## Architecture

The project has two separate apps: a Next.js frontend and an Express backend.

```mermaid
flowchart LR
    User([Browser]) --> FE["Next.js frontend<br/>:3002"]
    FE -- "initiate, sign, complete" --> API["Express API<br/>:8080"]
    API <--> DB[("Neon Postgres")]
    User -- "10 MiB chunks (presigned URLs)" --> BKT[("Neon Object Storage<br/>public bucket")]
    API -- "job" --> RQ[("Redis<br/>BullMQ queue")]
    RQ -- "worker" --> FF["FFmpeg<br/>(temp folder)"]
    BKT -- "original" --> FF
    FF -- "HLS and thumbnail" --> BKT
    User -- "stream with hls.js" --> BKT
```

Page data goes from the Next.js server to the API (`/api/...`). The video bytes never pass through the API: the browser uploads chunks straight to the bucket and later streams the video and thumbnail from it. `CLIENT_URL` must match the frontend origin for the API's CORS.

### Backend request flow

```
server.js → routes → controller → database
```

Errors passed on by routes and middleware are returned as JSON by a shared error handler.

### Video flow

1. The user picks a video and fills in a title and description. The browser calls `initiate-upload`. The backend creates a `Video` record (status `uploading`), starts a multipart upload in the bucket and returns the chunk size (10 MiB) and the number of chunks.
2. For each chunk the browser asks `sign-part` for a presigned URL and `PUT`s the chunk straight to the bucket. Three chunks upload at a time, each is retried up to three times, and a progress bar follows the bytes sent. Cancelling (or leaving the page) calls `abort-upload`, which discards the chunks and marks the video `failed`.
3. When every chunk is in, the browser calls `complete-upload`. The backend checks that no chunk is missing, joins them into `originals/<id>`, sets the status to `processing` and responds right away.
4. In the background, the backend downloads the original to a temporary folder. `ffprobe` reads the duration and height, and FFmpeg converts it to HLS in every quality up to the original height (1080p, 720p, 480p, 360p) and writes a `master.m3u8` playlist plus a thumbnail. The results are uploaded to `videos/<id>/` in the bucket. Videos are processed one at a time by a BullMQ worker. `complete-upload` only adds a job to the queue in Redis, and the job waits there if the server restarts.
5. The backend saves the bucket keys and duration, sets the status to `ready` and deletes the original, even if processing failed (the bucket is public). If processing fails, the status is `failed`. Meanwhile the upload page checks the video every 3 seconds and shows a link when it is ready.
6. The home page lists `ready` videos. The watch page loads one video and plays its `hlsUrl` with `hls.js`, which picks a quality from the viewer's connection and switches as it changes. The viewer can also choose a quality from the menu on the player, or go back to Auto. A video that is `processing` or `failed` shows a message instead of the player.

## Project Structure

```
streambox/
├── frontend/
│   ├── app/              # Pages: home, upload, watch/[id]
│   ├── components/       # Layout, UI, upload and video components
│   ├── lib/              # API functions (including the chunked uploader), constants, helpers
│   └── types/            # Shared TypeScript types
└── backend/
    ├── src/
    │   ├── server.js     # App entry point
    │   ├── routes/       # API routes
    │   ├── controllers/  # Request handlers
    │   ├── services/     # Object storage and background video processing (FFmpeg)
    │   └── middleware/   # Error handling
    ├── prisma/           # Data model and database client
    ├── migrations/       # Prisma schema history
    └── processed/        # Output of videos made before object storage (git-ignored)
```

## API

Base URL: `http://localhost:8080/api`

| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | Server health check |
| POST | `/videos/initiate-upload` | Start an upload. Body `{ title, description, fileName, contentType, size }`. Returns `201` with `{ id, chunkSize, totalParts }` |
| POST | `/videos/:id/sign-part` | Body `{ partNumber }` (starting at 1). Returns `{ url }`, a presigned URL to `PUT` that chunk to |
| POST | `/videos/:id/complete-upload` | Body `{ totalParts }`. Returns `400` with `missing` if a chunk was not received. Otherwise joins the chunks and starts processing |
| POST | `/videos/:id/abort-upload` | Cancels an upload in progress and discards its chunks. Safe to call twice |
| GET | `/videos` | List videos that are `ready`, newest first |
| GET | `/videos/:id` | Get one video in any status. Returns `404` if it does not exist |

Processed files are public in the bucket, at `<AWS_ENDPOINT_URL_S3>/<STORAGE_BUCKET>/videos/<id>/...`. Videos made before object storage are served by the backend at `/processed/<id>/...`.

Example response from `GET /videos`:

```json
[
  {
    "id": "f1966899-3d9a-4428-bc13-1c1ad82878b2",
    "title": "My video",
    "description": "",
    "status": "ready",
    "thumbnailUrl": "<bucket url>/videos/<id>/thumbnail.jpg",
    "hlsUrl": "<bucket url>/videos/<id>/master.m3u8",
    "durationSeconds": 132,
    "createdAt": "2026-12-02T06:44:56.648Z"
  }
]
```

The database stores `thumbnailUrl` and `hlsUrl` as bucket keys. The API turns them into full URLs when it returns them.

## Data Model

Defined in [`backend/prisma/contract.prisma`](backend/prisma/contract.prisma).

| Field | Type | Notes |
|---|---|---|
| `id` | String | UUID, primary key |
| `title` | String | |
| `description` | String | Defaults to empty |
| `sourceKey` | String? | Bucket key of the original while it exists |
| `uploadId` | String? | The open multipart upload while chunks are being sent |
| `status` | `uploading`, `processing`, `ready` or `failed` | Starts as `uploading` |
| `thumbnailUrl` | String? | Optional |
| `hlsUrl` | String? | Set when processing finishes. Stored as a bucket key, such as `videos/<id>/master.m3u8` |
| `durationSeconds` | Int | Defaults to 0 |
| `createdAt` | DateTime | Set on creation |
| `updatedAt` | DateTime | Managed by Prisma |

## Getting Started

### Prerequisites

- Node.js 22.18 or later in the 22.x line, 24.11 or later in the 24.x line, or 26 and above
- A PostgreSQL 15+ database, such as [Neon](https://neon.tech)
- Redis (on a Mac: `brew install redis && brew services start redis`)
- FFmpeg, including `ffprobe` (on a Mac: `brew install ffmpeg`)
- A Neon Object Storage bucket that allows public reads

### Backend

```bash
cd backend
npm install
cp .env.example .env    # then add your database URL and storage keys
npx prisma db init      # creates the tables in a new database
npm run dev
```

| Variable | Description | Default |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string. For Neon, use `sslmode=verify-full` | Required |
| `PORT` | API port | `8080` |
| `CLIENT_URL` | Frontend origin allowed by CORS. Must match the frontend URL exactly | `http://localhost:3002` |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION` | Neon Object Storage credentials (from `neon env pull`) | Required |
| `REDIS_URL` | Redis connection string for the processing queue. Use `rediss://` for a hosted Redis with TLS | `redis://localhost:6379` |
| `STORAGE_BUCKET` | Name of the public bucket for originals and processed files | Required |

To check that it works, open `http://localhost:8080/api/health`. If you change `PORT`, use that port instead.

### Frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3002`. The dev server always uses this port, so it matches the backend's CORS setting. If the port is busy, it fails instead of switching.

The backend must be running. The home and watch pages load their data from it, and show an error if it is down.

The API URL defaults to `http://localhost:8080/api`. To change it, copy `.env.example` to `.env.local`, set `NEXT_PUBLIC_API_URL` and restart the dev server.

### Changing the data model

After editing `contract.prisma`, run these from `backend/`:

```bash
npm run contract:emit          # regenerate the Prisma files
npx prisma db update --dry-run # preview the database changes
npx prisma db update           # apply them (development databases only)
```

## Known Limitations

- The quality menu needs `hls.js`. A browser without Media Source support falls back to its own HLS player, which picks the quality itself and has no menu
- Processing a video takes longer because each quality is encoded
- An upload that is abandoned without cancelling (browser crash, lost network) stays `uploading` and keeps its chunks in the bucket
- Failed videos cannot be retried. Upload them again
- The bucket is public and has no CDN. Playback speed depends on the distance to the bucket's region
- Uploads are limited to 10 GB
- No authentication, so don't expose the API publicly
- The queue worker runs inside the API process. A video being processed when the server stops is picked up again after the restart (BullMQ re-queues it, and videos still marked `processing` are queued at startup). Use a Redis with `maxmemory-policy noeviction`, or queued jobs can be lost
- The video pages only fetch when they are opened or refreshed (the Refresh button on My videos), so the status is not live
- The home page shows an error screen when the backend is down
- Prisma 8 is a release candidate, so its behaviour may change

## Roadmap

- [x] Save uploads and process them in the background
- [x] List and single video APIs
- [x] Load the home and watch pages from the API
- [x] Serve processed files and play them with `hls.js`
- [x] Adaptive streaming with several resolutions
- [x] Delete the original upload after processing
- [x] Chunked uploads to object storage with progress and cancel
- [x] Add a manual quality menu to the player
- [ ] Show processing progress and a friendlier error when the backend is down
