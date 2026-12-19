import {
  createCategory,
  deleteCategory,
  getAllCategories,
  getCategoryById,
  updateCategory
} from "@controllers/category.controller"
import { authenticate, authorizeUser } from "@middlewares/auth.middleware"
import { UserRole } from "@models/user-role.enum"
import { Router } from "express"

const router = Router()
const staff = [authenticate, authorizeUser([UserRole.SUPER_ADMIN, UserRole.AUDITOR])]

router.get("/", getAllCategories)
router.get("/:id", getCategoryById)
router.post("/", ...staff, createCategory)
router.put(
  "/:id",
  authenticate,
  authorizeUser([UserRole.SUPER_ADMIN, UserRole.AUDITOR, UserRole.APP_USER]),
  updateCategory
)
router.delete("/:id", ...staff, deleteCategory)

export default router
