import mongoose, { Document, Schema } from "mongoose"
import { UserRole } from "./user-role.enum"

export interface IAppUser extends Document {
  name: string
  image?: string
  email?: string
  phone?: string
  googleId?: string
  password?: string
  otp?: string
  isVerified: boolean
  following: mongoose.Types.ObjectId[]
  favorites: mongoose.Types.ObjectId[]
  role: UserRole.APP_USER
}

const AppUserSchema = new Schema<IAppUser>(
  {
    name: { type: String, required: true },
    image: { type: String },
    email: { type: String, unique: true, sparse: true },
    phone: { type: String, unique: true, sparse: true },
    googleId: { type: String, unique: true, sparse: true },
    password: { type: String },
    otp: { type: String },
    isVerified: { type: Boolean, default: false },
    following: [{ type: Schema.Types.ObjectId, ref: "Blogger" }],
    favorites: [{ type: Schema.Types.ObjectId, ref: "Recommendation" }],
    role: { type: String, default: UserRole.APP_USER }
  },
  {
    toJSON: {
      transform: (_doc, user) => {
        delete user.password
        delete user.otp
        return user
      }
    }
  }
)

AppUserSchema.index({ favorites: 1 })

export default mongoose.model<IAppUser>("AppUser", AppUserSchema)
