import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client
} from "@aws-sdk/client-s3"
import multer from "multer"
import crypto from "node:crypto"
import path from "node:path"

const region = process.env.AWS_REGION || "us-east-1"
const bucket = process.env.S3_BUCKET_NAME!

const s3Client = new S3Client({
  region,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!
  }
})

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }
})

const keyFromUrl = (url: string, folder: string) => `${folder}/${path.basename(url)}`

export const uploadFileToS3 = async (
  file: Pick<Express.Multer.File, "buffer" | "originalname" | "mimetype">,
  folder: string
) => {
  const key = `${folder}/${Date.now()}_${file.originalname}`
  await s3Client.send(
    new PutObjectCommand({ Bucket: bucket, Key: key, Body: file.buffer, ContentType: file.mimetype })
  )
  return `https://${bucket}.s3.${region}.amazonaws.com/${key}`
}

export const uploadFilesToS3 = (files: Express.Multer.File[], folder: string) =>
  Promise.all(files.map(file => uploadFileToS3(file, folder)))

export const deleteFileFromS3 = async (url: string, folder: string) => {
  await s3Client.send(new DeleteObjectCommand({ Bucket: bucket, Key: keyFromUrl(url, folder) }))
}

export const deleteFilesFromS3 = (urls: string[], folder: string) =>
  Promise.all(urls.map(url => deleteFileFromS3(url, folder)))

const md5 = (buffer: Buffer) => crypto.createHash("md5").update(buffer).digest("hex")

const isSameFile = async (file: Express.Multer.File, url: string, folder: string) => {
  try {
    const { Body } = await s3Client.send(
      new GetObjectCommand({ Bucket: bucket, Key: keyFromUrl(url, folder) })
    )
    const stored = Buffer.from(await Body!.transformToByteArray())
    return md5(stored) === md5(file.buffer)
  } catch (error) {
    console.error("Error comparing file with S3:", error)
    return false
  }
}

export const replaceImage = async (
  file: Express.Multer.File | undefined,
  currentUrl: string | undefined,
  folder: string
) => {
  if (file && currentUrl && (await isSameFile(file, currentUrl, folder))) return currentUrl
  if (currentUrl) await deleteFileFromS3(currentUrl, folder)
  return file ? uploadFileToS3(file, folder) : ""
}

export const replaceImages = async (
  files: Express.Multer.File[],
  currentUrls: string[],
  folder: string
) => {
  const kept: string[] = []
  const toUpload: Express.Multer.File[] = []
  for (const file of files) {
    let match: string | undefined
    for (const url of currentUrls) {
      if (!kept.includes(url) && (await isSameFile(file, url, folder))) {
        match = url
        break
      }
    }
    if (match) kept.push(match)
    else toUpload.push(file)
  }
  await deleteFilesFromS3(currentUrls.filter(url => !kept.includes(url)), folder)
  return [...kept, ...(await uploadFilesToS3(toUpload, folder))]
}
