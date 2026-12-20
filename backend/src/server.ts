import { createApp } from './app.js';
import { config } from './config.js';

const app = createApp();

const server = app.listen(config.port, () => {
  console.log(`\n🛋  RoomWise AI backend running on http://localhost:${config.port}`);
  console.log(`   Health: http://localhost:${config.port}/api/health`);
  console.log(`   Model:  ${config.aiProvider === 'groq' ? config.groqModel : 'RoomWise local planner'}`);
  console.log(`   Origin: ${config.frontendOrigin}\n`);
});

// ── Graceful Shutdown ─────────────────────────────────────────────────────────
function shutdown(signal: string) {
  console.log(`\n[server] Received ${signal}. Closing HTTP server gracefully...`);
  server.close(() => {
    console.log('[server] Closed active HTTP connections. Exiting process.');
    process.exit(0);
  });

  // Force close after 10 seconds if lingering
  setTimeout(() => {
    console.error('[server] Forcefully shutting down after timeout.');
    process.exit(1);
  }, 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
