import RefreshToken from "@models/refresh-token.model"
import { DashboardUserRole, UserRole } from "@models/user-role.enum"
import { UserType } from "@models/user-type.enum"
import { CookieOptions, Response } from "express"
import jwt, { SignOptions } from "jsonwebtoken"

const DAY_MS = 24 * 60 * 60 * 1000

const sign = (payload: object, expiresIn: string) =>
  jwt.sign(payload, process.env.JWT_SECRET!, { expiresIn } as SignOptions)

export const generateAccessToken = (userId: string, role: UserRole | DashboardUserRole, userType: UserType) =>
  sign({ userId, role, userType }, process.env.ACCESS_TOKEN_EXPIRES_IN || "1h")

const generateRefreshToken = async (userId: string, role: UserRole | DashboardUserRole, userType: UserType) => {
  const token = sign({ userId, userType, role }, process.env.REFRESH_TOKEN_EXPIRES_IN || "7d")
  await RefreshToken.create({
    userId,
    token,
    expiryDate: new Date(Date.now() + 7 * DAY_MS),
    userType,
    role
  })
  return token
}

export const issueTokens = async (userId: string, role: UserRole | DashboardUserRole, userType: UserType) => ({
  accessToken: generateAccessToken(userId, role, userType),
  refreshToken: await generateRefreshToken(userId, role, userType)
})

export const authCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production"
}

// The cookie lifetime reads only the first character of the expiry setting as a number of days ("7d" -> 7 days).
const cookieDays = (expiresIn: string | undefined, fallbackDays: number) =>
  (Number(expiresIn?.charAt(0)) || fallbackDays) * DAY_MS

export const setAuthCookies = (
  res: Response,
  { accessToken, refreshToken }: { accessToken: string; refreshToken: string }
) => {
  res.cookie("accessToken", accessToken, {
    ...authCookieOptions,
    maxAge: cookieDays(process.env.ACCESS_TOKEN_EXPIRES_IN, 1)
  })
  res.cookie("refreshToken", refreshToken, {
    ...authCookieOptions,
    maxAge: cookieDays(process.env.REFRESH_TOKEN_EXPIRES_IN, 7)
  })
}
