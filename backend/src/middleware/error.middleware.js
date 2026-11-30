import multer from "multer"

export const errorHandler = (error, req, res, next) => {
    if (res.headersSent) return next(error)

    const status = error instanceof multer.MulterError ? 400 : error.status || 500
    if (status >= 500) console.error(error)

    res.status(status).json({
        message: status >= 500 ? "Internal server error" : error.message,
    })
}
