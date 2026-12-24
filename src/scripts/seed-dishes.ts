import "../config/env.config"

import Dish from "@models/dish.model"
import Recommendation from "@models/recommendation.model"
import connectDB from "@utils/db.util"
import mongoose from "mongoose"

const DISHES = [
  { name: "Koshary", aliases: ["koshari", "kushari", "كشري"], meals: ["Abou Tarek Koshary", "Koshary El Tahrir Large Bowl"] },
  { name: "Taameya", aliases: ["falafel", "ta'meya", "طعمية", "فلافل"], meals: ["Gad Taameya Sandwich", "Felfela Ful & Taameya Breakfast"] },
  { name: "Ful Medames", aliases: ["foul", "fool", "فول"], meals: ["Felfela Ful & Taameya Breakfast"] },
  { name: "Molokhia", aliases: ["mulukhiyah", "molokheya", "ملوخية"], meals: ["Felfela Molokhia with Rabbit"] },
  { name: "Hawawshi", aliases: ["حواوشي"], meals: ["Zooba Hawawshi"] },
  { name: "Kofta", aliases: ["kufta", "كفتة"], meals: ["Abou Shakra Mixed Grill"] },
  { name: "Kebab", aliases: ["kabab", "كباب"], meals: ["Abou Shakra Mixed Grill"] },
  { name: "Shish Tawook", aliases: ["shish taouk", "شيش طاووق"], meals: ["Abou Shakra Mixed Grill"] },
  { name: "Konafa", aliases: ["kunafa", "knafeh", "كنافة"], meals: ["El Abd Konafa with Cream"] },
  { name: "Basbousa", aliases: ["basboosa", "بسبوسة"], meals: ["El Abd Basbousa"] },
  { name: "Sayadeya", aliases: ["sayadieh", "صيادية"], meals: ["Kadoura Sayadeya Fish"] },
  { name: "Grilled Shrimp", aliases: ["prawns", "gambari", "جمبري"], meals: ["Kadoura Grilled Shrimp"] }
]

const seed = async () => {
  await connectDB()
  for (const { name, aliases, meals } of DISHES) {
    const dish = await Dish.findOneAndUpdate({ name }, { $setOnInsert: { aliases } }, { upsert: true, new: true })
    const { matchedCount } = await Recommendation.updateMany(
      { mealName: { $in: meals } },
      { $addToSet: { dishes: dish._id } }
    )
    console.log(`${name}: ${matchedCount} of ${meals.length} meals linked`)
  }
  await mongoose.disconnect()
}

seed()
