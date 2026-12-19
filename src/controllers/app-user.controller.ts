import { ErrorCode } from "@models/api/error-code.enum"
import AppUser from "@models/app-user.model"
import Blogger from "@models/blogger.model"
import Recommendation from "@models/recommendation.model"
import { asyncHandler } from "@utils/async-handler.util"
import { generateOtp, sendOtp } from "@utils/auth/otp.util"
import { HttpError } from "@utils/http-error.util"
import { assertEgyptianPhone } from "@utils/phone.util"
import { getPagination, sortDirection, splitList } from "@utils/request.util"
import { deleteFileFromS3, uploadFileToS3 } from "@utils/s3.util"
import { Request } from "express"

export const getAllAppUsers = asyncHandler(async (req, res) => {
  const { sortBy = "name", sortOrder = "asc" } = req.query
  const { page, perPage, skip } = getPagination(req.query)

  const filter: Record<string, unknown> = {}
  for (const field of ["name", "email", "phone"]) {
    if (req.query[field]) filter[field] = { $regex: req.query[field], $options: "i" }
  }

  const [users, total] = await Promise.all([
    AppUser.find(filter)
      .sort({ [String(sortBy)]: sortDirection(sortOrder) })
      .skip(skip)
      .limit(perPage)
      .populate("following"),
    AppUser.countDocuments(filter)
  ])

  res.json({
    data: users,
    pagination: { total, currentPage: page, pageSize: perPage },
    message: "App users fetched successfully"
  })
})

export const getAppUserById = asyncHandler(async (req, res) => {
  const query = AppUser.findById(req.params.id)
  if (req.query.populate) query.populate(splitList(req.query.populate))
  const user = await query
  if (!user) {
    throw new HttpError(404, "App User not found", ErrorCode.USER_NOT_FOUND)
  }
  res.json({ message: "App User fetched successfully", data: user })
})

export const updateAppUser = asyncHandler(async (req, res) => {
  const { name, email, phone } = req.body
  if (phone) assertEgyptianPhone(phone)

  const user = await AppUser.findById(req.user!.userId)
  if (!user) {
    throw new HttpError(404, "App User not found", ErrorCode.USER_NOT_FOUND)
  }

  if (user.googleId) {
    if (email) {
      throw new HttpError(
        400,
        "Email cannot be edited for Google-registered users",
        ErrorCode.EMAIL_CANNOT_BE_EDITED
      )
    }
    if (phone) user.phone = phone
  } else if (user.phone && email) {
    user.email = email
  }
  if (name) user.name = name
  if (req.file) {
    if (user.image) await deleteFileFromS3(user.image, "app-users")
    user.image = await uploadFileToS3(req.file, "app-users")
  }
  await user.save()

  res.json({ message: "User info updated successfully", data: { user } })
})

export const changeAppUserPhoneNumber = asyncHandler(async (req, res) => {
  const { phone } = req.body
  assertEgyptianPhone(phone)

  const user = await AppUser.findById(req.user!.userId)
  if (!user) {
    throw new HttpError(404, "App User not found", ErrorCode.USER_NOT_FOUND)
  }
  if (user.googleId) {
    throw new HttpError(
      400,
      "Phone number cannot be changed for users registered with Google",
      ErrorCode.ORIGINALLY_REGISTERED_WITH_GOOGLE
    )
  }
  if (await AppUser.exists({ phone })) {
    throw new HttpError(400, "Phone number already registered", ErrorCode.PHONE_ALREADY_REGISTERED)
  }

  const otp = generateOtp()
  await sendOtp(phone, otp)
  user.phone = phone
  user.isVerified = false
  user.otp = otp
  await user.save()

  res.json({
    message: "Phone number updated successfully. OTP sent for verification.",
    data: { userId: user._id }
  })
})

export const deleteAppUser = asyncHandler(async (req, res) => {
  const user = await AppUser.findById(req.params.id)
  if (!user) {
    throw new HttpError(404, "App User not found", ErrorCode.USER_NOT_FOUND)
  }

  if (user.image) await deleteFileFromS3(user.image, "app-users")
  await Blogger.updateMany({ followers: user._id }, { $pull: { followers: user._id } })
  await user.deleteOne()

  res.json({ message: "App User deleted successfully" })
})

