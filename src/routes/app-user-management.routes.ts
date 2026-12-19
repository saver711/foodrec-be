import {
  appUserGoogleLogin,
  appUserPhoneLogin,
  appUserPhoneRegister,
  changeAppUserPassword,
  verifyOtp
} from "@controllers/app-user-auth.controller"
import {
  addFavorite,
  changeAppUserPhoneNumber,
  deleteAppUser,
  getAllAppUsers,
  getAppUserById,
  getFavorites,
  removeFavorite,
  toggleFollowBlogger,
  updateAppUser
} from "@controllers/app-user.controller"
import { authenticate, authorizeUser } from "@middlewares/auth.middleware"
import { UserRole } from "@models/user-role.enum"
import { upload } from "@utils/s3.util"
import { Router } from "express"

const router = Router()
const appUserOrSuperAdmin = authorizeUser([UserRole.APP_USER, UserRole.SUPER_ADMIN])
const appUser = authorizeUser([UserRole.APP_USER])

router.post("/register/phone", appUserPhoneRegister)
router.post("/login/google", appUserGoogleLogin)
router.post("/login/phone", appUserPhoneLogin)
router.post("/verify-otp", verifyOtp)

router.get("/", authenticate, getAllAppUsers)
router.get("/:id", authenticate, getAppUserById)
router.put("/change-password", authenticate, changeAppUserPassword)
router.put("/update", authenticate, appUserOrSuperAdmin, upload.single("image"), updateAppUser)
router.put("/change-phone", authenticate, appUserOrSuperAdmin, changeAppUserPhoneNumber)
router.delete("/:id", authenticate, authorizeUser([UserRole.SUPER_ADMIN]), deleteAppUser)
router.post("/bloggers/:bloggerId/follow", authenticate, toggleFollowBlogger)

router.get("/:userId/favorites", authenticate, appUser, getFavorites)
router.post("/:userId/favorites/:recommendationId", authenticate, appUser, addFavorite)
router.delete("/:userId/favorites/:recommendationId", authenticate, appUser, removeFavorite)

export default router
