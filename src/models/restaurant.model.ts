import { deleteFileFromS3 } from "@utils/s3.util"
import mongoose, { Document, Schema } from "mongoose"
import Location from "./location.model"
import Recommendation from "./recommendation.model"

export interface IRestaurant extends Document {
  name: string
  logo: string
  recommendations: mongoose.Types.ObjectId[]
  locations: mongoose.Types.ObjectId[]
}

const RestaurantSchema = new Schema<IRestaurant>({
  name: { type: String, required: true },
  logo: { type: String },
  recommendations: [{ type: Schema.Types.ObjectId, ref: "Recommendation" }],
  locations: [{ type: Schema.Types.ObjectId, ref: "Location" }]
})

const cleanUp = async (restaurants: IRestaurant[]) => {
  try {
    for (const restaurant of restaurants) {
      if (restaurant.logo) await deleteFileFromS3(restaurant.logo, "restaurants")
      await Location.deleteMany({ restaurant: restaurant._id })
      await Recommendation.deleteMany({ restaurant: restaurant._id })
    }
  } catch (error) {
    console.error("Error cleaning up deleted restaurants:", error)
  }
}

const pendingDeletes = new WeakMap<object, IRestaurant[]>()

RestaurantSchema.pre("deleteMany", async function () {
  pendingDeletes.set(this, await this.model.find(this.getFilter()))
})

RestaurantSchema.post("deleteMany", async function () {
  await cleanUp(pendingDeletes.get(this) ?? [])
})

RestaurantSchema.post("findOneAndDelete", async function (restaurant: IRestaurant | null) {
  if (restaurant) await cleanUp([restaurant])
})

export default mongoose.model<IRestaurant>("Restaurant", RestaurantSchema)
