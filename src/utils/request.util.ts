import { Request } from "express"
import { HttpError } from "./http-error.util"

const MAX_PER_PAGE = 100
const MAX_SEARCH_TEXT_LENGTH = 100

export const getBearerToken = (req: Request) => req.header("Authorization")?.split(" ")[1]

export const getCookie = (req: Request, name: string) =>
  req.headers.cookie
    ?.split(";")
    .map(cookie => cookie.trim().split("="))
    .find(([key]) => key === name)?.[1]

export const splitList = (value: unknown) =>
  String(value)
    .split(",")
    .map(item => item.trim())

export const getPagination = (query: Request["query"]) => {
  const page = Number(query.page ?? 1)
  const perPage = Number(query.perPage ?? 10)
  return { page, perPage, skip: (page - 1) * perPage }
}

export const getCappedPagination = (query: Request["query"]) => {
  const pagination = getPagination(query)
  const { page, perPage } = pagination
  if (!Number.isSafeInteger(page) || page < 1) throw new HttpError(400, "page must be a whole number from 1")
  if (!Number.isInteger(perPage) || perPage < 1 || perPage > MAX_PER_PAGE) {
    throw new HttpError(400, `perPage must be a whole number between 1 and ${MAX_PER_PAGE}`)
  }
  return pagination
}

export const getSearchText = (value: unknown = "") => {
  if (typeof value !== "string") throw new HttpError(400, "Search text must be a single text value")
  const text = value.trim()
  if (text.length > MAX_SEARCH_TEXT_LENGTH) {
    throw new HttpError(400, `Search text must be at most ${MAX_SEARCH_TEXT_LENGTH} characters`)
  }
  return text
}

export const getCoordinates = ({ lat, long }: Request["query"]): [longitude: number, latitude: number] => {
  const latitude = Number.parseFloat(String(lat))
  const longitude = Number.parseFloat(String(long))
  if (!(Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180)) {
    throw new HttpError(400, "lat must be between -90 and 90, and long between -180 and 180")
  }
  return [longitude, latitude]
}

export const sortDirection = (sortOrder: unknown) => (sortOrder === "asc" ? 1 : -1)
