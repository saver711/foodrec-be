import Location from "@models/location.model"
import { asyncHandler } from "@utils/async-handler.util"
import { HttpError } from "@utils/http-error.util"
import { getPagination, sortDirection, splitList } from "@utils/request.util"
import { PipelineStage, PopulateOptions } from "mongoose"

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
