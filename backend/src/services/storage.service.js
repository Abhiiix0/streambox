import { createReadStream, createWriteStream } from "node:fs"
import { stat } from "node:fs/promises"
import { pipeline } from "node:stream/promises"
import {
    AbortMultipartUploadCommand,
    CompleteMultipartUploadCommand,
    CreateMultipartUploadCommand,
    DeleteObjectCommand,
    GetObjectCommand,
    ListPartsCommand,
    PutObjectCommand,
    S3Client,
    UploadPartCommand,
} from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"
import { NodeHttpHandler } from "@smithy/node-http-handler"


export const BUCKET = process.env.STORAGE_BUCKET
if (!BUCKET) throw new Error("STORAGE_BUCKET is not set in .env")

// every chunk except the last must be at least 5 MiB; we use 10 MiB
export const CHUNK_SIZE = 10 * 1024 * 1024

export const MAX_FILE_SIZE = 10 * 1024 * 1024 * 1024

export const s3 = new S3Client({
    forcePathStyle: true,
    // without these a dead connection (network drop, laptop sleep) hangs a download forever;
    // with them it fails after a minute without data and downloadObject tries again
    requestHandler: new NodeHttpHandler({ connectionTimeout: 10_000, socketTimeout: 60_000 }),
})

export const startMultipartUpload = async (key, contentType) => {
    const { UploadId } = await s3.send(
        new CreateMultipartUploadCommand({
            Bucket: BUCKET,
            Key: key,
            ContentType: contentType,
        }),
    )
    return UploadId
}

export const abortMultipartUpload = (key, uploadId) =>
    s3.send(
        new AbortMultipartUploadCommand({
            Bucket: BUCKET,
            Key: key,
            UploadId: uploadId,
        }),
    )

// how long a presigned chunk URL stays valid (seconds)
const PART_URL_EXPIRES_IN = 60 * 60

// a temporary URL the browser can PUT one chunk to; signing happens locally, no request to storage
export const signUploadPart = (key, uploadId, partNumber) =>
    getSignedUrl(
        s3,
        new UploadPartCommand({
            Bucket: BUCKET,
            Key: key,
            UploadId: uploadId,
            PartNumber: partNumber,
        }),
        { expiresIn: PART_URL_EXPIRES_IN },
    )

// the chunks storage has received so far, as [{ PartNumber, ETag }] in order
export const listUploadedParts = async (key, uploadId) => {
    const parts = []
    let marker
    do {
        // storage returns at most 1000 parts per request
        const page = await s3.send(
            new ListPartsCommand({
                Bucket: BUCKET,
                Key: key,
                UploadId: uploadId,
                PartNumberMarker: marker,
            }),
        )
        for (const part of page.Parts ?? []) {
            parts.push({ PartNumber: part.PartNumber, ETag: part.ETag })
        }
        marker = page.IsTruncated ? page.NextPartNumberMarker : undefined
    } while (marker)
    return parts.sort((a, b) => a.PartNumber - b.PartNumber)
}

// joins the uploaded chunks into the final object; storage does the joining
export const completeMultipartUpload = (key, uploadId, parts) =>
    s3.send(
        new CompleteMultipartUploadCommand({
            Bucket: BUCKET,
            Key: key,
            UploadId: uploadId,
            MultipartUpload: { Parts: parts },
        }),
    )

// saves an object to a local file without loading it into memory
// a dropped connection part-way through a big file is retried from the start
const DOWNLOAD_ATTEMPTS = 3

export const downloadObject = async (key, filePath) => {
    for (let attempt = 1; ; attempt++) {
        try {
            const { Body } = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }))
            await pipeline(Body, createWriteStream(filePath))
            return
        } catch (error) {
            if (attempt >= DOWNLOAD_ATTEMPTS) throw error
            console.error(`Download of ${key} failed (attempt ${attempt}), retrying:`, error.message)
        }
    }
}

// a processed file is never rewritten (its key has the video id), so browsers may cache it for good
const CACHE_CONTROL = "public, max-age=31536000, immutable"

export const uploadFile = async (key, filePath, contentType) => {
    const { size } = await stat(filePath)
    await s3.send(
        new PutObjectCommand({
            Bucket: BUCKET,
            Key: key,
            Body: createReadStream(filePath),
            ContentLength: size,
            ContentType: contentType,
            CacheControl: CACHE_CONTROL,
        }),
    )
}

export const deleteObject = (key) =>
    s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }))

// the address anyone can open, because the bucket allows public reads
export const publicUrl = (key) =>
    `${process.env.AWS_ENDPOINT_URL_S3.replace(/\/$/, "")}/${BUCKET}/${key}`
