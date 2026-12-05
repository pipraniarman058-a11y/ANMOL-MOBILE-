import http from 'http';
import { env } from './config/env';
import { connectDatabase } from './config/db';
import { initSocketServer } from './config/socket';
import { createApp } from './app';
import { Admin } from './models/Admin';
import { seedDatabase } from './seed/seedRunner';

async function startServer() {
  try {
    await connectDatabase();
    console.log('✅ MongoDB connected');

    if (env.SEED_ADMIN_EMAIL && env.SEED_ADMIN_PASSWORD) {
      const adminCount = await Admin.countDocuments();
      if (adminCount === 0) {
        const seeded = await seedDatabase({
          adminName: env.SEED_ADMIN_NAME,
          adminEmail: env.SEED_ADMIN_EMAIL,
          adminPassword: env.SEED_ADMIN_PASSWORD,
        });
        console.log(
          `📦 Bootstrapped production DB: ${seeded.categoriesCount} categories, ${seeded.productsCreated} products`
        );
      }
    }

    const app = createApp();
    const httpServer = http.createServer(app);
    initSocketServer(httpServer);

    httpServer.listen(env.PORT, () => {
      console.log(`🚀 ANMOL MOBILE B2B API + Socket.IO running on http://localhost:${env.PORT}`);
    });
  } catch (err) {
    console.error('❌ Failed to start server:', err);
    process.exit(1);
  }
}

startServer();
