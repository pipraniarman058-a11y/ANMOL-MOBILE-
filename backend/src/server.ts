import http from 'http';
import { env } from './config/env';
import { connectDatabase } from './config/db';
import { initSocketServer } from './config/socket';
import { createApp } from './app';

async function startServer() {
  try {
    await connectDatabase();
    console.log('✅ MongoDB connected');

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
