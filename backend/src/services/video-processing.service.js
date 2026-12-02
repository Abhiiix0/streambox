import { spawn } from "node:child_process"
import { mkdir, rm } from "node:fs/promises"
import path from "node:path"
import { db } from "../../prisma/db.ts"

const Video = db.orm.public.Video

const uploadDir = path.resolve(import.meta.dirname, "../../uploads")
const processedDir = path.resolve(import.meta.dirname, "../../processed")

// run a command and reject with the end of its error output if it fails
const run = (command, args) =>
    new Promise((resolve, reject) => {
        const child = spawn(command, args)
        let output = ""
        child.stdout.on("data", (chunk) => (output += chunk))
        child.stderr.on("data", (chunk) => (output += chunk))

        child.on("error", (error) => {
            reject(
                error.code === "ENOENT"
                    ? new Error(`${command} is not installed`)
                    : error,
            )
        })
        child.on("close", (code) => {
            if (code === 0) return resolve(output)
            reject(new Error(`${command} exited with code ${code}\n${output.slice(-500)}`))
        })
    })

const getDurationSeconds = async (inputPath) => {
    const output = await run("ffprobe", [
        "-v", "error",
        "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1",
        inputPath,
    ])
    const seconds = Math.round(parseFloat(output))
    if (Number.isNaN(seconds)) throw new Error("Could not read the video duration")
    return seconds
}

const createHls = (inputPath, outputDir) =>
    run("ffmpeg", [
        "-y",
        "-i", inputPath,
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-pix_fmt", "yuv420p",
        "-c:a", "aac",
        "-f", "hls",
        "-hls_time", "6",
        "-hls_playlist_type", "vod",
        "-hls_segment_filename", path.join(outputDir, "segment_%03d.ts"),
        path.join(outputDir, "index.m3u8"),
    ])

const createThumbnail = (inputPath, outputDir, durationSeconds) =>
    run("ffmpeg", [
        "-y",
        "-ss", String(Math.min(1, durationSeconds / 2)),
        "-i", inputPath,
        "-frames:v", "1",
        "-vf", "scale=640:-2",
        path.join(outputDir, "thumbnail.jpg"),
    ])

const processVideo = async (video) => {
    const inputPath = path.join(uploadDir, video.fileName)
    const outputDir = path.join(processedDir, video.id)

    try {
        await mkdir(outputDir, { recursive: true })

        const durationSeconds = await getDurationSeconds(inputPath)
        await createHls(inputPath, outputDir)
        await createThumbnail(inputPath, outputDir, durationSeconds)

        // stored as paths; the API adds the host when it returns them
        await Video.where({ id: video.id }).update({
            status: "ready",
            hlsUrl: `/processed/${video.id}/index.m3u8`,
            thumbnailUrl: `/processed/${video.id}/thumbnail.jpg`,
            durationSeconds,
        })
        console.log(`Video ${video.id} is ready`)
    } catch (error) {
        console.error(`Processing video ${video.id} failed:`, error.message)
        await rm(outputDir, { recursive: true, force: true }).catch(() => {})
        await Video.where({ id: video.id })
            .update({ status: "failed" })
            .catch((updateError) =>
                console.error(`Could not mark video ${video.id} as failed:`, updateError.message),
            )
    }
}

// one video at a time, so several uploads don't overload the CPU
let queue = Promise.resolve()

export const enqueueVideoProcessing = (video) => {
    queue = queue.then(() => processVideo(video))
}

// the queue is in memory, so after a restart nothing is processing:
// mark videos left in "processing" as failed instead of leaving them stuck
export const failStaleVideos = async () => {
    await Video.where({ status: "processing" }).updateAll({ status: "failed" })
}
