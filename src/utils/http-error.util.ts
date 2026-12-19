import { ErrorCode } from "@models/api/error-code.enum"

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly errorCode?: ErrorCode,
    readonly details?: Record<string, unknown>
  ) {
    super(message)
  }
}
