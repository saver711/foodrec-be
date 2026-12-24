import { ErrorCode } from "@models/api/error-code.enum"
import Location from "@models/location.model"
import { LocationsCriteria } from "@models/locations/locations-criteria.enum"
import Recommendation from "@models/recommendation.model"
import Restaurant from "@models/restaurant.model"
import { asyncHandler } from "@utils/async-handler.util"
import { HttpError } from "@utils/http-error.util"
import { getPagination, sortDirection, splitList } from "@utils/request.util"
import { replaceImage, uploadFileToS3 } from "@utils/s3.util"
import { PipelineStage } from "mongoose"

const populateStages = (populate: unknown): PipelineStage[] =>
  populate
    ? splitList(populate).map(field => ({
        $lookup: {
          from: field,
          localField: field === "recommendations" ? "recommendations" : "locations",
          foreignField: "_id",
          as: field
        }
      }))
    : []

export const createRestaurant = asyncHandler(async (req, res) => {
  const { name, locations } = req.body
  if (typeof name !== "string" || !name.trim()) {
    throw new HttpError(400, "Restaurant name is required", ErrorCode.NAME_IS_REQUIRED)
  }
  if (!Array.isArray(locations) || !locations.length) {
    throw new HttpError(
      400,
      "At least one location is required to create a restaurant",
      ErrorCode.AT_LEAST_ONE_LOCATION_REQUIRED
    )
  }
  if (await Restaurant.exists({ name })) {
    throw new HttpError(400, "Restaurant with this name already exists", ErrorCode.RESTAURANT_ALREADY_EXISTS)
  }

  const restaurant = new Restaurant({
    name,
    logo: req.file ? await uploadFileToS3(req.file, "restaurants") : ""
  })
  const savedLocations = await Location.insertMany(
    locations.map(location => ({ ...location, restaurant: restaurant._id }))
  )
  restaurant.locations = savedLocations.map(location => location._id)
  await restaurant.save()

  res.status(201).json({ message: "Restaurant created successfully", data: restaurant })
})

export const getAllRestaurants = asyncHandler(async (req, res) => {
  const { sortBy, sortOrder = "asc", lat, long, populate, name, _id } = req.query
  const { page, perPage, skip } = getPagination(req.query)
  const direction = sortDirection(sortOrder)

  const filter = name ? { name: { $regex: name, $options: "i" } } : {}
  const matchStages: PipelineStage[] = []
  if (_id) {
    // Matches part of an id, so the id is compared as a string.
    matchStages.push(
      { $addFields: { _idStr: { $toString: "$_id" } } },
      { $match: { ...filter, _idStr: { $regex: _id, $options: "i" } } }
    )
  } else if (name) {
    matchStages.push({ $match: filter })
  }

  let restaurants: unknown[]
  let total: number
  if (sortBy === "nearest" && lat && long) {
    restaurants = await Location.aggregate([
      {
        $geoNear: {
          near: { type: "Point", coordinates: [Number(long), Number(lat)] },
          distanceField: "distance",
          spherical: true
        }
      },
      ...matchStages,
      { $lookup: { from: "restaurants", localField: "restaurant", foreignField: "_id", as: "restaurant" } },
      { $unwind: "$restaurant" },
      {
        $group: {
          _id: "$restaurant._id",
          name: { $first: "$restaurant.name" },
          logo: { $first: "$restaurant.logo" },
          distance: { $first: "$distance" },
          recommendations: { $first: "$restaurant.recommendations" },
          locations: { $first: "$restaurant.locations" }
        }
      },
      { $sort: { distance: direction } },
      { $skip: skip },
      { $limit: perPage },
      ...populateStages(populate)
    ])
    total = restaurants.length
  } else {
    const pipeline: PipelineStage[] = [...matchStages]
    if (sortBy === "recommendations") {
      pipeline.push(
        {
          $project: {
            recommendationsCount: { $size: "$recommendations" },
            name: 1,
            logo: 1,
            recommendations: 1,
            locations: 1
          }
        },
        { $sort: { recommendationsCount: direction } }
      )
    } else if (sortBy) {
      pipeline.push({ $sort: { [String(sortBy)]: direction } })
    }
    pipeline.push({ $skip: skip }, { $limit: perPage }, ...populateStages(populate))
    ;[restaurants, total] = await Promise.all([Restaurant.aggregate(pipeline), Restaurant.countDocuments(filter)])
  }

  res.json({
    data: restaurants,
    pagination: { total, currentPage: page, pageSize: perPage },
    message: "Restaurants fetched successfully"
  })
})

