import { logout } from "@controllers/auth.controller"
import {
  changeDashboardUserPassword,
  createDashboardUser,
  deleteDashboardUser,
  getAllDashboardUsers,
  loginDashboardUser,
  updateDashboardUser
} from "@controllers/dashboard-user.controller"
import { authenticate, authorizeUser } from "@middlewares/auth.middleware"
import { UserRole } from "@models/user-role.enum"
import { Router } from "express"

const router = Router()
const superAdmin = [authenticate, authorizeUser([UserRole.SUPER_ADMIN])]

router.post("/login", loginDashboardUser)
router.post("/logout", authenticate, logout)
router.post("/change-password", authenticate, changeDashboardUserPassword)
router.post("/create", ...superAdmin, createDashboardUser)
router.get("/", ...superAdmin, getAllDashboardUsers)
router.put("/:id", ...superAdmin, updateDashboardUser)
router.delete("/:id", ...superAdmin, deleteDashboardUser)

export default router
