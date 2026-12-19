import { getDashboardStats } from "@controllers/dashboard.controller"
import { authenticate, authorizeUser } from "@middlewares/auth.middleware"
import { UserRole } from "@models/user-role.enum"
import { Router } from "express"

const router = Router()

router.get("/stats", authenticate, authorizeUser([UserRole.SUPER_ADMIN, UserRole.AUDITOR]), getDashboardStats)

export default router
