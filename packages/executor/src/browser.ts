import { chromium, Browser, Page, BrowserContext } from "playwright";
import path from "node:path";
import fs from "node:fs";

export async function getPage(opts: { browserEndpoint?: string } = {}): Promise<{ browser: Browser; page: Page }> {
  if (process.env.BROWSER_MODE === "local" || !opts.browserEndpoint) {
    // Use persistent context for session reuse
    const userDataDir = path.join(process.cwd(), "var", "cache", "chrome-profile");
    fs.mkdirSync(userDataDir, { recursive: true });

    // Launch persistent context to save cookies, sessions, etc.
    const context = await chromium.launchPersistentContext(userDataDir, {
      headless: process.env.NODE_ENV === "test" ? true : false,
      viewport: { width: 1400, height: 900 },
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage'
      ]
    });
    
    const page = await context.newPage();
    // Return context as browser for API compatibility
    return { browser: context as unknown as Browser, page };
  }
  
  // Stub: In real life, connect to Browserless/Onkernel endpoint.
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  return { browser, page };
} 