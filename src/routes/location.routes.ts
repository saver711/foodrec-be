import {
  getAllLocations,
  getAllMapLocations,
  getLocationById,
  getLocationsByRestaurantId,
  getNearestLocations
} from "@controllers/location.controller"
import { Router } from "express"

const router = Router()

router.get("/", getAllLocations)
router.get("/map", getAllMapLocations)
router.get("/nearest", getNearestLocations)
router.get("/restaurant/:restaurantId", getLocationsByRestaurantId)
router.get("/:id", getLocationById)

export default router
