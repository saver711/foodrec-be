import { ErrorCode } from "@models/api/error-code.enum"
import { HttpError } from "@utils/http-error.util"

const egyptianPhoneRegex = /^(0)?(11|12|10|15)\d{8}$/

export const assertEgyptianPhone = (phone: unknown) => {
  if (!egyptianPhoneRegex.test(String(phone))) {
    throw new HttpError(
      400,
      "Invalid phone number format. Must be like 01×12345678",
      ErrorCode.INVALID_PHONE_NUMBER
    )
  }
}
