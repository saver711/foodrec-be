import {
  createRestaurant,
  deleteMultiRestaurants,
  deleteRestaurant,
  getAllRestaurants,
  getRestaurantById,
  getRestaurantsByIds,
  updateRestaurant
} from "@controllers/restaurant.controller"
import { authenticate, authorizeUser } from "@middlewares/auth.middleware"
import { UserRole } from "@models/user-role.enum"
import { upload } from "@utils/s3.util"
import { Router } from "express"

const router = Router()
const staff = [authenticate, authorizeUser([UserRole.SUPER_ADMIN, UserRole.AUDITOR])]

router.get("/", getAllRestaurants)
router.get("/:id", getRestaurantById)
router.post("/restaurantsIds", getRestaurantsByIds)
router.post("/", ...staff, upload.single("logo"), createRestaurant)
router.put("/:id", ...staff, upload.single("logo"), updateRestaurant)
router.delete("/", ...staff, deleteMultiRestaurants)
router.delete("/:id", ...staff, deleteRestaurant)

export default router
