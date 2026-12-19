import { HttpError } from "@utils/http-error.util"
import { ErrorRequestHandler, RequestHandler } from "express"
import mongoose from "mongoose"
import { MulterError } from "multer"

export const notFound: RequestHandler = (req, res) => {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.path}` })
}

export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ message: err.message, errorCode: err.errorCode, ...err.details })
    return
  }
  if (err instanceof mongoose.Error.CastError) {
    res.status(400).json({ message: `Invalid ${err.path}: ${err.value}` })
    return
  }
  if (err instanceof MulterError) {
    res.status(400).json({ message: err.message })
    return
  }
  // express.json() reports a malformed (400) or oversized (413) body through err.status.
  if (err.status >= 400 && err.status < 500) {
    res.status(err.status).json({ message: err.message })
    return
  }
  console.error(err)
  res.status(500).json({ message: "Server error" })
}
