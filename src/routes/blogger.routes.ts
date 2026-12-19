import {
  createBlogger,
  deleteBlogger,
  getAllBloggers,
  getBloggersByIds,
  updateBlogger
} from "@controllers/blogger.controller"
import { authenticate, authorizeUser } from "@middlewares/auth.middleware"
import { UserRole } from "@models/user-role.enum"
import { upload } from "@utils/s3.util"
import { Router } from "express"

const router = Router()
const staff = [authenticate, authorizeUser([UserRole.SUPER_ADMIN, UserRole.AUDITOR])]

router.get("/", getAllBloggers)
router.post("/bloggersIds", getBloggersByIds)
router.post("/", ...staff, upload.single("image"), createBlogger)
router.put("/:id", ...staff, upload.single("image"), updateBlogger)
router.delete("/:id", ...staff, deleteBlogger)

export default router
