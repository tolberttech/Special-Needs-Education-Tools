import { createApp } from './app.js';
import { loadConfig } from './config.js';

const config = loadConfig();
const app = createApp(config);
app.server.listen(config.port, config.host, () => {
  console.log(`Learn Together is running at http://localhost:${config.port}`);
  if (!app.db.get("SELECT 1 FROM users WHERE role='admin'")) console.log('No administrator yet. Create one with: npm run admin');
});
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    app.server.close(() => { app.db.close(); process.exit(0); });
    app.server.closeIdleConnections();
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
