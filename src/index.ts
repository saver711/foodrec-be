// Loads .env before any module below reads process.env at import time.
import "./config/env.config"

import connectDB from "@utils/db.util"
import mongoose from "mongoose"
import app from "./app"

const PORT = Number(process.env.PORT) || 5000

const start = async () => {
  await connectDB()
  const server = app.listen(PORT, "0.0.0.0", () => console.log(`Server running on port ${PORT}`))

  const shutdown = () =>
    server.close(async () => {
      await mongoose.disconnect()
      process.exit(0)
    })
  process.on("SIGTERM", shutdown)
  process.on("SIGINT", shutdown)
}

start()
