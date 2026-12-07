import IORedis from "ioredis"

// local Redis by default; use REDIS_URL for a hosted one (rediss:// for TLS)
const url = process.env.REDIS_URL || "redis://localhost:6379"

const connect = (options) => {
    const connection = new IORedis(url, options)
    connection.on("error", (error) => console.error("Redis error:", error.message))
    return connection
}

// the worker must wait for Redis to come back instead of failing (BullMQ requires null here)
export const workerConnection = connect({ maxRetriesPerRequest: null })

// adding a job fails after a few tries, so an upload request does not hang while Redis is down
export const queueConnection = connect({ maxRetriesPerRequest: 2 })
