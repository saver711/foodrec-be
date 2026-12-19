import { assistantChat } from "@controllers/assistant-controllers/chat/assistant-chat.controller"
import { authenticate, authorizeUser } from "@middlewares/auth.middleware"
import { UserRole } from "@models/user-role.enum"
import express, { NextFunction, Request, Response } from "express"

const router = express.Router()

router.post(
  "/chat",
  (req: Request, res: Response, next: NextFunction) => {
    authenticate(req, res, next)
  },
  (req: Request, res: Response, next: NextFunction) => {
    authorizeUser([UserRole.APP_USER])(req, res, next)
  },
  (req: Request, res: Response) => {
    assistantChat(req, res)
  }
)

export default router
