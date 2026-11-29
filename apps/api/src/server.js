import { createApp } from './app.js';

try {
  const app = await createApp();
  const port = Number(process.env.PORT || 4000);
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`Ricoz DEMO API: http://localhost:${port} | storage: ${app.locals.store.mode}`);
    if (app.locals.store.mode === 'memory')
      console.log(
        'In-memory demo: data resets when the API restarts. Set MONGODB_URI for persistence.',
      );
  });
  const stop = () =>
    server.close(async () => {
      await app.locals.store.close();
      process.exit(0);
    });
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
} catch (error) {
  console.error('Startup failed:', error.message);
  process.exit(1);
}
