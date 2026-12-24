import { ErrorCode } from "@models/api/error-code.enum"
import Dish from "@models/dish.model"
import { asyncHandler } from "@utils/async-handler.util"
import { HttpError } from "@utils/http-error.util"

const requireValidDish = async ({ name, aliases }: { name: unknown; aliases: unknown }, currentId?: string) => {
  if (typeof name !== "string" || !name.trim()) {
    throw new HttpError(400, "Dish name is required", ErrorCode.NAME_IS_REQUIRED)
  }
  if (!Array.isArray(aliases) || aliases.some(alias => typeof alias !== "string" || !alias.trim())) {
    throw new HttpError(400, "aliases must be an array of non-empty strings")
  }
  const sameName = await Dish.findOne({ name: name.trim(), ...(currentId && { _id: { $ne: currentId } }) }).collation({
    locale: "en",
    strength: 2
  })
  if (sameName) {
    throw new HttpError(400, "Dish with this name already exists", ErrorCode.DISH_ALREADY_EXISTS)
  }
  return { name, aliases }
}

export const getAllDishes = asyncHandler(async (_req, res) => {
  res.json({ data: await Dish.find().sort({ name: 1 }), message: "Dishes fetched successfully" })
})

export const createDish = asyncHandler(async (req, res) => {
  const { name, aliases = [] } = req.body
  const dish = await Dish.create(await requireValidDish({ name, aliases }))
  res.status(201).json({ data: dish, message: "Dish created successfully" })
})

export const updateDish = asyncHandler(async (req, res) => {
  const dish = await Dish.findById(req.params.id)
  if (!dish) throw new HttpError(404, "Dish not found", ErrorCode.DISH_NOT_FOUND)
  const { name = dish.name, aliases = dish.aliases } = req.body
  dish.set(await requireValidDish({ name, aliases }, req.params.id))
  await dish.save()
  res.json({ data: dish, message: "Dish updated successfully" })
})
