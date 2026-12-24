import { errorHandler, notFound } from "@middlewares/error.middleware"
import appUserRoutes from "@routes/app-user-management.routes"
import assistantRoutes from "@routes/assistant.routes"
import authRoutes from "@routes/auth.routes"
import bloggerRoutes from "@routes/blogger.routes"
import categoryRoutes from "@routes/category.routes"
import dashboardUserRoutes from "@routes/dashboard-user-management.routes"
import dashboardRoutes from "@routes/dashboard.routes"
import dishRoutes from "@routes/dish.routes"
import locationRoutes from "@routes/location.routes"
import recommendationRoutes from "@routes/recommendation.routes"
import restaurantRoutes from "@routes/restaurant.routes"
import searchRoutes from "@routes/search.routes"
import express from "express"
import { serve, setup } from "swagger-ui-express"
import swaggerDocument from "./docs/swagger.json"

const app = express()

app.use("/api-docs", serve, setup(swaggerDocument))
app.use(express.json())

app.use("/api/dashboard-users", dashboardUserRoutes)
app.use("/api/dashboard", dashboardRoutes)
app.use("/api/app-users", appUserRoutes)
app.use("/api/auth", authRoutes)
app.use("/api/bloggers", bloggerRoutes)
app.use("/api/restaurants", restaurantRoutes)
app.use("/api/locations", locationRoutes)
app.use("/api/recommendations", recommendationRoutes)
app.use("/api/categories", categoryRoutes)
app.use("/api/dishes", dishRoutes)
app.use("/api/assistant", assistantRoutes)
app.use("/api/search", searchRoutes)

app.use(notFound)
app.use(errorHandler)

export default app
