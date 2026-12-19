import {
  createRecommendation,
  deleteMultiRecommendations,
  deleteRecommendation,
  getAllRecommendations,
  getRecommendationById,
  updateRecommendation
} from "@controllers/recommendation.controller"
import { authenticate, authorizeUser } from "@middlewares/auth.middleware"
import { UserRole } from "@models/user-role.enum"
import { upload } from "@utils/s3.util"
import { Router } from "express"

const router = Router()
const staff = [authenticate, authorizeUser([UserRole.SUPER_ADMIN, UserRole.AUDITOR])]

router.get("/", getAllRecommendations)
router.get("/:id", getRecommendationById)
router.post("/", ...staff, upload.array("mealImages"), createRecommendation)
router.put("/:id", ...staff, upload.array("mealImages"), updateRecommendation)
router.delete("/", ...staff, deleteMultiRecommendations)
router.delete("/:recommendationId", ...staff, deleteRecommendation)

export default router
