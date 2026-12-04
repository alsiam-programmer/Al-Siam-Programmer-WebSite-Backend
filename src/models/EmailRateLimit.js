import mongoose from "mongoose";

const emailRateLimitSchema = new mongoose.Schema({
  ipAddress: {
    type: String,
    required: true,
    unique: true,
  },
  count: {
    type: Number,
    default: 0,
    min: 0,
    max: 5, // Maximum of 5 emails per hour
  },
  windowStart: {
    type: Date,
    required: true,
  },
  expireAt: {
    type: Date,
    required: true,
  },
});

emailRateLimitSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model("EmailRateLimit", emailRateLimitSchema);
