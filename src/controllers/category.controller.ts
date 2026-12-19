import { ErrorCode } from "@models/api/error-code.enum"
import Category from "@models/category.model"
import Recommendation from "@models/recommendation.model"
import { asyncHandler } from "@utils/async-handler.util"
import { HttpError } from "@utils/http-error.util"
import { getPagination, sortDirection, splitList } from "@utils/request.util"
import { PipelineStage } from "mongoose"

export const createCategory = asyncHandler(async (req, res) => {
  const { name } = req.body
  if (await Category.exists({ name })) {
    throw new HttpError(400, "Category with this name already exists", ErrorCode.CATEGORY_ALREADY_EXISTS)
  }
  const category = await Category.create({ name })
  res.status(201).json({ data: category, message: "Category created successfully" })
})

export const getAllCategories = asyncHandler(async (req, res) => {
  const { sortBy = "name", sortOrder, name } = req.query
  const { page, perPage, skip } = getPagination(req.query)
  const match = name ? { name: { $regex: name, $options: "i" } } : {}
  const direction = sortDirection(sortOrder)

  const pipeline: PipelineStage[] = [{ $match: match }]
  if (sortBy === "recommendations") {
    pipeline.push(
      { $project: { recommendationsCount: { $size: "$recommendations" }, name: 1, recommendations: 1 } },
      { $sort: { recommendationsCount: direction } }
    )
  } else {
    pipeline.push({ $sort: { [String(sortBy)]: direction } })
  }
  pipeline.push({ $skip: skip }, { $limit: perPage })

  const [categories, total] = await Promise.all([
    Category.aggregate(pipeline),
    Category.countDocuments(match)
  ])

  res.json({
    data: categories,
    pagination: { total, currentPage: page, pageSize: perPage },
    message: "Categories fetched successfully"
  })
})

export const getCategoryById = asyncHandler(async (req, res) => {
  const query = Category.findById(req.params.id).lean()
  if (req.query.populate) query.populate(splitList(req.query.populate))
  const category = await query
  if (!category) {
    throw new HttpError(404, "Category not found", ErrorCode.CATEGORY_NOT_FOUND)
  }
  res.json({ data: category, message: "Category fetched successfully" })
})

export const updateCategory = asyncHandler(async (req, res) => {
  const { name, recommendations } = req.body
  const category = await Category.findById(req.params.id)
  if (!category) {
    throw new HttpError(404, "Category not found", ErrorCode.CATEGORY_NOT_FOUND)
  }

  if (name && name !== category.name && (await Category.exists({ name }))) {
    throw new HttpError(400, "Category name already exists", ErrorCode.CATEGORY_ALREADY_EXISTS)
  }

  if (recommendations?.length) {
    const found = await Recommendation.countDocuments({ _id: { $in: recommendations } })
    if (found !== recommendations.length) {
      throw new HttpError(404, "One or more recommendations not found", ErrorCode.RECOMMENDATION_NOT_FOUND)
    }
    await Recommendation.updateMany(
      { _id: { $in: recommendations } },
      { $addToSet: { categories: category._id } }
    )
  }

  category.name = name || category.name
  category.recommendations = recommendations || category.recommendations
  await category.save()

  res.json({ message: "Category updated successfully", data: category })
})

export const deleteCategory = asyncHandler(async (req, res) => {
  const category = await Category.findById(req.params.id)
  if (!category) {
    throw new HttpError(404, "Category not found", ErrorCode.CATEGORY_NOT_FOUND)
  }

  if (category.recommendations.length) {
    await Recommendation.deleteMany({ _id: { $in: category.recommendations } })
  }
  await category.deleteOne()

  res.json({ message: "Category and related recommendations deleted successfully" })
})
