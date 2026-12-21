// pm2 실행 설정 — server 폴더에서: npm run build → pm2 start ecosystem.config.cjs → pm2 save
module.exports = {
  apps: [
    {
      name: 'ochi-api',
      cwd: __dirname,
      script: 'dist/index.js',
      instances: 1,
      autorestart: true,
      max_restarts: 20,
      restart_delay: 5000,
      max_memory_restart: '300M',
      out_file: './logs/out.log',
      error_file: './logs/error.log',
      time: true,
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};
