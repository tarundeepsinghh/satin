// pm2 processes for the Lightsail server. Start once with:
//   pm2 start deploy/ecosystem.config.cjs && pm2 save
// The admin is a static site served straight by nginx, so it has no process here.
// Each app reads its own .env (Node's --env-file), which never leaves the server.
module.exports = {
  apps: [
    {
      name: 'satin-api',
      cwd: './apps/api',
      script: 'dist/main.js',
      node_args: '--env-file=.env',
      instances: 1, // one instance: the hourly reminder job must run once
      max_memory_restart: '400M',
      env: { NODE_ENV: 'production' },
    },
    {
      name: 'satin-web',
      cwd: './apps/web',
      script: 'dist/server/entry.mjs',
      node_args: '--env-file=.env',
      max_memory_restart: '300M',
      env: { NODE_ENV: 'production', HOST: '127.0.0.1', PORT: '4321' },
    },
  ],
};
