# StreamBox

A proof of concept for a video streaming app: upload a video, process it for streaming and watch it in the browser.

> **Status: early stage.** The UI, API routes and database are set up. Upload logic, video processing and playback are not built yet.

## Current Status

| Area | Status | Notes |
|---|---|---|
| Home, upload and watch pages | ✅ UI built | Home and watch use mock data |
| Express API, CORS, error handling | ✅ Done | |
| Health check and startup database check | ✅ Done | |
| Database and `Video` model | ✅ Done | |
| File upload handling (Multer) | 🟡 Partial | Saves video files to disk, but nothing is stored in the database |
| Video API logic | 🟡 Partial | Upload logs the data and returns `ok`. List and single video handlers are empty |
| Frontend and API integration | 🟡 Partial | The upload form sends to the API. Home and watch still use mock data |
| FFmpeg processing to HLS | ⬜ To do | |
| HLS playback | ⬜ To do | The player is a placeholder |

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, React Hook Form |
| Backend | Node.js, Express 5, JavaScript (ES modules) |
| Uploads | Multer |
| Database | PostgreSQL on Neon |
| ORM | Prisma 8 (release candidate) |
| Video (planned) | FFmpeg through `fluent-ffmpeg`, HLS, `hls.js` |

The video packages are installed but not used yet.

## Architecture

The project has two separate apps: a Next.js frontend and an Express backend. In the diagram, **solid lines are in place** and **dotted lines are planned**.

```mermaid
flowchart LR
    User([Browser]) --> FE["Next.js frontend<br/>:3000"]
    FE --> Mock[("Mock data")]
    FE -- upload --> API["Express API<br/>:8080"]
    FE -. fetch videos .-> API
    API -- startup check --> DB[("Neon Postgres")]
    API -- saves uploads --> UP[/"uploads/"/]
    API -. video metadata .-> DB
    UP -. input .-> FF["FFmpeg"]
    FF -. HLS output .-> OUT[/"processed/"/]
    OUT -. stream .-> FE
```

### Backend request flow

```
server.js → routes → middleware (uploads only) → controller → database
```

The controller-to-database step applies once the video logic is written. Errors passed on by routes and middleware are returned as JSON by a shared error handler.

### Planned video flow

1. The user uploads a video with a title and description.
2. The backend saves the file to `uploads/` and creates a `Video` record.
3. FFmpeg converts the file to HLS and writes the output to `processed/`.
4. The backend saves the HLS URL, thumbnail URL and duration.
5. The watch page streams the video using `hls.js`.

## Project Structure

```
streambox/
├── frontend/
│   ├── app/              # Pages: home, upload, watch/[id]
│   ├── components/       # Layout, UI, upload and video components
│   ├── lib/              # Data functions, mock data, helpers
│   └── types/            # Shared TypeScript types
└── backend/
    ├── src/
    │   ├── server.js     # App entry point
    │   ├── routes/       # API routes
    │   ├── controllers/  # Request handlers
    │   └── middleware/   # Upload and error handling
    ├── prisma/           # Data model and database client
    ├── migrations/       # Prisma schema history
    ├── uploads/          # Original videos (git-ignored)
    └── processed/        # Streaming output (git-ignored)
```

## API

Base URL: `http://localhost:8080/api`

| Method | Endpoint | Description | Status |
|---|---|---|---|
| GET | `/health` | Server health check | ✅ Working |
| POST | `/videos` | Upload a video | 🟡 Returns `ok`, no database record yet |
| GET | `/videos` | List videos | ⬜ Handler empty |
| GET | `/videos/:id` | Get one video | ⬜ Handler empty |

Uploads use `multipart/form-data` with the fields `video` (file), `title` and `description`.

> Requests that reach an empty handler get no response.

## Data Model

Defined in [`backend/prisma/contract.prisma`](backend/prisma/contract.prisma).

| Field | Type | Notes |
|---|---|---|
| `id` | String | UUID, primary key |
| `title` | String | |
| `description` | String | Defaults to empty |
| `fileName` | String | Name of the uploaded file |
| `thumbnailUrl` | String? | Optional |
| `hlsUrl` | String? | Optional, for the HLS playlist |
| `durationSeconds` | Int | Defaults to 0 |
| `createdAt` | DateTime | Set on creation |
| `updatedAt` | DateTime | Managed by Prisma |

## Getting Started

### Prerequisites

- Node.js 22.18 or later in the 22.x line, 24.11 or later in the 24.x line, or 26 and above
- A PostgreSQL 15+ database, such as [Neon](https://neon.tech)
- FFmpeg, only once video processing is added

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
| `CLIENT_URL` | Frontend origin allowed by CORS | `http://localhost:3000` |

To check that it works, open `http://localhost:8080/api/health`. If you change `PORT`, use that port instead.

### Frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

The API URL defaults to `http://localhost:8080/api`. To change it, copy `.env.example` to `.env.local`, set `NEXT_PUBLIC_API_URL` and restart the dev server.

### Changing the data model

After editing `contract.prisma`, run these from `backend/`:

```bash
npm run contract:emit          # regenerate the Prisma files
npx prisma db update --dry-run # preview the database changes
npx prisma db update           # apply them (development databases only)
```

## Known Limitations

- No upload size limit
- No authentication, so don't expose the API publicly
- Uploaded files are stored on the local disk
- Prisma 8 is a release candidate, so its behaviour may change

## Roadmap

- [ ] Write the upload, list and single video logic
- [ ] Load the home and watch pages from the API
- [ ] Add FFmpeg processing for HLS output, thumbnails and duration
- [ ] Serve the processed files and play them with `hls.js`
- [ ] Add an upload size limit
