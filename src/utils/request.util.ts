import { Request } from "express"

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

export const sortDirection = (sortOrder: unknown) => (sortOrder === "asc" ? 1 : -1)
