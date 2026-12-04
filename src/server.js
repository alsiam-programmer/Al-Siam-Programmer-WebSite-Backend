import "dotenv/config";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import mongoose from "mongoose";
import { connectDatabase } from "./config/database.js";
import authRoutes from "./routes/auth.routes.js";
import mailRoutes from "./routes/mail.routes.js";

const app = express();
const port = Number(process.env.PORT) || 5000;
const databaseRetryDelayMs = 5000;
const trustProxyHopsValue = process.env.TRUST_PROXY_HOPS || "0";
const allowedFrontendOrigins = new Set([
  "https://al-siam-programmer-web-site.vercel.app",
  ...(process.env.FRONTEND_URL || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
]);

if (!/^\d+$/.test(trustProxyHopsValue)) {
  throw new Error("TRUST_PROXY_HOPS must be a non-negative integer");
}

const trustProxyHops = Number(trustProxyHopsValue);

if (!Number.isSafeInteger(trustProxyHops)) {
  throw new Error("TRUST_PROXY_HOPS must be a non-negative integer");
}

app.set("trust proxy", trustProxyHops);

if (!process.env.GOOGLE_CLIENT_ID) {
  throw new Error("Set GOOGLE_CLIENT_ID in server-app/.env");
}

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error("Set JWT_SECRET to at least 32 characters in server-app/.env");
}

if (allowedFrontendOrigins.size === 0) {
  throw new Error("Set FRONTEND_URL in server-app/.env");
}

app.use(
  cors({
    origin(origin, callback) {
      callback(null, origin ? allowedFrontendOrigins.has(origin) : false);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());

app.get("/healthz", (req, res) => {
  return res.status(200).json({ status: "ok" });
});

app.get("/readyz", (req, res) => {
  const ready = mongoose.connection.readyState === 1;

  return res.status(ready ? 200 : 503).json({
    status: ready ? "ready" : "database_unavailable",
  });
});

app.use("/api/auth", (req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      message: "Authentication service is waiting for its database",
    });
  }

  return next();
});

app.use("/api/auth", authRoutes);
app.use("/api/mail", mailRoutes);

app.use((error, req, res, next) => {
  console.error(error);
  return res.status(500).json({ message: "Internal server error" });
});

async function connectDatabaseWithRetry() {
  try {
    await connectDatabase();
  } catch (error) {
    console.error(
      `MongoDB connection failed; retrying in ${databaseRetryDelayMs / 1000} seconds:`,
      error
    );
    setTimeout(() => {
      void connectDatabaseWithRetry();
    }, databaseRetryDelayMs);
  }
}

app.listen(port, () => {
  console.log(`Auth server listening on port ${port}`);
  void connectDatabaseWithRetry();
});
