import jwt from "jsonwebtoken";
import { OAuth2Client } from "google-auth-library";
import mongoose from "mongoose";
import {
  AUTH_COOKIE_NAME,
  clearAuthCookie,
  getAuthCookieOptions,
} from "../config/authCookie.js";
import AuthSession from "../models/AuthSession.js";
import User from "../models/User.js";

const sessionDurationMs = 7 * 24 * 60 * 60 * 1000;
let googleClient;

function getGoogleClient() {
  if (!googleClient) {
    googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
  }

  return googleClient;
}

async function setSessionCookie(res, user) {
  const expiresAt = new Date(Date.now() + sessionDurationMs);
  const session = await AuthSession.create({
    userId: user._id,
    expiresAt,
  });
  const token = jwt.sign(
    { sub: user.id, sid: session.id },
    process.env.JWT_SECRET,
    {
      algorithm: "HS256",
      expiresIn: "7d",
    }
  );

  res.cookie(AUTH_COOKIE_NAME, token, {
    ...getAuthCookieOptions(),
    maxAge: sessionDurationMs,
  });
}

function getPublicUser(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    picture: user.picture,
  };
}

function isTemporaryGoogleVerificationError(error) {
  const status = error?.response?.status;
  const networkErrorCodes = new Set([
    "ECONNABORTED",
    "ECONNREFUSED",
    "ECONNRESET",
    "EAI_AGAIN",
    "ENOTFOUND",
    "ETIMEDOUT",
  ]);

  return (
    status === 429 ||
    status >= 500 ||
    networkErrorCodes.has(error?.code)
  );
}

export async function signUpWithGoogle(req, res, next) {
  try {
    const { credential } = req.body ?? {};

    if (typeof credential !== "string" || !credential) {
      return res.status(400).json({ message: "Google credential is required" });
    }

    let ticket;

    try {
      ticket = await getGoogleClient().verifyIdToken({
        idToken: credential,
        audience: process.env.GOOGLE_CLIENT_ID,
      });
    } catch (error) {
      if (isTemporaryGoogleVerificationError(error)) {
        console.error(
          "Google token verification service is temporarily unavailable:",
          error.message
        );
        return res.status(503).json({
          message: "Google token verification is temporarily unavailable",
        });
      }

      return res.status(401).json({ message: "Invalid Google credential" });
    }

    const payload = ticket.getPayload();

    if (!payload?.sub || !payload.email || payload.email_verified !== true) {
      return res.status(401).json({ message: "Google account is not verified" });
    }

    const email = payload.email.toLowerCase();
    let user = await User.findOne({
      $or: [{ googleId: payload.sub }, { email }],
    });

    if (!user) {
      try {
        user = await User.create({
          googleId: payload.sub,
          email,
          name: payload.name || email,
          picture: payload.picture || "",
        });
      } catch (error) {
        if (error?.code !== 11000) {
          throw error;
        }

        user = await User.findOne({
          $or: [{ googleId: payload.sub }, { email }],
        });

        if (!user) {
          throw error;
        }
      }
    }

    await setSessionCookie(res, user);
    return res.status(200).json({
      user: getPublicUser(user),
    });
  } catch (error) {
    return next(error);
  }
}

export function getSession(req, res) {
  res.set("Cache-Control", "no-store");

  return res.status(200).json({
    authenticated: true,
    user: getPublicUser(req.authenticatedUser),
    expiresAt: req.authenticatedSession.expiresAt.toISOString(),
  });
}

export async function logout(req, res, next) {
  const authorization = req.get("authorization");
  const bearerToken = authorization?.startsWith("Bearer ")
    ? authorization.slice(7)
    : null;
  const token = req.cookies?.[AUTH_COOKIE_NAME] || bearerToken;

  try {
    if (token) {
      let payload;

      try {
        payload = jwt.verify(token, process.env.JWT_SECRET, {
          algorithms: ["HS256"],
        });
      } catch {
        clearAuthCookie(res);
        return res.status(204).end();
      }

      if (
        payload &&
        typeof payload === "object" &&
        typeof payload.sub === "string" &&
        mongoose.isValidObjectId(payload.sub) &&
        typeof payload.sid === "string" &&
        mongoose.isValidObjectId(payload.sid)
      ) {
        await AuthSession.deleteOne({
          _id: payload.sid,
          userId: payload.sub,
        });
      }
    }

    clearAuthCookie(res);
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
}
