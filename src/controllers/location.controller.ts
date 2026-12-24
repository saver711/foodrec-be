import { ErrorCode } from "@models/api/error-code.enum"
import Location from "@models/location.model"
import Recommendation from "@models/recommendation.model"
import { asyncHandler } from "@utils/async-handler.util"
import { HttpError } from "@utils/http-error.util"
import {
  getCappedPagination,
  getCoordinates,
  getPagination,
  getSearchText,
  sortDirection,
  splitList
} from "@utils/request.util"
import { buildMealSearchFilter, startsWord } from "@utils/search.util"
import { isValidObjectId, PipelineStage, PopulateOptions, Types } from "mongoose"

const COLLECTION_BY_FIELD: Record<string, string> = { restaurant: "restaurants" }

export const getAllLocations = asyncHandler(async (req, res) => {
  const { sortBy, sortOrder = "asc", populate, name, _id, restaurantId } = req.query
  const { page, perPage, skip } = getPagination(req.query)

  const filter: Record<string, unknown> = {}
  if (name) filter.name = { $regex: name, $options: "i" }
  if (restaurantId) filter.restaurant = restaurantId

  let locations: unknown[]
  let total: number
  if (_id) {
    // Matches part of an id, so the id is compared as a string inside an aggregation.
    const matchStages: PipelineStage[] = [
      { $addFields: { _idStr: { $toString: "$_id" } } },
      { $match: { ...filter, _idStr: { $regex: _id, $options: "i" } } }
    ]
    const pipeline: PipelineStage[] = [...matchStages]
    if (sortBy) pipeline.push({ $sort: { [String(sortBy)]: sortDirection(sortOrder) } })
    pipeline.push({ $skip: skip }, { $limit: perPage })
    if (populate) {
      for (const field of splitList(populate)) {
        pipeline.push({
          $lookup: { from: COLLECTION_BY_FIELD[field] ?? field, localField: field, foreignField: "_id", as: field }
        })
        if (field === "restaurant") {
          pipeline.push({ $unwind: { path: "$restaurant", preserveNullAndEmptyArrays: true } })
        }
      }
    }
    pipeline.push({ $project: { _idStr: 0 } })

    const [found, [counted]] = await Promise.all([
      Location.aggregate(pipeline),
      Location.aggregate([...matchStages, { $count: "total" }])
    ])
    locations = found
    total = counted?.total ?? 0
  } else {
    const query = Location.find(filter).skip(skip).limit(perPage)
    if (sortBy) query.sort({ [String(sortBy)]: sortDirection(sortOrder) })
    if (populate) query.populate(splitList(populate))
    ;[locations, total] = await Promise.all([query, Location.countDocuments(filter)])
  }

  res.json({
    data: locations,
    pagination: { total, currentPage: page, pageSize: perPage, totalPages: Math.ceil(total / perPage) },
    message: "Locations fetched successfully"
  })
})

export const getAllMapLocations = asyncHandler(async (req, res) => {
  const { minLat, minLng, maxLat, maxLng, populate = "restaurant" } = req.query
  if (!minLat || !minLng || !maxLat || !maxLng) {
    throw new HttpError(400, "Missing bounding box parameters (minLat, minLng, maxLat, maxLng)")
  }
  const { page, perPage, skip } = getPagination(req.query)

  const [west, south, east, north] = [minLng, minLat, maxLng, maxLat].map(value => Number.parseFloat(String(value)))
  const filter = {
    coordinates: {
      $geoWithin: {
        $geometry: {
          type: "Polygon",
          coordinates: [[[west, south], [east, south], [east, north], [west, north], [west, south]]]
        }
      }
    }
  }

  const populateOptions: PopulateOptions[] = []
  if (String(populate).includes("restaurant")) {
    populateOptions.push({ path: "restaurant", select: "name logo" })
  }
  if (String(populate).includes("recommendations")) {
    populateOptions.push({
      path: "recommendations",
      select: "quote rating mealName mealImages",
      populate: [
        { path: "restaurant", select: "name logo" },
        { path: "blogger", select: "name avatar" },
        { path: "categories", select: "name" }
      ]
    })
  }

  const [locations, total] = await Promise.all([
    Location.find(filter)
      .populate(populateOptions)
      .select("name address googleMapsUrl coordinates restaurant recommendations")
      .skip(skip)
      .limit(perPage)
      .lean(),
    Location.countDocuments(filter)
  ])

  res.json({
    data: locations,
    pagination: { total, currentPage: page, pageSize: perPage, totalPages: Math.ceil(total / perPage) },
    message: "Map locations fetched successfully"
  })
})

