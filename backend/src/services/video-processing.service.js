import { spawn } from "node:child_process"
import { mkdir, rm } from "node:fs/promises"
import path from "node:path"
import { db } from "../../prisma/db.ts"

const Video = db.orm.public.Video

const uploadDir = path.resolve(import.meta.dirname, "../../uploads")
const processedDir = path.resolve(import.meta.dirname, "../../processed")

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

const processVideo = async (video) => {
    const inputPath = path.join(uploadDir, video.fileName)
    const outputDir = path.join(processedDir, video.id)

    try {
        await mkdir(outputDir, { recursive: true })

        const probe = await probeVideo(inputPath)
        const { durationSeconds } = probe
        await createHls(inputPath, outputDir, probe)
        await createThumbnail(inputPath, outputDir, durationSeconds)

        // stored as paths; the API adds the host when it returns them
        await Video.where({ id: video.id }).update({
            status: "ready",
            hlsUrl: `/processed/${video.id}/master.m3u8`,
            thumbnailUrl: `/processed/${video.id}/thumbnail.jpg`,
            durationSeconds,
        })
        console.log(`Video ${video.id} is ready`)

        // the processed copy is all we need now; if the delete fails the video is still ready
        await rm(inputPath, { force: true }).catch((error) =>
            console.error(`Could not delete the original of video ${video.id}:`, error.message),
        )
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

let queue = Promise.resolve()

export const enqueueVideoProcessing = (video) => {
    queue = queue.then(() => processVideo(video))
}


export const failStaleVideos = async () => {
    await Video.where({ status: "processing" }).updateAll({ status: "failed" })
}
