import { ErrorCode } from "@models/api/error-code.enum"
import DashboardUser from "@models/dashboard-user.model"
import RefreshToken from "@models/refresh-token.model"
import { DASHBOARD_ROLES_SET, DashboardUserRole } from "@models/user-role.enum"
import { UserType } from "@models/user-type.enum"
import { asyncHandler } from "@utils/async-handler.util"
import { HttpError } from "@utils/http-error.util"
import { comparePassword, hashPassword } from "@utils/password.util"
import { issueTokens, setAuthCookies } from "@utils/tokens.util"

export const loginDashboardUser = asyncHandler(async (req, res) => {
  const { email, password } = req.body
  const user = await DashboardUser.findOne({ email })
  if (!user) {
    throw new HttpError(400, "User not found", ErrorCode.USER_NOT_FOUND)
  }
  if (!(await comparePassword(password, user.password))) {
    throw new HttpError(400, "Invalid credentials", ErrorCode.INVALID_CREDENTIALS)
  }

  await RefreshToken.deleteMany({ userId: user._id, userType: UserType.DashboardUser })
  const tokens = await issueTokens(user.id, user.role, UserType.DashboardUser)
  setAuthCookies(res, tokens)

  res.json({ message: "Login successful", data: { user, ...tokens } })
})

export const changeDashboardUserPassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body
  const user = await DashboardUser.findById(req.user!.userId)
  if (!user) {
    throw new HttpError(404, "User not found", ErrorCode.USER_NOT_FOUND)
  }
  if (!(await comparePassword(currentPassword, user.password))) {
    throw new HttpError(400, "Incorrect current password", ErrorCode.INCORRECT_CURRENT_PASSWORD)
  }

  user.password = await hashPassword(newPassword)
  await user.save()
  res.json({ message: "Password updated successfully" })
})

export const createDashboardUser = asyncHandler(async (req, res) => {
  const { name, email, password, role } = req.body
  if (!DASHBOARD_ROLES_SET.includes(role)) {
    throw new HttpError(400, "Invalid or missing role", ErrorCode.INVALID_ROLE)
  }
  if (role === DashboardUserRole.SUPER_ADMIN) {
    throw new HttpError(403, "Cannot create SUPER_ADMIN from API", ErrorCode.CANT_CREATE_SUPER_ADMIN)
  }
  if (await DashboardUser.exists({ email })) {
    throw new HttpError(400, "User already exists", ErrorCode.USER_ALREADY_EXISTS)
  }

  const user = await DashboardUser.create({ name, email, password: await hashPassword(password), role })
  const tokens = await issueTokens(user.id, user.role, UserType.DashboardUser)
  setAuthCookies(res, tokens)

  res.status(201).json({ message: "User created successfully", data: { user, ...tokens } })
})

export const getAllDashboardUsers = asyncHandler(async (req, res) => {
  res.json({ data: await DashboardUser.find() })
})

export const updateDashboardUser = asyncHandler(async (req, res) => {
  const { name, email, role } = req.body
  const user = await DashboardUser.findByIdAndUpdate(req.params.id, { name, email, role }, { new: true })
  if (!user) {
    throw new HttpError(404, "User not found", ErrorCode.USER_NOT_FOUND)
  }
  res.json({ message: "User updated successfully", data: user })
})

export const deleteDashboardUser = asyncHandler(async (req, res) => {
  const user = await DashboardUser.findByIdAndDelete(req.params.id)
  if (!user) {
    throw new HttpError(404, "User not found", ErrorCode.USER_NOT_FOUND)
  }
  res.json({ message: "User deleted successfully" })
})
