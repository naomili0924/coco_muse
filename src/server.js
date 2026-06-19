import { createApp } from './app.js';
import { config } from './config.js';
import { createStore } from './db.js';
import { createSquareClient } from './square.js';

const settings = config();
const store = createStore(settings.databaseUrl, settings.couponSecret);
const square = createSquareClient(settings.square);
const app = createApp({ config: settings, store, square });

const server = app.listen(settings.port, () => {
  console.log(`Coco Muse checkout listening on http://localhost:${settings.port}`);
});

async function shutdown() {
  server.close();
  await store.pool.end();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
