import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { beforeAll, afterAll, afterEach } from 'vitest';

// Set required test environment variables BEFORE importing app modules
process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test_access_secret_key_for_anmol_mobile_32';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_key_for_anmol_mobile_32';
process.env.RAZORPAY_KEY_ID = 'rzp_test_anmol123';
process.env.RAZORPAY_KEY_SECRET = 'rzp_test_secret_anmol_456';
process.env.RAZORPAY_WEBHOOK_SECRET = 'rzp_webhook_secret_anmol_789';
process.env.SMS_PROVIDER = 'console';

let mongoServer: MongoMemoryServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);
});

afterEach(async () => {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});
