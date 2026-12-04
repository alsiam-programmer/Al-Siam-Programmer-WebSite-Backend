import { Router } from "express";
import { mail } from "../controllers/mail.controller.js";
import { emailRateLimit } from "../middleware/emailRateLimit.js";
import { requireAuth } from "../middleware/auth.middleware.js";

const router = Router();

router.post("/", requireAuth, emailRateLimit, mail);

export default router;