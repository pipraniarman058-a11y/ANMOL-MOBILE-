import { env } from './config/env';
import { connectDatabase } from './config/db';
import { createApp } from './app';

async function startServer() {
  try {
    await connectDatabase();
    console.log('✅ MongoDB connected');

    const app = createApp();
    app.listen(env.PORT, () => {
      console.log(`🚀 ANMOL MOBILE B2B API running on http://localhost:${env.PORT}`);
    });
  } catch (err) {
    console.error('❌ Failed to start server:', err);
    process.exit(1);
  }
}

startServer();
