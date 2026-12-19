import { ErrorCode } from "@models/api/error-code.enum"
import AppUser, { IAppUser } from "@models/app-user.model"
import { UserType } from "@models/user-type.enum"
import { asyncHandler } from "@utils/async-handler.util"
import { generateOtp, sendOtp } from "@utils/auth/otp.util"
import { HttpError } from "@utils/http-error.util"
import { comparePassword, hashPassword } from "@utils/password.util"
import { assertEgyptianPhone } from "@utils/phone.util"
import { issueTokens } from "@utils/tokens.util"
import { OAuth2Client } from "google-auth-library"
import { mongo } from "mongoose"

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID)

const issueAppUserTokens = (user: IAppUser) => issueTokens(user.id, user.role, UserType.AppUser)

export const appUserPhoneRegister = asyncHandler(async (req, res) => {
  const { name, phone, password } = req.body
  assertEgyptianPhone(phone)
  if (!name) {
    throw new HttpError(400, "Name is required", ErrorCode.NAME_IS_REQUIRED)
  }
  if (await AppUser.exists({ phone })) {
    throw new HttpError(400, "Phone number already registered", ErrorCode.USER_ALREADY_EXISTS)
  }

  const otp = generateOtp()
  await sendOtp(phone, otp)
  const user = await AppUser.create({
    name,
    phone,
    password: await hashPassword(password),
    otp,
    isVerified: false
  })

  res.status(201).json({
    message: "OTP sent to phone",
    data: { user, ...(await issueAppUserTokens(user)) }
  })
})

export const appUserPhoneLogin = asyncHandler(async (req, res) => {
  const { phone, password } = req.body
  assertEgyptianPhone(phone)

  const user = await AppUser.findOne({ phone })
  if (!user?.password) {
    throw new HttpError(404, "User not found", ErrorCode.USER_NOT_FOUND)
  }
  if (!(await comparePassword(password, user.password))) {
    throw new HttpError(400, "Invalid password", ErrorCode.INVALID_PASSWORD)
  }

  res.json({ message: "Login successful", data: { user, ...(await issueAppUserTokens(user)) } })
})

const findOrCreateGoogleUser = async (googleId: string, email?: string, name?: string) => {
  const user =
    (await AppUser.findOne({ googleId })) || (email ? await AppUser.findOne({ email }) : null)
  if (user) {
    if (!user.googleId) {
      user.googleId = googleId
      user.isVerified = true
      await user.save()
    }
    return user
  }

  try {
    return await AppUser.create({ name, googleId, email, isVerified: true })
  } catch (error) {
    // A concurrent login may have created the same user (duplicate key on googleId or email).
    if (!(error instanceof mongo.MongoServerError) || error.code !== 11000) throw error
    const existing = await AppUser.findOne({ $or: [{ googleId }, ...(email ? [{ email }] : [])] })
    if (!existing) throw new HttpError(409, "User with this email or Google ID already exists")
    return existing
  }
}

export const appUserGoogleLogin = asyncHandler(async (req, res) => {
  const payload = await googleClient
    .verifyIdToken({ idToken: req.body.idToken, audience: process.env.GOOGLE_CLIENT_ID })
    .then(ticket => ticket.getPayload())
    .catch(() => undefined)
  if (!payload) throw new HttpError(401, "Google authentication failed")

  const user = await findOrCreateGoogleUser(payload.sub, payload.email, payload.name)
  res.json({ message: "Login successful", data: { user, ...(await issueAppUserTokens(user)) } })
})

export const verifyOtp = asyncHandler(async (req, res) => {
  const { _id, otp } = req.body
  const user = await AppUser.findById(_id)
  if (!user) {
    throw new HttpError(404, "User not found", ErrorCode.USER_NOT_FOUND)
  }
  if (user.isVerified) {
    throw new HttpError(400, "User is already verified", ErrorCode.USER_ALREADY_VERIFIED)
  }
  if (user.otp !== otp) {
    throw new HttpError(400, "Invalid OTP", ErrorCode.INVALID_OTP)
  }

  user.isVerified = true
  user.otp = undefined
  await user.save()

  res.json({ message: "Verified successfully", data: { user, ...(await issueAppUserTokens(user)) } })
})

export const changeAppUserPassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body
  if (!currentPassword || !newPassword) {
    throw new HttpError(
      400,
      "Current password and new password are required",
      ErrorCode.PASSWORDS_REQUIRED
    )
  }

  const user = await AppUser.findById(req.user!.userId)
  if (!user) {
    throw new HttpError(404, "User not found", ErrorCode.USER_NOT_FOUND)
  }
  if (!(await comparePassword(currentPassword, user.password!))) {
    throw new HttpError(400, "Incorrect current password", ErrorCode.INCORRECT_CURRENT_PASSWORD)
  }

  user.password = await hashPassword(newPassword)
  await user.save()
  res.json({ message: "Password changed successfully" })
})
