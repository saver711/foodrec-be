import { logout, refreshToken } from "@controllers/auth.controller"
import { authenticate } from "@middlewares/auth.middleware"
import { Router } from "express"

const router = Router()

router.post("/refresh-token", refreshToken)
router.post("/logout", authenticate, logout)

export default router