export const toggleFollowBlogger = asyncHandler(async (req, res) => {
  const { bloggerId } = req.params
  const blogger = await Blogger.findById(bloggerId)
  if (!blogger) {
    throw new HttpError(404, "Blogger not found", ErrorCode.BLOGGER_NOT_FOUND)
  }
  const user = await AppUser.findById(req.user!.userId)
  if (!user) {
    throw new HttpError(404, "App User not found", ErrorCode.USER_NOT_FOUND)
  }

  const following = !user.following.some(id => id.equals(blogger._id))
  const operator = following ? "$addToSet" : "$pull"
  await Promise.all([
    AppUser.updateOne({ _id: user._id }, { [operator]: { following: blogger._id } }),
    Blogger.updateOne({ _id: blogger._id }, { [operator]: { followers: user._id } })
  ])

  res.json({
    message: following ? "Followed the blogger successfully" : "Unfollowed the blogger successfully",
    data: { following }
  })
})

const assertOwnFavorites = (req: Request, message: string) => {
  if (req.user!.userId !== req.params.userId) {
    throw new HttpError(403, message, ErrorCode.FORBIDDEN)
  }
}

const findFavoriteTarget = async (req: Request) => {
  assertOwnFavorites(req, "You can only modify your own favorites")
  const user = await AppUser.findById(req.params.userId)
  if (!user) {
    throw new HttpError(404, "User not found", ErrorCode.USER_NOT_FOUND)
  }
  const recommendation = await Recommendation.findById(req.params.recommendationId)
  if (!recommendation) {
    throw new HttpError(404, "Recommendation not found", ErrorCode.RECOMMENDATION_NOT_FOUND)
  }
  return { user, isFavorite: user.favorites.some(id => id.equals(recommendation._id)), recommendation }
}

export const addFavorite = asyncHandler(async (req, res) => {
  const { user, isFavorite, recommendation } = await findFavoriteTarget(req)
  if (isFavorite) {
    throw new HttpError(400, "Recommendation is already in favorites", ErrorCode.ALREADY_FAVORITED)
  }
  const updatedUser = await AppUser.findByIdAndUpdate(
    user._id,
    { $addToSet: { favorites: recommendation._id } },
    { new: true }
  ).populate("favorites")
  res.json({ message: "Recommendation added to favorites successfully", data: updatedUser })
})

export const removeFavorite = asyncHandler(async (req, res) => {
  const { user, isFavorite, recommendation } = await findFavoriteTarget(req)
  if (!isFavorite) {
    throw new HttpError(400, "Recommendation is not in favorites", ErrorCode.NOT_FAVORITED)
  }
  const updatedUser = await AppUser.findByIdAndUpdate(
    user._id,
    { $pull: { favorites: recommendation._id } },
    { new: true }
  ).populate("favorites")
  res.json({ message: "Recommendation removed from favorites successfully", data: updatedUser })
})

const FAVORITE_POPULATE_FIELDS = ["blogger", "restaurant", "categories", "locations"]

export const getFavorites = asyncHandler(async (req, res) => {
  assertOwnFavorites(req, "You can only view your own favorites")
  const { sortBy = "date", sortOrder = "desc", populate } = req.query
  const { page, perPage, skip } = getPagination(req.query)

  const user = await AppUser.findById(req.params.userId)
  if (!user) {
    throw new HttpError(404, "User not found", ErrorCode.USER_NOT_FOUND)
  }

  const total = user.favorites.length
  if (!total) {
    res.json({
      data: [],
      pagination: { total: 0, currentPage: page, pageSize: perPage },
      message: "No favorites found"
    })
    return
  }

  const recommendations = await Recommendation.find({ _id: { $in: user.favorites } })
    .sort({ [String(sortBy)]: sortDirection(sortOrder) })
    .skip(skip)
    .limit(perPage)
    .populate(populate ? splitList(populate).filter(field => FAVORITE_POPULATE_FIELDS.includes(field)) : [])

  res.json({
    data: recommendations,
    pagination: { total, currentPage: page, pageSize: perPage, totalPages: Math.ceil(total / perPage) },
    message: "Favorites fetched successfully"
  })
})
