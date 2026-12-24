import { ErrorCode } from "@models/api/error-code.enum"
import Blogger from "@models/blogger.model"
import Category from "@models/category.model"
import Dish from "@models/dish.model"
import Location from "@models/location.model"
import { LocationsCriteria } from "@models/locations/locations-criteria.enum"
import Recommendation from "@models/recommendation.model"
import Restaurant from "@models/restaurant.model"
import { asyncHandler } from "@utils/async-handler.util"
import { HttpError } from "@utils/http-error.util"
import { getPagination, splitList } from "@utils/request.util"
import { replaceImages, uploadFilesToS3 } from "@utils/s3.util"
import { Types } from "mongoose"
import { MAX_RATING, MIN_RATING } from "src/consts/min-max-rating"

// Multipart forms send repeated fields as arrays, so the rating arrives as ["8"].
const firstValue = (value: unknown) => (Array.isArray(value) ? value[0] : value)

const requireDishes = async (dishesIds: string | string[]) => {
  const ids = [...new Set([dishesIds].flat().filter(Boolean))]
  if ((await Dish.countDocuments({ _id: { $in: ids } })) !== ids.length) {
    throw new HttpError(404, "One or more dishes not found", ErrorCode.DISH_NOT_FOUND)
  }
  return ids
}

const requireSpecificLocations = async (
  locationsCriteria: LocationsCriteria,
  locations: unknown,
  restaurantId: string
): Promise<Types.ObjectId[]> => {
  if (!Object.values(LocationsCriteria).includes(locationsCriteria)) {
    throw new HttpError(400, "locationsCriteria is required", ErrorCode.LOCATIONS_REQUIRED)
  }
  if (locationsCriteria === LocationsCriteria.ALL_LOCATIONS) return []
  if (!Array.isArray(locations) || !locations.length) {
    throw new HttpError(400, "Must provide a non-empty array of location IDs", ErrorCode.LOCATIONS_REQUIRED)
  }
  const locationIds = locations.map((id: string) => new Types.ObjectId(id))
  const found = await Location.countDocuments({ _id: { $in: locationIds }, restaurant: restaurantId })
  if (found !== locationIds.length) {
    throw new HttpError(
      404,
      "One or more provided locations not found or don't belong to the specified restaurant",
      ErrorCode.INVALID_LOCATIONS
    )
  }
  return locationIds
}

const servingLocationsFilter = (
  locationsCriteria: LocationsCriteria,
  locationIds: Types.ObjectId[],
  restaurantId: string
) => (locationsCriteria === LocationsCriteria.ALL_LOCATIONS ? { restaurant: restaurantId } : { _id: { $in: locationIds } })

export const createRecommendation = asyncHandler(async (req, res) => {
  const {
    locationsCriteria,
    locations,
    mealName,
    mealDescription,
    quote,
    url,
    rating,
    date,
    bloggerId,
    categoriesIds,
    dishesIds = [],
    restaurantId
  } = req.body
  const files = (req.files as Express.Multer.File[] | undefined) ?? []

  const ratingValue = firstValue(rating)
  if ((ratingValue && ratingValue < MIN_RATING) || ratingValue > MAX_RATING) {
    throw new HttpError(400, `Rating must be between ${MIN_RATING} and ${MAX_RATING}`, ErrorCode.INVALID_RATING)
  }
  if (!date) {
    throw new HttpError(400, "Date is required", ErrorCode.INVALID_DATE)
  }
  if (!categoriesIds) {
    throw new HttpError(404, "Specify Categories", ErrorCode.CATEGORIES_REQUIRED)
  }
  if (!(await Blogger.exists({ _id: bloggerId }))) {
    throw new HttpError(404, "Blogger not found", ErrorCode.BLOGGER_NOT_FOUND)
  }
  if (!(await Restaurant.exists({ _id: restaurantId }))) {
    throw new HttpError(404, "Restaurant not found", ErrorCode.RESTAURANT_NOT_FOUND)
  }

  const locationIds = await requireSpecificLocations(locationsCriteria, locations, restaurantId)

  if (await Recommendation.exists({ restaurant: restaurantId, blogger: bloggerId, mealName })) {
    throw new HttpError(
      400,
      "A recommendation for this meal by this blogger already exists",
      ErrorCode.RECOMMENDATION_ALREADY_EXISTS
    )
  }
  if ((await Category.countDocuments({ _id: { $in: categoriesIds } })) !== categoriesIds.length) {
    throw new HttpError(404, "One or more categories not found", ErrorCode.CATEGORY_NOT_FOUND)
  }

  const dishes = await requireDishes(dishesIds)

  const recommendation = await Recommendation.create({
    blogger: bloggerId,
    quote,
    rating: ratingValue,
    date,
    url,
    mealName,
    mealDescription,
    mealImages: await uploadFilesToS3(files, "recommendations"),
    restaurant: restaurantId,
    categories: categoriesIds,
    dishes,
    locationsCriteria,
    locations: locationIds
  })

  const link = { $push: { recommendations: recommendation._id } }
  await Promise.all([
    Restaurant.updateOne({ _id: restaurantId }, link),
    Blogger.updateOne({ _id: bloggerId }, link),
    Category.updateMany({ _id: { $in: categoriesIds } }, link),
    Location.updateMany(servingLocationsFilter(locationsCriteria, locationIds, restaurantId), link)
  ])

  res.status(201).json({ message: "Recommendation created successfully", data: recommendation })
})

