import mongoose, { Document, Schema } from 'mongoose';

export interface IOtpSession extends Document {
  mobile: string;
  otpHash: string;
  attempts: number;
  expiresAt: Date;
  verifiedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const otpSessionSchema = new Schema<IOtpSession>(
  {
    mobile: {
      type: String,
      required: true,
      index: true,
    },
    otpHash: {
      type: String,
      required: true,
    },
    attempts: {
      type: Number,
      default: 0,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 },
    },
    verifiedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

export const OtpSession = mongoose.model<IOtpSession>('OtpSession', otpSessionSchema);
