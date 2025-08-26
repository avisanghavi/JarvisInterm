import { BrowserWindow, screen } from 'electron';
import { spawn } from 'child_process';
import { logger } from '@jarvis/common';

export interface BrowserContext {
  url: string;
  title: string;
  browser: 'chrome' | 'firefox' | 'safari' | 'edge' | 'unknown';
  windowId?: number;
  tabId?: number;
}

/**
 * Detect the user's current active browser tab and URL
 * This is the key functionality for contextual automation
 */
export class ContextDetector {
  
  async getCurrentBrowserContext(): Promise<BrowserContext> {
    try {
      // Method 1: Try to get URL from active Chrome tab (most common)
      const chromeContext = await this.getChromeActiveTab();
      if (chromeContext.url !== 'unknown') {
        return chromeContext;
      }

      // Method 2: Try Safari if Chrome didn't work
      const safariContext = await this.getSafariActiveTab();
      if (safariContext.url !== 'unknown') {
        return safariContext;
      }

      // Method 3: Try Firefox
      const firefoxContext = await this.getFirefoxActiveTab();
      if (firefoxContext.url !== 'unknown') {
        return firefoxContext;
      }

      // Method 4: Fallback - try to detect from window title
      const titleContext = await this.getContextFromWindowTitle();
      return titleContext;

    } catch (error) {
      logger.error({ error }, 'Failed to detect browser context');
      return {
        url: 'unknown',
        title: 'Unknown',
        browser: 'unknown'
      };
    }
  }

  private async getChromeActiveTab(): Promise<BrowserContext> {
    return new Promise((resolve) => {
      // Use AppleScript to get Chrome's active tab (macOS)
      const script = `
        tell application "Google Chrome"
          if (count of windows) > 0 then
            set activeTab to active tab of front window
            set tabURL to URL of activeTab
            set tabTitle to title of activeTab
            return tabURL & "|||" & tabTitle
          end if
        end tell
      `;

      const proc = spawn('osascript', ['-e', script]);
      let output = '';

      proc.stdout.on('data', (data) => {
        output += data.toString();
      });

      proc.on('close', (code) => {
        if (code === 0 && output.trim()) {
          const [url, title] = output.trim().split('|||');
          resolve({
            url: url || 'unknown',
            title: title || 'Unknown',
            browser: 'chrome'
          });
        } else {
          resolve({
            url: 'unknown',
            title: 'Unknown',
            browser: 'unknown'
          });
        }
      });

      // Timeout after 2 seconds
      setTimeout(() => {
        proc.kill();
        resolve({
          url: 'unknown',
          title: 'Unknown', 
          browser: 'unknown'
        });
      }, 2000);
    });
  }

  private async getSafariActiveTab(): Promise<BrowserContext> {
    return new Promise((resolve) => {
      const script = `
        tell application "Safari"
          if (count of windows) > 0 then
            set activeTab to current tab of front window
            set tabURL to URL of activeTab
            set tabTitle to name of activeTab
            return tabURL & "|||" & tabTitle
          end if
        end tell
      `;

      const proc = spawn('osascript', ['-e', script]);
      let output = '';

      proc.stdout.on('data', (data) => {
        output += data.toString();
      });

      proc.on('close', (code) => {
        if (code === 0 && output.trim()) {
          const [url, title] = output.trim().split('|||');
          resolve({
            url: url || 'unknown',
            title: title || 'Unknown',
            browser: 'safari'
          });
        } else {
          resolve({
            url: 'unknown',
            title: 'Unknown',
            browser: 'unknown'
          });
        }
      });

      setTimeout(() => {
        proc.kill();
        resolve({
          url: 'unknown',
          title: 'Unknown',
          browser: 'unknown'
        });
      }, 2000);
    });
  }

  private async getFirefoxActiveTab(): Promise<BrowserContext> {
    // Firefox is trickier - would need to read from session files or use extension
    // For now, return unknown and implement later if needed
    return {
      url: 'unknown',
      title: 'Unknown',
      browser: 'unknown'
    };
  }

  private async getContextFromWindowTitle(): Promise<BrowserContext> {
    return new Promise((resolve) => {
      // Get the active window title using AppleScript
      const script = `
        tell application "System Events"
          set frontApp to name of first application process whose frontmost is true
          set windowTitle to ""
          try
            set windowTitle to name of first window of application process frontApp
          end try
          return frontApp & "|||" & windowTitle
        end tell
      `;

      const proc = spawn('osascript', ['-e', script]);
      let output = '';

      proc.stdout.on('data', (data) => {
        output += data.toString();
      });

      proc.on('close', (code) => {
        if (code === 0 && output.trim()) {
          const [appName, windowTitle] = output.trim().split('|||');
          
          // Try to extract URL from window title
          let url = 'unknown';
          let browser: BrowserContext['browser'] = 'unknown';

          if (appName.includes('Chrome')) {
            browser = 'chrome';
            url = this.extractUrlFromTitle(windowTitle) || 'unknown';
          } else if (appName.includes('Safari')) {
            browser = 'safari';
            url = this.extractUrlFromTitle(windowTitle) || 'unknown';
          } else if (appName.includes('Firefox')) {
            browser = 'firefox';
            url = this.extractUrlFromTitle(windowTitle) || 'unknown';
          }

          resolve({
            url,
            title: windowTitle || 'Unknown',
            browser
          });
        } else {
          resolve({
            url: 'unknown',
            title: 'Unknown',
            browser: 'unknown'
          });
        }
      });

      setTimeout(() => {
        proc.kill();
        resolve({
          url: 'unknown',
          title: 'Unknown',
          browser: 'unknown'
        });
      }, 2000);
    });
  }

  private extractUrlFromTitle(title: string): string | null {
    // Try to extract URL patterns from browser window titles
    const urlMatch = title.match(/(https?:\/\/[^\s]+)/);
    if (urlMatch) return urlMatch[1];

    // Common patterns in browser titles
    if (title.includes('Gmail')) return 'https://mail.google.com';
    if (title.includes('HubSpot')) return 'https://app.hubspot.com';
    if (title.includes('mail.google.com')) return 'https://mail.google.com';
    if (title.includes('hubspot.com')) return 'https://app.hubspot.com';

    return null;
  }

  /**
   * Get a screenshot of the current active browser for vision analysis
   */
  async captureActiveScreen(): Promise<Buffer> {
    const displays = screen.getAllDisplays();
    const primaryDisplay = displays[0];

    // This would need screen capture permissions
    // For now, return empty buffer
    return Buffer.alloc(0);
  }
} 