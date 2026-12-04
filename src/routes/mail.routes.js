import { Router } from "express";
import { mail } from "../controllers/mail.controller.js";
import { emailRateLimit } from "../middleware/emailRateLimit.js";

const router = Router();

router.post("/", emailRateLimit, mail);

export default router;