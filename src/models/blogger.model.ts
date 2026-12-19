import { deleteFileFromS3 } from "@utils/s3.util"
import mongoose, { Document, Schema } from "mongoose"
import Recommendation from "./recommendation.model"

export interface IBlogger extends Document {
  name: string
  bio: string
  image: string
  socialLinks: { platform: string; url: string }[]
  recommendations: mongoose.Types.ObjectId[]
  followers: mongoose.Types.ObjectId[]
}

const BloggerSchema = new Schema<IBlogger>({
  name: { type: String, required: true, unique: true },
  bio: { type: String, required: true },
  image: { type: String },
  socialLinks: [{ platform: { type: String }, url: { type: String } }],
  recommendations: [{ type: Schema.Types.ObjectId, ref: "Recommendation" }],
  followers: [{ type: Schema.Types.ObjectId, ref: "AppUser" }]
})

BloggerSchema.post("findOneAndDelete", async function (blogger: IBlogger | null) {
  if (!blogger) return
  try {
    if (blogger.image) await deleteFileFromS3(blogger.image, "bloggers")
    await Recommendation.deleteMany({ _id: { $in: blogger.recommendations } })
  } catch (error) {
    console.error("Error cleaning up deleted blogger:", error)
  }
})

export default mongoose.model<IBlogger>("Blogger", BloggerSchema)
