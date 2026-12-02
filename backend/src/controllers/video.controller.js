// POST /api/videos
// req.file -> uploaded video, req.body -> { title, description }
export const uploadVideo = async (req, res) => {
    try {
        console.log("body:", req.body)
        console.log("file:", req.file)

        if (!req.file) {
            return res.status(400).json({ message: "Video is required" })
        }

        return res.status(200).json({ message: "ok" })
    } catch (error) {
        console.error("Upload video failed:", error)
        return res.status(500).json({ message: "Internal server error" })
    }
}

// GET /api/videos
export const getVideos = async (req, res) => {}

// GET /api/videos/:id
export const getVideoById = async (req, res) => {}
