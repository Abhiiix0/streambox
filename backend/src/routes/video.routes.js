import { Router } from "express"
import { abortUpload, completeUpload, getVideoById, getVideos, initiateUpload, signPart } from "../controllers/video.controller.js"

const router = Router()

router.post("/initiate-upload", initiateUpload)
router.post("/:id/sign-part", signPart)
router.post("/:id/complete-upload", completeUpload)
router.post("/:id/abort-upload", abortUpload)
router.get("/", getVideos)
router.get("/:id", getVideoById)

export default router
