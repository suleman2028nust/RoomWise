import { createApp } from './app.js';
import { config } from './config.js';

const app = createApp();

app.listen(config.port, () => {
  console.log(`\n🛋  RoomWise AI backend running`);
  console.log(`   http://localhost:${config.port}/api/health\n`);
});
