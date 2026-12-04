import { rateLimit } from "express-rate-limit";

const sessionEmailRateLimiter = rateLimit({
  windowMs: 30 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  identifier: "contact-email-per-session",
  keyGenerator: (req) =>
    `session:${req.authenticatedSession._id.toString()}`,
  handler: (_req, res) =>
    res.status(429).json({
      success: false,
      code: "EMAIL_RATE_LIMITED",
      message: "Email limit reached. Try again after 30 minutes.",
    }),
});

export function emailRateLimit(req, res, next) {
  const sessionId = req.authenticatedSession?._id?.toString();

  if (!sessionId) {
    return res.status(401).json({
      success: false,
      authenticated: false,
      code: "AUTH_REQUIRED",
      message: "A valid Google sign-in session is required",
    });
  }

  return sessionEmailRateLimiter(req, res, next);
}
