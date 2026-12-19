import {
  getAllLocations,
  getAllMapLocations,
  getLocationsByRestaurantId
} from "@controllers/location.controller"
import { Router } from "express"

const router = Router()

router.get("/", getAllLocations)
router.get("/map", getAllMapLocations)
router.get("/restaurant/:restaurantId", getLocationsByRestaurantId)

export default router
