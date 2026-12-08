import express from 'express';
import cors from 'cors';

export function createApp(clientUrl) {
  const app = express();

  app.use(cors({ origin: [clientUrl] }));
  app.use(express.json());

  app.get('/health', (req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  return app;
}