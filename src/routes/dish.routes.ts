import { createDish, getAllDishes, updateDish } from "@controllers/dish.controller"
import { authenticate, authorizeUser } from "@middlewares/auth.middleware"
import { UserRole } from "@models/user-role.enum"
import { Router } from "express"

const router = Router()
const staff = [authenticate, authorizeUser([UserRole.SUPER_ADMIN, UserRole.AUDITOR])]

router.get("/", getAllDishes)
router.post("/", ...staff, createDish)
router.put("/:id", ...staff, updateDish)

export default router
