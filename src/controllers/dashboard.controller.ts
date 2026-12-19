import Blogger from "@models/blogger.model"
import Category from "@models/category.model"
import Recommendation from "@models/recommendation.model"
import Restaurant from "@models/restaurant.model"
import { asyncHandler } from "@utils/async-handler.util"
import { Model } from "mongoose"

const rankByCount = <T>(
  model: Model<T>,
  countedField: string,
  limit?: number
): Promise<{ name: string; count: number }[]> =>
  model.aggregate([
    { $project: { name: 1, count: { $size: `$${countedField}` } } },
    { $match: { count: { $gt: 0 } } },
    { $sort: { count: -1 } },
    ...(limit ? [{ $limit: limit }] : [])
  ])

export const getDashboardStats = asyncHandler(async (req, res) => {
  const [categories, bloggersByRecommendations, restaurants, recommendationsOverTime, bloggersByFollowers] =
    await Promise.all([
      rankByCount(Category, "recommendations"),
      rankByCount(Blogger, "recommendations", 10),
      rankByCount(Restaurant, "recommendations", 10),
      Recommendation.aggregate([
        { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$date" } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
        { $project: { date: "$_id", count: 1, _id: 0 } }
      ]),
      rankByCount(Blogger, "followers", 10)
    ])

  res.json({
    data: {
      categoriesByRecommendations: categories.map(({ name, count }) => ({ category: name, count })),
      topBloggersByRecommendations: bloggersByRecommendations.map(({ name, count }) => ({ blogger: name, count })),
      topRestaurantsByRecommendations: restaurants.map(({ name, count }) => ({ restaurant: name, count })),
      recommendationsOverTime,
      topBloggersByFollowers: bloggersByFollowers.map(({ name, count }) => ({ blogger: name, count }))
    },
    message: "Dashboard stats fetched successfully"
  })
})
