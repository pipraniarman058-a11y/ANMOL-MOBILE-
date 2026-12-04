import http from 'http';
import dotenv from 'dotenv';
import crypto from 'crypto';
import { MongoMemoryServer } from 'mongodb-memory-server';

dotenv.config();

if (!process.env.JWT_ACCESS_SECRET) {
  process.env.JWT_ACCESS_SECRET = crypto.randomBytes(32).toString('hex');
}
if (!process.env.JWT_REFRESH_SECRET) {
  process.env.JWT_REFRESH_SECRET = crypto.randomBytes(32).toString('hex');
}

async function startInMemoryDev() {
  const [{ connectDatabase }, { env }, { createApp }, { seedDatabase }, { initSocketServer }] =
    await Promise.all([
      import('./config/db'),
      import('./config/env'),
      import('./app'),
      import('./seed/seedRunner'),
      import('./config/socket'),
    ]);

  const mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await connectDatabase(uri);

  const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@anmolmobile.in';
  const generatedPassword = crypto.randomBytes(8).toString('hex') + '@Am1';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || generatedPassword;

  const seeded = await seedDatabase({
    adminName: process.env.SEED_ADMIN_NAME || 'ANMOL MOBILE Admin',
    adminEmail,
    adminPassword,
  });

  const app = createApp();
  const server = http.createServer(app);
  initSocketServer(server);

  server.listen(env.PORT, () => {
    console.log('======================================================');
    console.log(`🚀 ANMOL MOBILE API + Socket.IO running on http://localhost:${env.PORT}`);
    console.log(`🗄️  MongoMemoryServer URI: ${uri}`);
    console.log(`📦 Seeded ${seeded.categoriesCount} categories & ${seeded.productsCreated} products`);
    console.log(`🔐 Admin Email: ${adminEmail}`);
    if (!process.env.SEED_ADMIN_PASSWORD) {
      console.log(`🔐 Generated Dev Admin Password: ${adminPassword}`);
    } else {
      console.log('🔐 Admin Password: loaded from SEED_ADMIN_PASSWORD env var');
    }
    console.log('======================================================');
  });

  const shutdown = async () => {
    server.close();
    await mongoServer.stop();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startInMemoryDev().catch((err) => {
  console.error('❌ Failed to start in-memory dev server:', err);
  process.exit(1);
});
