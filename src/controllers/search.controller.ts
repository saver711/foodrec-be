import { ErrorCode } from "@models/api/error-code.enum"
import { asyncHandler } from "@utils/async-handler.util"
import { HttpError } from "@utils/http-error.util"
import { createFuzzyMatcher, createPrefixMatcher } from "@utils/name-match.util"
import { getCoordinates, getSearchText } from "@utils/request.util"
import { suggestDishes, suggestMeals, suggestRestaurants } from "@utils/suggestions.util"

export const getSearchSuggestions = asyncHandler(async (req, res) => {
  const text = getSearchText(req.query.text)
  if (!text) throw new HttpError(400, "Search text is required", ErrorCode.MISSING_DATA)
  const near = { type: "Point" as const, coordinates: getCoordinates(req.query) }

  const startsWithText = createPrefixMatcher(text)
  const [startingDishes, startingRestaurants, meals] = await Promise.all([
    suggestDishes(startsWithText, near),
    suggestRestaurants(startsWithText, near),
    suggestMeals(text, near)
  ])

  const isNothingFound = !startingDishes.length && !startingRestaurants.length && !meals
  const looksLikeText = createFuzzyMatcher(text)
  const [dishes, restaurants] = isNothingFound
    ? await Promise.all([suggestDishes(looksLikeText, near), suggestRestaurants(looksLikeText, near)])
    : [startingDishes, startingRestaurants]

  res.json({ data: { dishes, meals, restaurants }, message: "Suggestions fetched successfully" })
})
