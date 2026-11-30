import { Router } from "express";
import {
  getSession,
  logout,
  signUpWithGoogle,
} from "../controllers/auth.controller.js";
import { checkSession } from "../middleware/auth.middleware.js";

const router = Router();

router.post("/google", signUpWithGoogle);
router.get("/session", checkSession, getSession);
router.post("/logout", logout);

export default router;
