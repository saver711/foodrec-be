import mongoose, { Document, Schema } from "mongoose"
import { DashboardUserRole, UserRole } from "./user-role.enum"
import { UserType } from "./user-type.enum"

export interface IRefreshToken extends Document {
  userId: mongoose.Types.ObjectId
  token: string
  expiryDate: Date
  userType: UserType
  role: UserRole | DashboardUserRole
}

const RefreshTokenSchema = new Schema<IRefreshToken>({
  userId: { type: Schema.Types.ObjectId, required: true, refPath: "userType" },
  token: { type: String, required: true },
  expiryDate: { type: Date, required: true },
  userType: { type: String, required: true, enum: Object.values(UserType) },
  role: { type: String, required: true, enum: Object.values(UserRole) }
})

export default mongoose.model<IRefreshToken>("RefreshToken", RefreshTokenSchema)