export const getNearestLocations = asyncHandler(async (req, res) => {
  const { dishId, restaurantId } = req.query
  const meal = getSearchText(req.query.meal)
  if (!meal && !dishId && !restaurantId) {
    throw new HttpError(400, "meal, dishId or restaurantId is required", ErrorCode.MISSING_DATA)
  }
  if (restaurantId && !(typeof restaurantId === "string" && isValidObjectId(restaurantId))) throw new HttpError(400, `Invalid restaurantId: ${restaurantId}`)
  const coordinates = getCoordinates(req.query)
  const { page, perPage, skip } = getCappedPagination(req.query)

  const filter: Record<string, unknown> = {}
  if (restaurantId) filter.restaurant = new Types.ObjectId(restaurantId as string)
  const mealFilter = {
    ...(meal && (await buildMealSearchFilter(startsWord(meal)))),
    ...(dishId && { dishes: String(dishId) })
  }
  if (meal || dishId) filter.recommendations = { $in: await Recommendation.find(mealFilter).distinct("_id") }

  const [nearest, total] = await Promise.all([
    Location.aggregate([
      {
        $geoNear: {
          near: { type: "Point", coordinates },
          distanceField: "distance",
          query: filter
        }
      },
      { $skip: skip },
      { $limit: perPage },
      { $project: { name: 1, address: 1, coordinates: 1, restaurant: 1, recommendations: 1, distance: 1 } }
    ]),
    Location.countDocuments(filter)
  ])
  const locations = await Location.populate(nearest, [
    { path: "restaurant", select: "name logo" },
    {
      path: "recommendations",
      match: mealFilter,
      select: "mealName mealImages rating",
      options: { sort: { rating: -1 } }
    }
  ])

  res.json({
    data: locations,
    pagination: { total, currentPage: page, pageSize: perPage, totalPages: Math.ceil(total / perPage) },
    message: "Nearest locations fetched successfully"
  })
})

export const getLocationById = asyncHandler(async (req, res) => {
  const location = await Location.findById(req.params.id).populate([
    { path: "restaurant", select: "name logo" },
    {
      path: "recommendations",
      select: "mealName mealImages rating blogger restaurant",
      options: { sort: { rating: -1 } },
      populate: [
        { path: "blogger", select: "name" },
        { path: "restaurant", select: "name" }
      ]
    }
  ])
  if (!location) throw new HttpError(404, "Location not found", ErrorCode.LOCATION_NOT_FOUND)
  res.json({ data: location, message: "Location fetched successfully" })
})

export const getLocationsByRestaurantId = asyncHandler(async (req, res) => {
  const { sortBy, sortOrder, name, populate } = req.query
  const { page, perPage, skip } = getPagination(req.query)

  const filter: Record<string, unknown> = { restaurant: req.params.restaurantId }
  if (name) filter.name = { $regex: name, $options: "i" }

  const query = Location.find(filter).skip(skip).limit(perPage)
  if (sortBy) query.sort({ [String(sortBy)]: sortDirection(sortOrder) })
  if (populate) query.populate(splitList(populate))
  const [locations, total] = await Promise.all([query, Location.countDocuments(filter)])

  res.json({
    data: locations,
    pagination: { totalElements: total, currentPage: page, pages: Math.ceil(total / perPage), pageSize: perPage },
    message: "Locations fetched successfully"
  })
})
