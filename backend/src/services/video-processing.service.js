import { spawn } from "node:child_process"
import { mkdir, readdir, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { Queue, Worker } from "bullmq"
import { db } from "../../prisma/db.ts"
import { queueConnection, workerConnection } from "./redis.service.js"
import { deleteObject, downloadObject, uploadFile } from "./storage.service.js"

const Video = db.orm.public.Video

// ffmpeg needs real files, so each video is processed in a temporary folder
const workRoot = path.join(os.tmpdir(), "streambox")

const CONTENT_TYPES = {
    ".m3u8": "application/vnd.apple.mpegurl",
    ".ts": "video/mp2t",
    ".jpg": "image/jpeg",
}
const UPLOAD_CONCURRENCY = 5

const run = (command, args) =>
    new Promise((resolve, reject) => {
        const child = spawn(command, args)
        let stdout = ""
        let output = ""
        child.stdout.on("data", (chunk) => {
            stdout += chunk
            output += chunk
        })
        child.stderr.on("data", (chunk) => (output += chunk))

        child.on("error", (error) => {
            reject(
                error.code === "ENOENT"
                    ? new Error(`${command} is not installed`)
                    : error,
            )
        })
        child.on("close", (code) => {
            if (code === 0) return resolve(stdout)
            reject(new Error(`${command} exited with code ${code}\n${output.slice(-500)}`))
        })
    })

// qualities we can create, highest first (kbit/s are the target video bitrates)
const QUALITIES = [
    { height: 1080, videoBitrate: 5000 },
    { height: 720, videoBitrate: 2800 },
    { height: 480, videoBitrate: 1400 },
    { height: 360, videoBitrate: 800 },
]
const AUDIO_BITRATE = 128

const probeVideo = async (inputPath) => {
    const output = await run("ffprobe", [
        "-v", "error",
        "-print_format", "json",
        "-show_entries", "format=duration:stream=codec_type,width,height:stream_side_data=rotation:stream_tags=rotate",
        inputPath,
    ])
    const { format, streams = [] } = JSON.parse(output)

    const durationSeconds = Math.round(parseFloat(format?.duration))
    if (Number.isNaN(durationSeconds)) throw new Error("Could not read the video duration")

    const videoStream = streams.find((stream) => stream.codec_type === "video")
    if (!videoStream) throw new Error("The file has no video stream")

    // phone videos can be stored sideways; ffmpeg turns them upright, so use the upright height
    const rotation = Math.abs(
        Number(videoStream.side_data_list?.find((data) => data.rotation !== undefined)?.rotation ??
            videoStream.tags?.rotate ?? 0),
    )
    const height = rotation % 180 === 90 ? videoStream.width : videoStream.height

    return {
        durationSeconds,
        height,
        hasAudio: streams.some((stream) => stream.codec_type === "audio"),
    }
}

// never make a quality bigger than the original; very small videos get one quality of their own size
const chooseQualities = (sourceHeight) => {
    const fitting = QUALITIES.filter((quality) => quality.height <= sourceHeight)
    if (fitting.length > 0) return fitting
    const lowest = QUALITIES[QUALITIES.length - 1]
    return [{ ...lowest, height: Math.max(2, sourceHeight - (sourceHeight % 2)) }]
}

// one HLS stream per quality, plus master.m3u8 that lets the player switch between them
const createHls = async (inputPath, outputDir, { height, hasAudio }) => {
    const qualities = chooseQualities(height)

    await Promise.all(
        qualities.map((_, index) => mkdir(path.join(outputDir, `v${index}`), { recursive: true })),
    )

    const splitLabels = qualities.map((_, index) => `[s${index}]`).join("")
    const filter = [
        `[0:v]split=${qualities.length}${splitLabels}`,
        // -2 keeps the width even and the shape of the picture
        ...qualities.map((quality, index) => `[s${index}]scale=-2:${quality.height}[v${index}]`),
    ].join(";")

    const args = ["-y", "-i", inputPath, "-filter_complex", filter]
    qualities.forEach((quality, index) => {
        args.push(
            "-map", `[v${index}]`,
            `-b:v:${index}`, `${quality.videoBitrate}k`,
            `-maxrate:v:${index}`, `${Math.round(quality.videoBitrate * 1.1)}k`,
            `-bufsize:v:${index}`, `${quality.videoBitrate * 2}k`,
        )
    })
    if (hasAudio) qualities.forEach(() => args.push("-map", "0:a:0"))

    args.push(
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-pix_fmt", "yuv420p",
        // a new keyframe every 6 seconds in every quality, so the player can switch cleanly
        "-force_key_frames", "expr:gte(t,n_forced*6)",
        "-sc_threshold", "0",
    )
    if (hasAudio) args.push("-c:a", "aac", "-b:a", `${AUDIO_BITRATE}k`)

    args.push(
        "-f", "hls",
        "-hls_time", "6",
        "-hls_playlist_type", "vod",
        "-hls_flags", "independent_segments",
        "-master_pl_name", "master.m3u8",
        "-hls_segment_filename", path.join(outputDir, "v%v", "segment_%03d.ts"),
        "-var_stream_map",
        qualities.map((_, index) => (hasAudio ? `v:${index},a:${index}` : `v:${index}`)).join(" "),
        path.join(outputDir, "v%v", "index.m3u8"),
    )

    await run("ffmpeg", args)
}

const createThumbnail = (inputPath, outputDir, durationSeconds) =>
    run("ffmpeg", [
        "-y",
        "-ss", String(Math.min(1, durationSeconds / 2)),
        "-i", inputPath,
        "-frames:v", "1",
        "-vf", "scale=640:-2",
        path.join(outputDir, "thumbnail.jpg"),
    ])

// runs task(item) for every item, at most `limit` at a time; waits for the running ones if one fails
const runLimited = async (items, limit, task) => {
    let next = 0
    const worker = async () => {
        while (next < items.length) {
            const item = items[next++]
            try {
                await task(item)
            } catch (error) {
                next = items.length
                throw error
            }
        }
    }
    const results = await Promise.allSettled(
        Array.from({ length: Math.min(limit, items.length) }, worker),
    )
    const failed = results.find((result) => result.status === "rejected")
    if (failed) throw failed.reason
}

// every file ffmpeg made, with the key it will have in the bucket
const listOutputs = async (outputDir, prefix) => {
    const entries = await readdir(outputDir, { recursive: true, withFileTypes: true })
    return entries
        .filter((entry) => entry.isFile())
        .map((entry) => {
            const file = path.join(entry.parentPath, entry.name)
            const relative = path.relative(outputDir, file).split(path.sep).join("/")
            return { file, key: `${prefix}/${relative}` }
        })
}

// isLastAttempt: only then is a failure final. Before that the error is thrown so BullMQ tries again,
// and the original is kept, because it is the user's only copy of the video
const processVideo = async (video, isLastAttempt) => {
    const workDir = path.join(workRoot, video.id)
    const outputDir = path.join(workDir, "out")
    const inputPath = path.join(workDir, `source${path.extname(video.sourceKey)}`)
    const prefix = `videos/${video.id}`
    let outputs = []
    let finished = true

    try {
        await mkdir(outputDir, { recursive: true })
        await downloadObject(video.sourceKey, inputPath)

        const probe = await probeVideo(inputPath)
        const { durationSeconds } = probe
        await createHls(inputPath, outputDir, probe)
        await createThumbnail(inputPath, outputDir, durationSeconds)

        outputs = await listOutputs(outputDir, prefix)
        await runLimited(outputs, UPLOAD_CONCURRENCY, ({ file, key }) =>
            uploadFile(key, file, CONTENT_TYPES[path.extname(file)] ?? "application/octet-stream"),
        )

        // stored as bucket keys; the API turns them into full URLs
        await Video.where({ id: video.id }).update({
            status: "ready",
            hlsUrl: `${prefix}/master.m3u8`,
            thumbnailUrl: `${prefix}/thumbnail.jpg`,
            durationSeconds,
        })
        console.log(`Video ${video.id} is ready`)
    } catch (error) {
        console.error(`Processing video ${video.id} failed:`, error.message)
        await Promise.all(outputs.map(({ key }) => deleteObject(key).catch(() => {})))
        if (!isLastAttempt) {
            finished = false
            throw error
        }
        await Video.where({ id: video.id })
            .update({ status: "failed" })
            .catch((updateError) =>
                console.error(`Could not mark video ${video.id} as failed:`, updateError.message),
            )
    } finally {
        await rm(workDir, { recursive: true, force: true }).catch(() => {})
        // the bucket is public, so the original must not stay there once processing is over,
        // whether it worked or failed for good
        if (finished) {
            await deleteObject(video.sourceKey).catch((error) =>
                console.error(`Could not delete the original of video ${video.id}:`, error.message),
            )
        }
    }
}

const QUEUE_NAME = "video-processing"

const queue = new Queue(QUEUE_NAME, {
    connection: queueConnection,
    defaultJobOptions: {
        // a dropped connection or a stalled download should not lose the video, so try a few times;
        // processVideo marks the video failed only after the last attempt.
        // Finished jobs are removed so the same video id can be queued again.
        attempts: 3,
        backoff: { type: "exponential", delay: 10_000 },
        removeOnComplete: true,
        removeOnFail: true,
    },
})

// the job id is the video id, so a video can never be queued twice at the same time
export const enqueueVideoProcessing = (video) =>
    queue.add("process", { videoId: video.id }, { jobId: video.id })

// runs in this process, one video at a time; jobs wait in Redis, so a restart does not lose them
export const startVideoWorker = async () => {
    const worker = new Worker(
        QUEUE_NAME,
        async (job) => {
            const video = await Video.where({ id: job.data.videoId }).first()
            // already finished or cancelled (for example a job delivered twice)
            if (!video || video.status !== "processing" || !video.sourceKey) return
            await processVideo(video, job.attemptsMade + 1 >= (job.opts.attempts ?? 1))
        },
        { connection: workerConnection, concurrency: 1 },
    )

    worker.on("error", (error) => console.error("Video worker error:", error.message))
    // BullMQ emits "failed" after every attempt; only a job that has used all its attempts
    // (or was interrupted too many times) is given up on, and only then is the video marked failed
    worker.on("failed", (job, error) => {
        console.error(`Processing job for video ${job?.data?.videoId} failed:`, error.message)
        const exhausted = job && job.attemptsMade >= (job.opts.attempts ?? 1)
        if (exhausted || /stalled/.test(error.message)) {
            Video.where({ id: job.data.videoId, status: "processing" })
                .update({ status: "failed" })
                .catch(() => {})
        }
    })

    // videos left in "processing" (for example the server stopped before the job was added)
    // are queued again; ones that already have a job are skipped because of the job id
    const waiting = await Video.where({ status: "processing" }).all()
    for (const video of waiting) await enqueueVideoProcessing(video)
    if (waiting.length > 0) console.log(`Resumed ${waiting.length} video(s) from before the restart`)

    return worker
}
