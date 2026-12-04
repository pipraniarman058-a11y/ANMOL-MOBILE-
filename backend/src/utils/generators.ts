import crypto from 'crypto';

export function generateOrderNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `ANM-${datePart}-${randPart}`;
}

export function generateReceiptNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `RCP-${datePart}-${randPart}`;
}

export function generateOtpCode(): string {
  const num = crypto.randomInt(100000, 1000000);
  return String(num);
}

export function hashOtp(mobile: string, otp: string): string {
  return crypto.createHash('sha256').update(`${mobile}:${otp}`).digest('hex');
}
