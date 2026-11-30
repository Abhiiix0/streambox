import { Router } from "express"
import healthRoutes from "./health.routes.js"
import videoRoutes from "./video.routes.js"

const router = Router()

router.use("/health", healthRoutes)
router.use("/videos", videoRoutes)

export default router
