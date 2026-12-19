import { ErrorCode } from "@models/api/error-code.enum"
import AppUser from "@models/app-user.model"
import DashboardUser from "@models/dashboard-user.model"
import { UserRole } from "@models/user-role.enum"
import { asyncHandler } from "@utils/async-handler.util"
import { HttpError } from "@utils/http-error.util"
import { getBearerToken, getCookie } from "@utils/request.util"
import { RequestHandler } from "express"
import jwt from "jsonwebtoken"

export const authenticate: RequestHandler = (req, res, next) => {
  const token = getBearerToken(req) || getCookie(req, "accessToken")
  if (!token) {
    throw new HttpError(401, "No token, authorization denied", ErrorCode.NO_TOKEN_PROVIDED)
  }
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET!) as { userId: string }
  } catch (error) {
    throw new HttpError(401, "Token is not valid", ErrorCode.INVALID_TOKEN, { error })
  }
  next()
}

export const authorizeUser = (roles: UserRole[]) =>
  asyncHandler(async (req, res, next) => {
    const [dashboardUser, appUser] = await Promise.all([
      DashboardUser.findById(req.user!.userId),
      AppUser.findById(req.user!.userId)
    ])
    const user = dashboardUser || appUser
    if (!user || !roles.includes(user.role as UserRole)) {
      throw new HttpError(403, "Access denied", ErrorCode.ACCESS_DENIED)
    }
    if (appUser && !appUser.isVerified) {
      throw new HttpError(403, "User is not verified", ErrorCode.USER_NOT_VERIFIED)
    }
    next()
  })
