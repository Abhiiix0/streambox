import { randomUUID } from "node:crypto"
import path from "node:path"
import multer from "multer"

const uploadDir = path.resolve(import.meta.dirname, "../../uploads")

const storage = multer.diskStorage({
    destination: uploadDir,
    filename: (req, file, cb) => {
        cb(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`)
    },
})

const fileFilter = (req, file, cb) => {
    const isMkv = path.extname(file.originalname).toLowerCase() === ".mkv"
    if (file.mimetype.startsWith("video/") || isMkv) return cb(null, true)
    const error = new Error("Only video files are allowed")
    error.status = 400
    cb(error)
}

export const uploadVideoFile = multer({ storage, fileFilter }).single("video")
