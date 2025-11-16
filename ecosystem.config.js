module.exports = {
  apps: [
    {
      name: 'whatsapp-service',
      script: './server.js',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'development',
        PORT: 3000,
      },
      env_production: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
      error_file: './logs/error.log',
      out_file: './logs/out.log',
      log_file: './logs/combined.log',
      time_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
      autorestart: true,
      watch: false,
      ignore_watch: ['node_modules', 'logs', '.wadata'],
      max_memory_restart: '500M',
      max_restarts: 10,
      min_uptime: '30s',
      listen_timeout: 10000,
      kill_timeout: 10000,
    }
  ]
};