import dotenv from 'dotenv';
dotenv.config();

import { connectDatabase, disconnectDatabase } from '../config/db';
import { seedDatabase } from './seedRunner';

async function runSeed() {
  const adminEmail = process.env.SEED_ADMIN_EMAIL;
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  const adminName = process.env.SEED_ADMIN_NAME || 'ANMOL MOBILE Admin';

  if (!adminEmail || !adminPassword) {
    throw new Error(
      'SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD must be set in environment variables before running seed.'
    );
  }

  await connectDatabase();
  console.log('✅ Connected to MongoDB for seeding');

  const result = await seedDatabase({ adminName, adminEmail, adminPassword });
  console.log(
    `✅ Seed complete: adminCreated=${result.adminCreated}, categories=${result.categoriesCount}, productsCreated=${result.productsCreated}`
  );

  await disconnectDatabase();
}

runSeed().catch((err) => {
  console.error('❌ Seed failed:', err);
  process.exit(1);
});
