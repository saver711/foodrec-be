import { RequestHandler } from "express"

// Express 4 does not pass a rejected promise from a handler to the error middleware.
export const asyncHandler =
  (handler: RequestHandler): RequestHandler =>
  (req, res, next) =>
    Promise.resolve(handler(req, res, next)).catch(next)
