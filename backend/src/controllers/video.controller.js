import path from "node:path"
import { db } from "../../prisma/db.ts"
import {
    abortMultipartUpload,
    CHUNK_SIZE,
    completeMultipartUpload,
    listUploadedParts,
    MAX_FILE_SIZE,
    publicUrl,
    signUploadPart,
    startMultipartUpload,
} from "../services/storage.service.js"
import { enqueueVideoProcessing } from "../services/video-processing.service.js"

const Video = db.orm.public.Video

const asString = (value) => (typeof value === "string" ? value : "")

// POST /api/videos/initiate-upload
// body -> { title, description, fileName, contentType, size }
// creates the video record and starts a multipart upload; the browser then uploads
// the file in CHUNK_SIZE pieces using presigned URLs from /:id/sign-part
export const initiateUpload = async (req, res) => {
    try {
        const title = asString(req.body?.title).trim()
        const description = asString(req.body?.description).trim()
        const fileName = asString(req.body?.fileName)
        const contentType = asString(req.body?.contentType)
        const size = req.body?.size

        const extension = path.extname(fileName).toLowerCase()
        const isVideo = contentType.startsWith("video/") || extension === ".mkv"

        const message = !title
            ? "Title is required"
            : title.length > 100
              ? "Title must be 100 characters or less"
              : description.length > 1000
                ? "Description must be 1000 characters or less"
                : !fileName
                  ? "File name is required"
                  : !isVideo
                    ? "Only video files are allowed"
                    : !Number.isInteger(size) || size <= 0
                      ? "File size is required"
                      : size > MAX_FILE_SIZE
                        ? "Video must be 10 GB or smaller"
                        : null

        if (message) {
            return res.status(400).json({ message })
        }

        const video = await Video.create({ title, description })

        // the key needs the video id, so the record is created first
        const sourceKey = `originals/${video.id}${/^\.[a-z0-9]{1,8}$/.test(extension) ? extension : ""}`
        let uploadId
        try {
            uploadId = await startMultipartUpload(sourceKey, contentType || "application/octet-stream")
            await Video.where({ id: video.id }).update({ sourceKey, uploadId })
        } catch (error) {
            // don't leave a record or half-started upload behind
            if (uploadId) await abortMultipartUpload(sourceKey, uploadId).catch(() => {})
            await Video.where({ id: video.id }).delete().catch(() => {})
            throw error
        }

        return res.status(201).json({
            id: video.id,
            chunkSize: CHUNK_SIZE,
            totalParts: Math.ceil(size / CHUNK_SIZE),
        })
    } catch (error) {
        console.error("Initiate upload failed:", error)
        return res.status(500).json({ message: "Internal server error" })
    }
}

// S3 allows part numbers 1 to 10,000
const MAX_PART_NUMBER = 10000

// POST /api/videos/:id/sign-part
// body -> { partNumber }; returns { url }, a temporary URL the browser PUTs that chunk to
export const signPart = async (req, res) => {
    try {
        const partNumber = req.body?.partNumber
        if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > MAX_PART_NUMBER) {
            return res
                .status(400)
                .json({ message: `partNumber must be a whole number from 1 to ${MAX_PART_NUMBER}` })
        }

        const video = await Video.where({ id: req.params.id }).first()
        if (!video) {
            return res.status(404).json({ message: "Video not found" })
        }
        if (video.status !== "uploading" || !video.sourceKey || !video.uploadId) {
            return res.status(409).json({ message: "This video is not accepting uploads" })
        }

        const url = await signUploadPart(video.sourceKey, video.uploadId, partNumber)
        return res.json({ url })
    } catch (error) {
        console.error("Sign part failed:", error)
        return res.status(500).json({ message: "Internal server error" })
    }
}

