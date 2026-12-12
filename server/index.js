 import 'dotenv/config';
 import { createApp } from './app.js';
import { port, clientUrl } from './config.js';

const app = createApp(clientUrl);

app.listen(port, (error) => {
  if (error) {
    console.error('WorkPulse API failed to start:', error.message);
    process.exitCode = 1;
    return;
  }

  console.log(`WorkPulse API: http://localhost:${port}/health`);
});