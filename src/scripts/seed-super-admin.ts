import "../config/env.config"

import DashboardUser from "@models/dashboard-user.model"
import { DashboardUserRole } from "@models/user-role.enum"
import connectDB from "@utils/db.util"
import { hashPassword } from "@utils/password.util"
import mongoose from "mongoose"

const EMAIL = "super@super.com"

const seed = async () => {
  await connectDB()
  if (await DashboardUser.exists({ email: EMAIL })) {
    console.log(`${EMAIL} already exists.`)
  } else {
    await DashboardUser.create({
      name: "Super",
      email: EMAIL,
      password: await hashPassword(process.env.SUPER_ADMIN_PASSWORD!),
      role: DashboardUserRole.SUPER_ADMIN
    })
    console.log(`${EMAIL} user created.`)
  }
  await mongoose.disconnect()
}

seed()
