import { getSearchSuggestions } from "@controllers/search.controller"
import { Router } from "express"

const router = Router()

router.get("/suggestions", getSearchSuggestions)

export default router