export const getAllRecommendations = asyncHandler(async (req, res) => {
  const { sortBy, sortOrder, lat, long, populate, _id, mealName, rating, date, restaurantsIds, bloggersIds, categories } =
    req.query as Record<string, string | undefined>
  const { page, perPage, skip } = getPagination(req.query)

  const filter: Record<string, unknown> = {}
  if (rating) {
    const [min, max] = rating.split(":").map(Number)
    if (min < MIN_RATING || max > MAX_RATING || min > max) {
      throw new HttpError(
        400,
        `Invalid rating: rating should be in the format min:max with min >= ${MIN_RATING} and max <= ${MAX_RATING}`,
        ErrorCode.INVALID_RATING
      )
    }
    if (min !== MIN_RATING || max !== MAX_RATING) filter.rating = { $gte: min, $lte: max }
  }
  if (date) {
    const [start, end] = date.split(":").map(value => new Date(value))
    if (start > end || end > new Date()) {
      throw new HttpError(
        400,
        "Invalid date: date should be in the format start:end with start <= end and end <= today",
        ErrorCode.INVALID_DATE
      )
    }
    filter.date = { $gte: start, $lte: end }
  }
  if (_id) filter._id = _id
  if (mealName) filter.mealName = { $regex: mealName, $options: "i" }
  if (restaurantsIds) filter.restaurant = { $in: splitList(restaurantsIds) }
  if (bloggersIds) filter.blogger = { $in: splitList(bloggersIds) }
  if (categories) {
    const categoryIds = await Category.find({ name: { $in: splitList(categories) } }).distinct("_id")
    filter.categories = { $in: categoryIds }
  }

  let recommendations: unknown[]
  let total: number
  if (sortBy === "nearest" && lat && long) {
    recommendations = await Location.aggregate([
      {
        $geoNear: {
          near: { type: "Point", coordinates: [Number(long), Number(lat)] },
          distanceField: "distance",
          spherical: true
        }
      },
      { $lookup: { from: "restaurants", localField: "restaurant", foreignField: "_id", as: "restaurant" } },
      { $unwind: "$restaurant" },
      {
        $lookup: {
          from: "recommendations",
          localField: "recommendations",
          foreignField: "_id",
          pipeline: [{ $match: filter }],
          as: "recommendations"
        }
      },
      { $unwind: "$recommendations" },
      {
        $project: {
          distance: 1,
          _id: "$recommendations._id",
          quote: "$recommendations.quote",
          rating: "$recommendations.rating",
          date: "$recommendations.date",
          url: "$recommendations.url",
          mealName: "$recommendations.mealName",
          mealDescription: "$recommendations.mealDescription",
          mealImages: "$recommendations.mealImages",
          "restaurant._id": 1,
          "restaurant.name": 1,
          "restaurant.logo": 1
        }
      },
      { $sort: { distance: 1 } },
      { $skip: skip },
      { $limit: perPage }
    ])
    total = recommendations.length
  } else {
    const query = Recommendation.find(filter).skip(skip).limit(perPage)
    if (sortBy) query.sort({ [sortBy]: sortOrder === "asc" ? "asc" : "desc" })
    if (populate) query.populate(splitList(populate))
    ;[recommendations, total] = await Promise.all([query, Recommendation.countDocuments(filter)])
  }

  res.json({
    data: recommendations,
    pagination: { totalElements: total, pages: Math.ceil(total / perPage), currentPage: page, pageSize: perPage },
    message: "Recommendations fetched successfully"
  })
})