export const getRestaurantById = asyncHandler(async (req, res) => {
  const query = Restaurant.findById(req.params.id)
  if (req.query.populate) query.populate(splitList(req.query.populate))
  const restaurant = await query
  if (!restaurant) {
    throw new HttpError(404, "Restaurant not found", ErrorCode.RESTAURANT_NOT_FOUND)
  }
  res.json({ data: restaurant, message: "Restaurant fetched successfully" })
})

export const getRestaurantsByIds = asyncHandler(async (req, res) => {
  const { restaurantsIds } = req.body
  if (!restaurantsIds || typeof restaurantsIds !== "string") {
    throw new HttpError(400, "Invalid or missing restaurant IDs", ErrorCode.MISSING_DATA)
  }

  const query = Restaurant.find({ _id: { $in: splitList(restaurantsIds) } }).lean()
  if (req.query.populate) query.populate(splitList(req.query.populate))
  const restaurants = await query
  if (!restaurants.length) {
    throw new HttpError(404, "Restaurant not found", ErrorCode.RESTAURANT_NOT_FOUND)
  }

  res.json({ data: restaurants, message: "Restaurant fetched successfully" })
})

export const updateRestaurant = asyncHandler(async (req, res) => {
  const { name, recommendations, locations } = req.body
  if (name && (typeof name !== "string" || !name.trim())) {
    throw new HttpError(400, "Restaurant name must be a non-empty string", ErrorCode.NAME_IS_REQUIRED)
  }
  if (locations && (!Array.isArray(locations) || !locations.length)) {
    throw new HttpError(400, "At least one location is required", ErrorCode.AT_LEAST_ONE_LOCATION_REQUIRED)
  }

  const restaurant = await Restaurant.findById(req.params.id)
  if (!restaurant) {
    throw new HttpError(404, "Restaurant not found", ErrorCode.RESTAURANT_NOT_FOUND)
  }

  if (name) restaurant.name = name
  if (locations) {
    await Location.deleteMany({ _id: { $in: restaurant.locations } })
    const savedLocations = await Location.insertMany(
      locations.map((location: object) => ({ ...location, restaurant: restaurant._id }))
    )
    const servedEverywhere = await Recommendation.find({
      restaurant: restaurant._id,
      locationsCriteria: LocationsCriteria.ALL_LOCATIONS
    }).distinct("_id")
    await Location.updateMany(
      { restaurant: restaurant._id },
      { $addToSet: { recommendations: { $each: servedEverywhere } } }
    )
    restaurant.locations = savedLocations.map(location => location._id)
  }

  if (recommendations?.length) {
    const conflicting = await Recommendation.find({
      _id: { $in: recommendations },
      restaurant: { $ne: restaurant._id }
    })
    if (conflicting.length) {
      throw new HttpError(
        400,
        "One or many recommendations belong to another restaurant",
        ErrorCode.ONE_OR_MANY_RECOMMENDATION_BELONG_TO_ANOTHER_RESTAURANT,
        { conflictingRecommendations: conflicting.map(recommendation => recommendation.mealName) }
      )
    }
    await Recommendation.updateMany({ _id: { $in: recommendations } }, { $set: { restaurant: restaurant._id } })
  }

  restaurant.logo = await replaceImage(req.file, restaurant.logo, "restaurants")
  await restaurant.save()

  res.json({ message: "Restaurant updated successfully", data: restaurant })
})

export const deleteRestaurant = asyncHandler(async (req, res) => {
  const restaurant = await Restaurant.findByIdAndDelete(req.params.id)
  if (!restaurant) {
    throw new HttpError(404, "Restaurant not found", ErrorCode.RESTAURANT_NOT_FOUND)
  }
  res.json({ message: "Restaurant and related recommendations and locations deleted successfully" })
})

export const deleteMultiRestaurants = asyncHandler(async (req, res) => {
  const { restaurantIds } = req.body
  if (!Array.isArray(restaurantIds) || !restaurantIds.length) {
    throw new HttpError(400, "Invalid or empty restaurantIds provided", ErrorCode.DATA_SHOULD_BE_MULTIPLE)
  }

  const filter = { _id: { $in: restaurantIds } }
  const deletedCount = await Restaurant.countDocuments(filter)
  if (!deletedCount) {
    throw new HttpError(404, "No restaurants found for the provided IDs", ErrorCode.RESTAURANT_NOT_FOUND)
  }
  await Restaurant.deleteMany(filter)

  res.json({ message: "Restaurants and related data deleted successfully", deletedCount })
})
