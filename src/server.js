import "dotenv/config";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { connectDatabase } from "./config/database.js";
import authRoutes from "./routes/auth.routes.js";

const app = express();
const port = Number(process.env.PORT) || 5000;
const allowedFrontendOrigins = new Set(
  (process.env.FRONTEND_URL || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
);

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
app.use("/api/auth", authRoutes);

app.use((error, req, res, next) => {
  console.error(error);
  return res.status(500).json({ message: "Internal server error" });
});

try {
  await connectDatabase();
  app.listen(port, () => {
    console.log(`Auth server listening on port ${port}`);
  });
} catch (error) {
  console.error("Failed to start auth server:", error);
  process.exitCode = 1;
}
