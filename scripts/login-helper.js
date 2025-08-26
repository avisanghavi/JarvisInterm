#!/usr/bin/env node
/**
 * One-time helper script to login to Gmail manually
 * This will save the session in var/cache/chrome-profile for reuse
 */

import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const userDataDir = path.join(__dirname, '..', 'var', 'cache', 'chrome-profile');

async function openLoginBrowser() {
  console.log('🚀 Opening browser for manual login...');
  console.log('📁 Profile will be saved to:', userDataDir);
  
  fs.mkdirSync(userDataDir, { recursive: true });
  
  const context = await chromium.launchPersistentContext(userDataDir, {
    headless: false,
    viewport: { width: 1400, height: 900 }
  });
  
  const page = await context.newPage();
  
  console.log('🌐 Navigating to Gmail...');
  await page.goto('https://mail.google.com');
  
  console.log('');
  console.log('👆 Please login manually in the browser window that opened');
  console.log('📧 After logging in, you can close the browser');
  console.log('🔄 Future runs will reuse this authenticated session');
  console.log('');
  console.log('Press Ctrl+C to close this script after login is complete.');
  
  // Keep the script running
  process.on('SIGINT', async () => {
    console.log('\n👋 Closing browser and saving session...');
    await context.close();
    console.log('✅ Session saved! You can now run automation with saved login.');
    process.exit(0);
  });
  
  // Keep alive
  setInterval(() => {}, 1000);
}

openLoginBrowser().catch(console.error); 