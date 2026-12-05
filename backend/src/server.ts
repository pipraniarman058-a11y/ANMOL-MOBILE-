import http from 'http';
import { env } from './config/env';
import bcrypt from 'bcryptjs';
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
      const normalizedEmail = env.SEED_ADMIN_EMAIL.trim().toLowerCase();
      const seedPassword = env.SEED_ADMIN_PASSWORD.trim();
      const adminCount = await Admin.countDocuments();
      if (adminCount === 0) {
        const seeded = await seedDatabase({
          adminName: env.SEED_ADMIN_NAME,
          adminEmail: normalizedEmail,
          adminPassword: seedPassword,
        });
        console.log(
          `📦 Bootstrapped production DB: ${seeded.categoriesCount} categories, ${seeded.productsCreated} products`
        );
      } else {
        const existingAdmin = await Admin.findOne({ email: normalizedEmail }).select(
          '+passwordHash'
        );
        if (!existingAdmin) {
          const passwordHash = await bcrypt.hash(seedPassword, 12);
          await Admin.create({
            name: env.SEED_ADMIN_NAME,
            email: normalizedEmail,
            passwordHash,
            role: 'SUPER_ADMIN',
            isActive: true,
          });
          console.log(`🔐 Created admin account for ${normalizedEmail}`);
        } else if (
          seedPassword.length >= 6 &&
          (!existingAdmin.passwordHash ||
            !(await bcrypt.compare(seedPassword, existingAdmin.passwordHash)))
        ) {
          existingAdmin.passwordHash = await bcrypt.hash(seedPassword, 12);
          existingAdmin.isActive = true;
          await existingAdmin.save();
          console.log(`🔐 Synced admin password from SEED_ADMIN_PASSWORD for ${normalizedEmail}`);
        }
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
