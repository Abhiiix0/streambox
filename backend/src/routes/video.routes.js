import { Router } from "express"
import { uploadVideo, getVideos, getVideoById } from "../controllers/video.controller.js"
import { uploadVideoFile } from "../middleware/upload.middleware.js"

const router = Router()

router.post("/", uploadVideoFile, uploadVideo)
router.get("/", getVideos)
router.get("/:id", getVideoById)

export default router
