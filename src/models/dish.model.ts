import mongoose, { Document, Schema } from "mongoose"

export interface IDish extends Document {
  name: string
  aliases: string[]
}

const DishSchema = new Schema<IDish>({
  name: { type: String, required: true, unique: true, trim: true },
  aliases: [{ type: String, trim: true }]
})

export default mongoose.model<IDish>("Dish", DishSchema)
