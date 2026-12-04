import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import AuthSession from "../models/AuthSession.js";
import User from "../models/User.js";
import {
  AUTH_COOKIE_NAME,
  clearAuthCookie,
} from "../config/authCookie.js";

async function resolveSession(req, res) {
  const authorization = req.get("authorization");
  const bearerToken = authorization?.startsWith("Bearer ")
    ? authorization.slice(7)
    : null;
  const token = req.cookies?.[AUTH_COOKIE_NAME] || bearerToken;

  if (!token) {
    return null;
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    });
  } catch {
    if (req.cookies?.[AUTH_COOKIE_NAME]) {
      clearAuthCookie(res);
    }

    return null;
  }

  if (
    !payload ||
    typeof payload !== "object" ||
    typeof payload.sub !== "string" ||
    !mongoose.isValidObjectId(payload.sub) ||
    typeof payload.sid !== "string" ||
    !mongoose.isValidObjectId(payload.sid)
  ) {
    if (req.cookies?.[AUTH_COOKIE_NAME]) {
      clearAuthCookie(res);
    }

    return null;
  }

  const [user, session] = await Promise.all([
    User.findById(payload.sub),
    AuthSession.findOne({
      _id: payload.sid,
      userId: payload.sub,
      expiresAt: { $gt: new Date() },
    }),
  ]);

  if (!user || !session) {
    if (req.cookies?.[AUTH_COOKIE_NAME]) {
      clearAuthCookie(res);
    }

    return null;
  }

  return { user, session };
}

function attachSession(req, authenticatedSession) {
  req.userId = authenticatedSession.user.id;
  req.authenticatedUser = authenticatedSession.user;
  req.authenticatedSession = authenticatedSession.session;
}

export async function requireAuth(req, res, next) {
  res.set("Cache-Control", "no-store");

  try {
    const authenticatedSession = await resolveSession(req, res);

    if (!authenticatedSession) {
      return res.status(401).json({
        success: false,
        authenticated: false,
        code: "AUTH_REQUIRED",
        message: "A valid Google sign-in session is required",
      });
    }

    attachSession(req, authenticatedSession);
    return next();
  } catch (error) {
    return next(error);
  }
}

export async function checkSession(req, res, next) {
  res.set("Cache-Control", "no-store");

  try {
    const authenticatedSession = await resolveSession(req, res);

    if (!authenticatedSession) {
      return res.status(200).json({ authenticated: false });
    }

    attachSession(req, authenticatedSession);
    return next();
  } catch (error) {
    return next(error);
  }
}
