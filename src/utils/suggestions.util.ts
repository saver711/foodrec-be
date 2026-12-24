import Dish from "@models/dish.model"
import Location from "@models/location.model"
import Recommendation from "@models/recommendation.model"
import Restaurant from "@models/restaurant.model"
import { Types } from "mongoose"
import { NameMatcher } from "./name-match.util"
import { buildMealSearchFilter, startsWord } from "./search.util"

const SUGGESTIONS_LIMIT = 8

type Point = { type: "Point"; coordinates: [longitude: number, latitude: number] }
type Named = { _id: Types.ObjectId; name: string; aliases?: string[] }
type Reach = { _id: Types.ObjectId; locationsCount: number; nearestDistance: number }

const reachFields = { locationsCount: { $sum: 1 }, nearestDistance: { $min: "$distance" } }

const findMatches = <T extends Named>(items: T[], matchNames: NameMatcher) =>
  items.flatMap(item => {
    const rank = matchNames([item.name, ...(item.aliases ?? [])])
    return rank === null ? [] : [{ item, rank }]
  })

const rankByReach = <T extends Named>(matches: { item: T; rank: number }[], reaches: Reach[]) => {
  const reachById = new Map(reaches.map(reach => [String(reach._id), reach]))
  return matches
    .flatMap(({ item, rank }) => {
      const reach = reachById.get(String(item._id))
      return reach ? [{ rank, suggestion: { ...item, ...reach } }] : []
    })
    .sort((a, b) => a.rank - b.rank || a.suggestion.nearestDistance - b.suggestion.nearestDistance)
    .slice(0, SUGGESTIONS_LIMIT)
    .map(({ suggestion }) => suggestion)
}

export const suggestDishes = async (matchNames: NameMatcher, near: Point) => {
  const matches = findMatches(await Dish.find().select("name aliases").lean<Named[]>(), matchNames)
  if (!matches.length) return []
  const dishIds = matches.map(({ item }) => item._id)
  const mealIds = await Recommendation.find({ dishes: { $in: dishIds } }).distinct("_id")
  const reaches = await Location.aggregate<Reach>([
    { $geoNear: { near, distanceField: "distance", query: { recommendations: { $in: mealIds } } } },
    { $lookup: { from: "recommendations", localField: "recommendations", foreignField: "_id", as: "meals" } },
    { $unwind: "$meals" },
    { $unwind: "$meals.dishes" },
    { $match: { "meals.dishes": { $in: dishIds } } },
    { $group: { _id: { dish: "$meals.dishes", location: "$_id" }, distance: { $first: "$distance" } } },
    { $group: { _id: "$_id.dish", ...reachFields } }
  ])
  return rankByReach(matches, reaches).map(({ aliases, ...dish }) => dish)
}

export const suggestRestaurants = async (matchNames: NameMatcher, near: Point) => {
  const matches = findMatches(await Restaurant.find().select("name logo").lean<Named[]>(), matchNames)
  if (!matches.length) return []
  const reaches = await Location.aggregate<Reach>([
    {
      $geoNear: {
        near,
        distanceField: "distance",
        query: { restaurant: { $in: matches.map(({ item }) => item._id) } }
      }
    },
    { $group: { _id: "$restaurant", ...reachFields } }
  ])
  return rankByReach(matches, reaches)
}

export const suggestMeals = async (text: string, near: Point) => {
  const mealIds = await Recommendation.find(await buildMealSearchFilter(startsWord(text))).distinct("_id")
  const [meals] = await Location.aggregate<Omit<Reach, "_id">>([
    { $geoNear: { near, distanceField: "distance", query: { recommendations: { $in: mealIds } } } },
    { $group: { _id: null, ...reachFields } },
    { $project: { _id: 0 } }
  ])
  return meals ?? null
}
