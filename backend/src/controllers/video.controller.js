import { rm } from "node:fs/promises"
import { db } from "../../prisma/db.ts"
import { enqueueVideoProcessing } from "../services/video-processing.service.js"

const Video = db.orm.public.Video

// POST /api/videos
// req.file -> uploaded video, req.body -> { title, description }
export const uploadVideo = async (req, res) => {
    try {
        console.log("body:", req.body)
        console.log("file:", req.file)

        if (!req.file) {
            return res.status(400).json({ message: "Video is required" })
        }

        const title = req.body.title?.trim()
        const description = req.body.description?.trim() ?? ""

        const message = !title
            ? "Title is required"
            : title.length > 100
              ? "Title must be 100 characters or less"
              : description.length > 1000
                ? "Description must be 1000 characters or less"
                : null

        if (message) {
            await rm(req.file.path, { force: true })
            return res.status(400).json({ message })
        }

        let video
        try {
            video = await Video.create({
                title,
                description,
                fileName: req.file.filename,
            })
        } catch (error) {
            // don't leave a file behind that has no database record
            await rm(req.file.path, { force: true })
            throw error
        }

        // processing runs in the background; the video is "processing" until it finishes
        enqueueVideoProcessing(video)

        return res.status(201).json(video)
    } catch (error) {
        console.error("Upload video failed:", error)
        return res.status(500).json({ message: "Internal server error" })
    }
}

// GET /api/videos
export const getVideos = async (req, res) => {}

// GET /api/videos/:id
export const getVideoById = async (req, res) => {}
