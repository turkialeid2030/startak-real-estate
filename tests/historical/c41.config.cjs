'use strict';
const path = require('node:path');
const baseURL = 'http://127.0.0.1:4252';
module.exports = {
  testDir: __dirname,
  testMatch: 'c41.spec.cjs',
  outputDir: path.resolve(__dirname, '../../test-results/c41'),
  workers: 2,
  use: { baseURL, serviceWorkers: 'block', actionTimeout: 10000 },
  webServer: {
    command: 'node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4252 --strictPort',
    cwd: path.resolve(__dirname, '../..'),
    url: baseURL,
    reuseExistingServer: false,
  },
  projects: ['chromium', 'firefox', 'webkit'].map(browserName => ({ name: browserName, use: { browserName } })),
};
