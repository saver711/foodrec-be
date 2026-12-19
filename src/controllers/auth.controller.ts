import { ErrorCode } from "@models/api/error-code.enum"
import RefreshToken from "@models/refresh-token.model"
import { UserRole } from "@models/user-role.enum"
import { UserType } from "@models/user-type.enum"
import { asyncHandler } from "@utils/async-handler.util"
import { HttpError } from "@utils/http-error.util"
import { getBearerToken, getCookie } from "@utils/request.util"
import { authCookieOptions, generateAccessToken } from "@utils/tokens.util"
import jwt from "jsonwebtoken"

const clearCookieOptions = { ...authCookieOptions, sameSite: "strict" as const }

export const refreshToken = asyncHandler(async (req, res) => {
  const token = getBearerToken(req) || req.body.refreshToken || getCookie(req, "refreshToken")
  if (!token) {
    throw new HttpError(403, "Refresh token is required!", ErrorCode.NO_TOKEN_PROVIDED)
  }

  const storedToken = await RefreshToken.findOne({ token })
  if (!storedToken) {
    throw new HttpError(403, "Refresh token not found!", ErrorCode.REFRESH_TOKEN_NOT_FOUND)
  }

  let payload: { userId: string; role: UserRole; userType: UserType }
  try {
    payload = jwt.verify(storedToken.token, process.env.JWT_SECRET!) as typeof payload
  } catch (error) {
    if (!(error instanceof jwt.TokenExpiredError)) throw error
    await storedToken.deleteOne()
    res.clearCookie("refreshToken", clearCookieOptions)
    throw new HttpError(
      403,
      "Refresh token expired. Please log in again.",
      ErrorCode.REFRESH_TOKEN_EXPIRED
    )
  }

  const accessToken = generateAccessToken(payload.userId, payload.role, payload.userType)
  res.cookie("accessToken", accessToken, authCookieOptions)
  res.json({ message: "Refreshed", data: { accessToken } })
})

export const logout = asyncHandler(async (req, res) => {
  await RefreshToken.deleteMany({ userId: req.user!.userId }).catch(error =>
    console.error("Error deleting refresh tokens on logout:", error)
  )
  res.clearCookie("accessToken", clearCookieOptions)
  res.clearCookie("refreshToken", clearCookieOptions)
  res.json({ message: "Logged out successfully" })
})
