import mongoose, { Document, Schema } from "mongoose"
import { DASHBOARD_ROLES_SET, DashboardUserRole } from "./user-role.enum"

export interface IDashboardUser extends Document {
  name: string
  email: string
  password: string
  role: DashboardUserRole
}

const DashboardUserSchema = new Schema<IDashboardUser>(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    role: { type: String, enum: DASHBOARD_ROLES_SET, required: true }
  },
  {
    toJSON: {
      transform: (_doc, user) => {
        delete user.password
        return user
      }
    }
  }
)

export default mongoose.model<IDashboardUser>("DashboardUser", DashboardUserSchema)
