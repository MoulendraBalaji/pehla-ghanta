import createApp from './app.js';

const port = Number(process.env.PORT || 3000);
const app = createApp();
const server = app.listen(port, '0.0.0.0', () => {
  console.log(`Pehla Ghanta listening on 0.0.0.0:${port}`);
});

function shutdown(signal) {
  console.log(`Received ${signal}, shutting down.`);
  server.close(() => process.exit(0));
  // Drop idle keep-alives so shutdown completes promptly; in-flight work may finish.
  server.closeIdleConnections?.();
  const force = setTimeout(() => process.exit(1), 5000);
  force.unref?.();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