// POST /api/videos/:id/complete-upload
// body -> { totalParts }; joins the uploaded chunks into one file and starts processing
export const completeUpload = async (req, res) => {
    try {
        const totalParts = req.body?.totalParts
        if (!Number.isInteger(totalParts) || totalParts < 1 || totalParts > MAX_PART_NUMBER) {
            return res
                .status(400)
                .json({ message: `totalParts must be a whole number from 1 to ${MAX_PART_NUMBER}` })
        }

        const video = await Video.where({ id: req.params.id }).first()
        if (!video) {
            return res.status(404).json({ message: "Video not found" })
        }
        if (video.status !== "uploading" || !video.sourceKey || !video.uploadId) {
            return res.status(409).json({ message: "This video is not accepting uploads" })
        }

        // joining only what is there would quietly produce a shorter video, so check every chunk arrived
        const parts = await listUploadedParts(video.sourceKey, video.uploadId)
        const uploaded = new Set(parts.map((part) => part.PartNumber))
        const missing = Array.from({ length: totalParts }, (_, index) => index + 1).filter(
            (partNumber) => !uploaded.has(partNumber),
        )
        if (missing.length > 0 || parts.length !== totalParts) {
            return res.status(400).json({ message: "Some chunks are missing", missing })
        }

        // claim the video first, so a double click cannot join and process it twice
        const claimed = await Video.where({ id: video.id, status: "uploading" }).update({
            status: "processing",
        })
        if (!claimed) {
            return res.status(409).json({ message: "This video is not accepting uploads" })
        }

        try {
            await completeMultipartUpload(video.sourceKey, video.uploadId, parts)
        } catch (error) {
            // let the client try again
            await Video.where({ id: video.id }).update({ status: "uploading" }).catch(() => {})
            throw error
        }

        // processing runs in the background; the video is "processing" until it finishes
        try {
            await enqueueVideoProcessing(claimed)
        } catch (error) {
            // Redis is down: the file is complete in storage, so the next restart queues it again
            console.error("Could not queue video for processing:", error)
        }

        return res.json({ id: video.id, status: "processing" })
    } catch (error) {
        console.error("Complete upload failed:", error)
        return res.status(500).json({ message: "Internal server error" })
    }
}

// POST /api/videos/:id/abort-upload
// cancels an upload that is still in progress and throws away the chunks already sent;
// calling it again, or on a video that already failed, is fine
export const abortUpload = async (req, res) => {
    try {
        const video = await Video.where({ id: req.params.id }).first()
        if (!video) {
            return res.status(404).json({ message: "Video not found" })
        }
        if (video.status === "failed") {
            return res.json({ id: video.id, status: "failed" })
        }
        if (video.status !== "uploading") {
            return res.status(409).json({ message: "This video can no longer be cancelled" })
        }

        // claim first, so it cannot race with complete-upload
        const claimed = await Video.where({ id: video.id, status: "uploading" }).update({
            status: "failed",
        })
        if (!claimed) {
            return res.status(409).json({ message: "This video can no longer be cancelled" })
        }

        if (video.sourceKey && video.uploadId) {
            try {
                await abortMultipartUpload(video.sourceKey, video.uploadId)
            } catch (error) {
                // already gone is the goal; anything else is logged and left for storage's own cleanup
                if (error.name !== "NoSuchUpload") console.error("Abort multipart upload failed:", error)
            }
        }

        return res.json({ id: video.id, status: "failed" })
    } catch (error) {
        console.error("Abort upload failed:", error)
        return res.status(500).json({ message: "Internal server error" })
    }
}

// the database stores bucket keys like videos/<id>/master.m3u8; the browser needs the full URL
// (older videos kept paths like /processed/<id>/master.m3u8, which this server still serves)
const toFileUrl = (value, baseUrl) => {
    if (!value) return null
    return value.startsWith("/") ? baseUrl + value : publicUrl(value)
}

const toVideoResponse = (video, baseUrl) => ({
    id: video.id,
    title: video.title,
    description: video.description,
    status: video.status,
    thumbnailUrl: toFileUrl(video.thumbnailUrl, baseUrl),
    hlsUrl: toFileUrl(video.hlsUrl, baseUrl),
    durationSeconds: video.durationSeconds,
    createdAt: video.createdAt,
})

export const getVideos = async (req, res) => {
    try {
        const baseUrl = `${req.protocol}://${req.get("host")}`

        // the home page lists only ready videos; ?status=all (the My videos page) lists every status
        const query = req.query.status === "all" ? Video : Video.where({ status: "ready" })
        const videos = await query.orderBy((video) => video.createdAt.desc()).all()

        return res.json(videos.map((video) => toVideoResponse(video, baseUrl)))
    } catch (error) {
        console.error("Get videos failed:", error)
        return res.status(500).json({ message: "Internal server error" })
    }
}

export const getVideoById = async (req, res) => {
    try {
        const baseUrl = `${req.protocol}://${req.get("host")}`

        const video = await Video.where({ id: req.params.id }).first()
        if (!video) {
            return res.status(404).json({ message: "Video not found" })
        }

        return res.json(toVideoResponse(video, baseUrl))
    } catch (error) {
        console.error("Get video failed:", error)
        return res.status(500).json({ message: "Internal server error" })
    }
}
