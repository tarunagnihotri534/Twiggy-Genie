import dotenv from 'dotenv';
import path from 'path';
import { createApp } from './app';
import { warmCatalogueCache } from './services/catalogue';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const port = Number(process.env.PORT ?? 4000);
const app = createApp();

const server = app.listen(port, () => {
  console.log(`Twiggy Genie server listening on http://localhost:${port}`);
  warmCatalogueCache();
});

server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;
