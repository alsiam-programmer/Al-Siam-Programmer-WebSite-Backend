import { isIP } from "node:net";
import EmailRateLimit from "../models/EmailRateLimit.js";

const maxEmails = 5;
const windowDurationMs = 30 * 60 * 1000;
const maxReservationAttempts = 5;

function normalizeIpAddress(ipAddress) {
  if (isIP(ipAddress) === 4) {
    return ipAddress;
  }

  if (isIP(ipAddress) !== 6) {
    return null;
  }

  const normalizedIpv6 = new URL(`http://[${ipAddress}]/`)
    .hostname.slice(1, -1)
    .toLowerCase();
  const mappedIpv4 = normalizedIpv6.match(
    /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/
  );

  if (!mappedIpv4) {
    return normalizedIpv6;
  }

  const high = Number.parseInt(mappedIpv4[1], 16);
  const low = Number.parseInt(mappedIpv4[2], 16);

  return [
    high >> 8,
    high & 255,
    low >> 8,
    low & 255,
  ].join(".");
}

async function reserveEmailSlot(ipAddress) {
  for (let attempt = 0; attempt < maxReservationAttempts; attempt += 1) {
    const now = new Date();
    const activeWindow = await EmailRateLimit.findOneAndUpdate(
      {
        ipAddress,
        expireAt: { $gt: now },
        count: { $lt: maxEmails },
      },
      { $inc: { count: 1 } },
      { new: true }
    ).lean();

    if (activeWindow) {
      return true;
    }

    const expiredWindow = await EmailRateLimit.findOneAndUpdate(
      {
        ipAddress,
        expireAt: { $lte: now },
      },
      {
        $set: {
          count: 1,
          windowStart: now,
          expireAt: new Date(now.getTime() + windowDurationMs),
        },
      },
      { new: true }
    ).lean();

    if (expiredWindow) {
      return true;
    }

    const exhaustedWindow = await EmailRateLimit.exists({
      ipAddress,
      expireAt: { $gt: now },
      count: { $gte: maxEmails },
    });

    if (exhaustedWindow) {
      return false;
    }

    try {
      await EmailRateLimit.create({
        ipAddress,
        count: 1,
        windowStart: now,
        expireAt: new Date(now.getTime() + windowDurationMs),
      });
      return true;
    } catch (error) {
      if (error?.code !== 11000) {
        throw error;
      }
    }
  }

  throw new Error("Unable to reserve an email rate-limit slot");
}

export async function emailRateLimit(req, res, next) {
  const ipAddress = normalizeIpAddress(req.ip);

  console.log("Client IP address:", ipAddress);

  if (!ipAddress) {
    return res.status(400).json({
      success: false,
      message: "Unable to determine a valid client IP address",
    });
  }

  try {
    const allowed = await reserveEmailSlot(ipAddress);

    if (!allowed) {
      return res.status(429).json({
        success: false,
        message: "Email limit reached. Try again after 30 minutes.",
      });
    }

    return next();
  } catch (error) {
    return next(error);
  }
}
