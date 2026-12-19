import { ErrorCode } from "@models/api/error-code.enum"
import Blogger from "@models/blogger.model"
import { asyncHandler } from "@utils/async-handler.util"
import { HttpError } from "@utils/http-error.util"
import { getPagination, sortDirection, splitList } from "@utils/request.util"
import { replaceImage, uploadFileToS3 } from "@utils/s3.util"
import { PipelineStage, Types } from "mongoose"

export const createBlogger = asyncHandler(async (req, res) => {
  const { name, bio, socialLinks } = req.body
  if (await Blogger.exists({ name })) {
    throw new HttpError(400, "Blogger with this name already exists", ErrorCode.BLOGGER_ALREADY_EXISTS)
  }

  const image = req.file ? await uploadFileToS3(req.file, "bloggers") : ""
  const blogger = await Blogger.create({ name, bio, socialLinks, image })
  res.status(201).json({ message: "Blogger added successfully", data: blogger })
})

export const getAllBloggers = asyncHandler(async (req, res) => {
  const { sortBy, sortOrder = "asc", populate, name, recommendationsIds } = req.query
  const { page, perPage, skip } = getPagination(req.query)

  const match: Record<string, unknown> = {}
  if (name) match.name = { $regex: name, $options: "i" }
  if (recommendationsIds) {
    const ids = Array.isArray(recommendationsIds) ? recommendationsIds : [recommendationsIds]
    match.recommendations = { $in: ids.map(id => new Types.ObjectId(String(id))) }
  }

  const direction = sortDirection(sortOrder)
  const pipeline: PipelineStage[] = [{ $match: match }]
  if (sortBy === "recommendations" || sortBy === "followers") {
    pipeline.push(
      { $addFields: { sortCount: { $size: `$${sortBy}` } } },
      { $sort: { sortCount: direction } },
      { $project: { sortCount: 0 } }
    )
  } else {
    pipeline.push({ $sort: sortBy ? { [String(sortBy)]: direction } : { _id: 1 } })
  }
  pipeline.push({ $skip: skip }, { $limit: perPage })
  if (populate) {
    for (const field of splitList(populate)) {
      pipeline.push({ $lookup: { from: field, localField: field, foreignField: "_id", as: field } })
    }
  }

  const [bloggers, total] = await Promise.all([
    Blogger.aggregate(pipeline),
    Blogger.countDocuments(match)
  ])

  res.json({
    data: bloggers,
    pagination: { total, currentPage: page, pageSize: perPage },
    message: "Bloggers fetched successfully"
  })
})

export const getBloggersByIds = asyncHandler(async (req, res) => {
  const { bloggersIds } = req.body
  if (!bloggersIds || typeof bloggersIds !== "string") {
    throw new HttpError(400, "Invalid or missing blogger IDs", ErrorCode.MISSING_DATA)
  }

  const query = Blogger.find({ _id: { $in: splitList(bloggersIds) } }).lean()
  if (req.query.populate) query.populate(splitList(req.query.populate))
  const bloggers = await query
  if (!bloggers.length) {
    throw new HttpError(404, "Bloggers not found", ErrorCode.BLOGGER_NOT_FOUND)
  }

  res.json({ data: bloggers, message: "Bloggers fetched successfully" })
})

export const updateBlogger = asyncHandler(async (req, res) => {
  const { name, bio, socialLinks, followers } = req.body
  const blogger = await Blogger.findById(req.params.id)
  if (!blogger) {
    throw new HttpError(404, "Blogger not found", ErrorCode.BLOGGER_NOT_FOUND)
  }

  blogger.name = name || blogger.name
  blogger.bio = bio || blogger.bio
  blogger.socialLinks = socialLinks || blogger.socialLinks
  blogger.followers = followers || blogger.followers
  blogger.image = await replaceImage(req.file, blogger.image, "bloggers")
  await blogger.save()

  res.json({ message: "Blogger updated successfully", data: blogger })
})

export const deleteBlogger = asyncHandler(async (req, res) => {
  const blogger = await Blogger.findByIdAndDelete(req.params.id)
  if (!blogger) {
    throw new HttpError(404, "Blogger not found", ErrorCode.BLOGGER_NOT_FOUND)
  }
  res.json({ message: "Blogger deleted successfully" })
})
