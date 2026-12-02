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
| Upload and save | ✅ Done | Saves the file, creates a `Video` record and returns `201` |
| Video APIs (list and single) | ✅ Done | The list returns only `ready` videos, newest first |
| FFmpeg processing to HLS | ✅ Done | Runs in the background, one video at a time. Deletes the original upload when finished |
| Serving processed files | ✅ Done | Served from `/processed` |
| Adaptive streaming | ✅ Done | Up to 1080p, 720p, 480p and 360p, never larger than the original |
| HLS playback | ✅ Done | `hls.js` with a quality menu (Auto, 1080p, ...). Browsers without Media Source support use their own HLS player |

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, React Hook Form |
| Backend | Node.js, Express 5, JavaScript (ES modules) |
| Uploads | Multer |
| Database | PostgreSQL on Neon |
| ORM | Prisma 8 (release candidate) |
| Video processing | FFmpeg and `ffprobe`, called from Node with `child_process` |
| Streaming | HLS, played with `hls.js` |

## Architecture

The project has two separate apps: a Next.js frontend and an Express backend.

```mermaid
flowchart LR
    User([Browser]) --> FE["Next.js frontend<br/>:3002"]
    FE -- "upload, list videos" --> API["Express API<br/>:8080"]
    API <--> DB[("Neon Postgres")]
    API -- saves uploads --> UP[/"uploads/"/]
    UP -- input --> FF["FFmpeg"]
    FF -- "HLS and thumbnail" --> OUT[/"processed/"/]
    OUT -- "/processed files" --> API
    User -- "stream with hls.js" --> API
```

Page data goes from the Next.js server to the API (`/api/...`). The video and thumbnail files are loaded by the browser directly from the backend (`/processed/...`), so `CLIENT_URL` must match the frontend origin for CORS.

### Backend request flow

```
server.js → routes → middleware (uploads only) → controller → database
```

Errors passed on by routes and middleware are returned as JSON by a shared error handler.

### Video flow

1. The user uploads a video with a title and description.
2. The backend saves the file to `uploads/`, creates a `Video` record with the status `processing` and responds right away.
3. In the background, `ffprobe` reads the duration and height, and FFmpeg converts the file to HLS in every quality up to the original height (1080p, 720p, 480p, 360p). It writes a `master.m3u8` playlist that lists them, plus a thumbnail. The output goes to `processed/<id>/`. Videos are processed one at a time.
4. The backend saves the `master.m3u8` path, thumbnail path and duration, sets the status to `ready` and deletes the original upload. If processing fails, the status is set to `failed` and the original is kept.
5. The home page lists `ready` videos. The watch page loads one video and plays its `hlsUrl` with `hls.js`, which picks a quality from the viewer's connection and switches as it changes. The viewer can also choose a quality from the menu on the player, or go back to Auto. A video that is `processing` or `failed` shows a message instead of the player.

## Project Structure

```
streambox/
├── frontend/
│   ├── app/              # Pages: home, upload, watch/[id]
│   ├── components/       # Layout, UI, upload and video components
│   ├── lib/              # API functions, constants, helpers
│   └── types/            # Shared TypeScript types
└── backend/
    ├── src/
    │   ├── server.js     # App entry point
    │   ├── routes/       # API routes
    │   ├── controllers/  # Request handlers
    │   ├── services/     # Background video processing (FFmpeg)
    │   └── middleware/   # Upload and error handling
    ├── prisma/           # Data model and database client
    ├── migrations/       # Prisma schema history
    ├── uploads/          # Original videos (git-ignored)
    └── processed/        # Streaming output (git-ignored)
```

## API

Base URL: `http://localhost:8080/api`

| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | Server health check |
| POST | `/videos` | Upload a video. Returns `201` with the new video, status `processing` |
| GET | `/videos` | List videos that are `ready`, newest first |
| GET | `/videos/:id` | Get one video in any status. Returns `404` if it does not exist |

Uploads use `multipart/form-data` with the fields `video` (file), `title` and `description`.

Processed files are served outside the API, at `http://localhost:8080/processed/<id>/...`.

Example response from `GET /videos`:

```json
[
  {
    "id": "f1966899-3d9a-4428-bc13-1c1ad82878b2",
    "title": "My video",
    "description": "",
    "status": "ready",
    "thumbnailUrl": "http://localhost:8080/processed/<id>/thumbnail.jpg",
    "hlsUrl": "http://localhost:8080/processed/<id>/master.m3u8",
    "durationSeconds": 132,
    "createdAt": "2026-12-02T06:44:56.648Z"
  }
]
```

The database stores `thumbnailUrl` and `hlsUrl` as paths. The API adds the host when it returns them.

## Data Model

Defined in [`backend/prisma/contract.prisma`](backend/prisma/contract.prisma).

| Field | Type | Notes |
|---|---|---|
| `id` | String | UUID, primary key |
| `title` | String | |
| `description` | String | Defaults to empty |
| `fileName` | String | Name of the uploaded file |
| `status` | `processing`, `ready` or `failed` | Starts as `processing` |
| `thumbnailUrl` | String? | Optional |
| `hlsUrl` | String? | Set when processing finishes. Stored as a path, such as `/processed/<id>/master.m3u8` |
| `durationSeconds` | Int | Defaults to 0 |
| `createdAt` | DateTime | Set on creation |
| `updatedAt` | DateTime | Managed by Prisma |

## Getting Started

### Prerequisites

- Node.js 22.18 or later in the 22.x line, 24.11 or later in the 24.x line, or 26 and above
- A PostgreSQL 15+ database, such as [Neon](https://neon.tech)
- FFmpeg, including `ffprobe` (on a Mac: `brew install ffmpeg`)

### Backend

```bash
cd backend
npm install
cp .env.example .env    # then add your database URL
npx prisma db init      # creates the tables in a new database
npm run dev
```

| Variable | Description | Default |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string. For Neon, use `sslmode=verify-full` | Required |
| `PORT` | API port | `8080` |
| `CLIENT_URL` | Frontend origin allowed by CORS. Must match the frontend URL exactly | `http://localhost:3002` |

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
- If processing fails, the original stays in `uploads/`
- Failed videos cannot be retried. Upload them again
- A video that is still processing does not refresh on its own. Reload the page
- No upload size limit
- No authentication, so don't expose the API publicly
- Files are stored on the local disk
- The processing queue is in memory. If the server restarts, videos still processing are marked `failed`
- The home page shows an error screen when the backend is down
- Prisma 8 is a release candidate, so its behaviour may change

## Roadmap

- [x] Save uploads and process them in the background
- [x] List and single video APIs
- [x] Load the home and watch pages from the API
- [x] Serve processed files and play them with `hls.js`
- [x] Adaptive streaming with several resolutions
- [x] Delete the original upload after processing
- [x] Add a manual quality menu to the player
- [ ] Add an upload size limit
- [ ] Show processing progress and a friendlier error when the backend is down
