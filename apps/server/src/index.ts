import dotenv from 'dotenv';
import path from 'path';
import { createApp } from './app';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const port = Number(process.env.PORT ?? 4000);
const app = createApp();

app.listen(port, () => {
  console.log(`Twiggy Genie server listening on http://localhost:${port}`);
});