export const getRecommendationById = asyncHandler(async (req, res) => {
  const query = Recommendation.findById(req.params.id)
  if (req.query.populate) query.populate(splitList(req.query.populate))
  const recommendation = await query
  if (!recommendation) {
    throw new HttpError(404, "Recommendation not found", ErrorCode.RECOMMENDATION_NOT_FOUND)
  }
  res.json({ data: recommendation, message: "Recommendation fetched successfully" })
})

export const updateRecommendation = asyncHandler(async (req, res) => {
  const {
    bloggerId,
    quote,
    rating,
    date,
    url,
    mealName,
    mealDescription,
    categoriesIds,
    dishesIds,
    restaurantId,
    locations
  } = req.body
  const files = (req.files as Express.Multer.File[] | undefined) ?? []

  const recommendation = await Recommendation.findById(req.params.id)
  if (!recommendation) {
    throw new HttpError(404, "Recommendation not found", ErrorCode.RECOMMENDATION_NOT_FOUND)
  }
  if (
    await Recommendation.exists({
      _id: { $ne: recommendation._id },
      restaurant: restaurantId,
      blogger: bloggerId,
      mealName
    })
  ) {
    throw new HttpError(
      400,
      "A recommendation for this meal by this blogger already exists",
      ErrorCode.RECOMMENDATION_ALREADY_EXISTS
    )
  }
  const locationsCriteria = req.body.locationsCriteria || recommendation.locationsCriteria
  const changesLocations =
    req.body.locationsCriteria || locations || String(recommendation.restaurant) !== String(restaurantId)
  const locationIds = changesLocations
    ? await requireSpecificLocations(locationsCriteria, locations, restaurantId)
    : recommendation.locations

  const ratingValue = firstValue(rating)
  recommendation.set({
    blogger: bloggerId,
    quote,
    rating: ratingValue == null ? undefined : Number(ratingValue),
    date,
    url,
    mealName,
    mealDescription,
    categories: categoriesIds.map((id: string) => new Types.ObjectId(id)),
    restaurant: new Types.ObjectId(restaurantId),
    ...(dishesIds !== undefined && { dishes: await requireDishes(dishesIds) }),
    locationsCriteria,
    locations: locationIds,
    mealImages: await replaceImages(files, recommendation.mealImages, "recommendations")
  })
  await recommendation.save()

  if (changesLocations) {
    const linked = { recommendations: recommendation._id }
    await Location.updateMany(linked, { $pull: linked })
    await Location.updateMany(servingLocationsFilter(locationsCriteria, locationIds, restaurantId), { $push: linked })
  }

  res.json({ data: recommendation, message: "Recommendation updated successfully" })
})

export const deleteRecommendation = asyncHandler(async (req, res) => {
  const recommendation = await Recommendation.findByIdAndDelete(req.params.recommendationId)
  if (!recommendation) {
    throw new HttpError(404, "Recommendation not found", ErrorCode.RECOMMENDATION_NOT_FOUND)
  }
  res.json({ message: "Recommendation deleted successfully" })
})

export const deleteMultiRecommendations = asyncHandler(async (req, res) => {
  const { recommendationIds } = req.body
  if (!Array.isArray(recommendationIds) || !recommendationIds.length) {
    throw new HttpError(400, "Invalid or empty recommendationIds provided", ErrorCode.DATA_SHOULD_BE_MULTIPLE)
  }

  const filter = { _id: { $in: recommendationIds } }
  const deletedCount = await Recommendation.countDocuments(filter)
  if (!deletedCount) {
    throw new HttpError(404, "No recommendations found for the provided IDs", ErrorCode.RECOMMENDATION_NOT_FOUND)
  }
  await Recommendation.deleteMany(filter)

  res.json({ message: "Recommendations deleted successfully", deletedCount })
})
