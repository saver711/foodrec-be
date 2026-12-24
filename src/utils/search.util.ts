import Category from "@models/category.model"

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

export const containsText = (text: string) => new RegExp(escapeRegex(text), "i")

export const startsWord = (text: string) => new RegExp(`(^|[\\s&(\\-])${escapeRegex(text)}`, "i")

export const buildMealSearchFilter = async (pattern: RegExp) => {
  const categoryIds = await Category.find({ name: pattern }).distinct("_id")
  return { $or: [{ mealName: pattern }, { mealDescription: pattern }, { categories: { $in: categoryIds } }] }
}
