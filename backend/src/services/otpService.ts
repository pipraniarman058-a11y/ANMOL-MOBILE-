import { OtpSession } from '../models/OtpSession';
import { env } from '../config/env';
import { AppError } from '../utils/errors';
import { generateOtpCode, hashOtp } from '../utils/generators';

export async function sendOtpToMobile(mobile: string): Promise<{
  expiresInMinutes: number;
  devOtp?: string;
}> {
  const otp = generateOtpCode();
  const otpHash = hashOtp(mobile, otp);
  const expiresAt = new Date(Date.now() + env.OTP_EXPIRY_MINUTES * 60 * 1000);

  await OtpSession.deleteMany({ mobile });
  await OtpSession.create({
    mobile,
    otpHash,
    attempts: 0,
    expiresAt,
  });

  if (env.SMS_PROVIDER === 'msg91') {
    if (!env.MSG91_AUTH_KEY || !env.MSG91_TEMPLATE_ID) {
      throw new AppError(
        'MSG91 SMS credentials are not configured',
        500,
        'SMS_CONFIG_MISSING'
      );
    }
    const response = await fetch('https://control.msg91.com/api/v5/otp', {
      method: 'POST',
      headers: {
        authkey: env.MSG91_AUTH_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        template_id: env.MSG91_TEMPLATE_ID,
        mobile: `91${mobile}`,
        otp,
      }),
    });
    if (!response.ok) {
      throw new AppError('Failed to dispatch OTP via SMS gateway', 502, 'SMS_SEND_FAILED');
    }
  } else if (env.NODE_ENV !== 'production' || env.SMS_PROVIDER === 'demo') {
    console.info(`[ANMOL MOBILE DEV OTP] Mobile: ${mobile} | OTP: ${otp}`);
  } else {
    throw new AppError(
      'Production SMS provider is not configured. Set SMS_PROVIDER=msg91.',
      500,
      'SMS_CONFIG_MISSING'
    );
  }

  return {
    expiresInMinutes: env.OTP_EXPIRY_MINUTES,
    ...(env.SMS_PROVIDER === 'demo' || (env.NODE_ENV === 'development' && env.SMS_PROVIDER === 'console')
      ? { devOtp: otp }
      : {}),
  };
}

export async function verifyOtpForMobile(mobile: string, otp: string): Promise<void> {
  const session = await OtpSession.findOne({ mobile }).sort({ createdAt: -1 });
  if (!session) {
    throw new AppError('OTP not requested or expired. Please request a new OTP.', 400, 'OTP_EXPIRED');
  }

  if (session.expiresAt.getTime() < Date.now()) {
    await OtpSession.deleteOne({ _id: session._id });
    throw new AppError('OTP has expired. Please request a new OTP.', 400, 'OTP_EXPIRED');
  }

  if (session.attempts >= env.OTP_MAX_ATTEMPTS) {
    await OtpSession.deleteOne({ _id: session._id });
    throw new AppError(
      'Maximum OTP verification attempts exceeded. Please request a new OTP.',
      429,
      'OTP_LOCKED'
    );
  }

  const expectedHash = hashOtp(mobile, otp);
  if (session.otpHash !== expectedHash) {
    session.attempts += 1;
    await session.save();
    throw new AppError('Invalid OTP entered', 400, 'OTP_INVALID', {
      remainingAttempts: Math.max(0, env.OTP_MAX_ATTEMPTS - session.attempts),
    });
  }

  await OtpSession.deleteOne({ _id: session._id });
}
