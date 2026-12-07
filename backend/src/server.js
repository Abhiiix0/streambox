import "dotenv/config"
import express from "express"
import cors from "cors"
import path from "node:path"
import { db } from "../prisma/db.ts"
import router from "./routes/index.js"
import { errorHandler } from "./middleware/error.middleware.js"
import { startVideoWorker } from "./services/video-processing.service.js"

const app = express()
const port = process.env.PORT || 8080
const clientUrl = process.env.CLIENT_URL || "http://localhost:3002"

app.use(cors({ origin: clientUrl }))
app.use(express.json())

// thumbnails and HLS files (playlist + segments)
app.use("/processed", express.static(path.resolve(import.meta.dirname, "../processed")))

app.use("/api", router)
app.use(errorHandler)

try {
    await db.orm.public.Video.select("id").first()
    console.log("Database is connected")
    await startVideoWorker()
    console.log("Video worker is running")
} catch (error) {
    console.error("Database connection failed:", error.cause?.message || error.message)
    process.exit(1)
}

app.listen(port, (error) => {
    if (error) throw error
    console.log(`Backend is running on http://localhost:${port}`)
})
