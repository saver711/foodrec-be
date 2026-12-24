import { deleteFilesFromS3 } from "@utils/s3.util"
import mongoose, { Document, Schema } from "mongoose"
import Blogger from "./blogger.model"
import Category from "./category.model"
import Location from "./location.model"
import { LocationsCriteria } from "./locations/locations-criteria.enum"
import Restaurant from "./restaurant.model"

export interface IRecommendation extends Document {
  quote: string
  rating?: number
  date: Date
  url: string
  mealName: string
  mealDescription: string
  mealImages: string[]
  restaurant: mongoose.Types.ObjectId
  categories: mongoose.Types.ObjectId[]
  dishes: mongoose.Types.ObjectId[]
  blogger: mongoose.Types.ObjectId
  locationsCriteria: LocationsCriteria
  locations: mongoose.Types.ObjectId[]
}

const RecommendationSchema = new Schema<IRecommendation>({
  quote: { type: String, required: true },
  rating: { type: Number, default: null },
  blogger: { type: Schema.Types.ObjectId, ref: "Blogger", required: true },
  restaurant: { type: Schema.Types.ObjectId, ref: "Restaurant", required: true },
  mealName: { type: String, required: true },
  mealDescription: { type: String },
  mealImages: [{ type: String, default: [] }],
  categories: [{ type: Schema.Types.ObjectId, ref: "Category", required: true }],
  dishes: [{ type: Schema.Types.ObjectId, ref: "Dish" }],
  locationsCriteria: {
    type: String,
    enum: Object.values(LocationsCriteria),
    required: true
  },
  locations: [{ type: Schema.Types.ObjectId, ref: "Location" }],
  date: { type: Date, default: Date.now },
  url: { type: String, required: true }
})

const cleanUp = async (recommendations: IRecommendation[]) => {
  if (!recommendations.length) return
  try {
    const ids = recommendations.map(recommendation => recommendation._id)
    const linked = { recommendations: { $in: ids } }
    const unlink = { $pull: linked }
    await Promise.all([
      Blogger.updateMany(linked, unlink),
      Restaurant.updateMany(linked, unlink),
      Location.updateMany(linked, unlink),
      Category.updateMany(linked, unlink)
    ])
    await deleteFilesFromS3(
      recommendations.flatMap(recommendation => recommendation.mealImages),
      "recommendations"
    )
  } catch (error) {
    console.error("Error cleaning up deleted recommendations:", error)
  }
}

const pendingDeletes = new WeakMap<object, IRecommendation[]>()

RecommendationSchema.pre("deleteMany", async function () {
  pendingDeletes.set(this, await this.model.find(this.getFilter()))
})

RecommendationSchema.post("deleteMany", async function () {
  await cleanUp(pendingDeletes.get(this) ?? [])
})

RecommendationSchema.post("findOneAndDelete", async function (recommendation: IRecommendation | null) {
  if (recommendation) await cleanUp([recommendation])
})

export default mongoose.model<IRecommendation>("Recommendation", RecommendationSchema)
