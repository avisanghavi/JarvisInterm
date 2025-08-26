import { spawn } from 'child_process';
import { logger } from '@jarvis/common';
import type { MCP } from '@jarvis/common';

export interface InjectionResult {
  success: boolean;
  error?: string;
  data?: any;
}

/**
 * Injects and executes MCPs in the user's current browser tab
 * instead of opening a new browser window
 */
export class BrowserInjector {
  
  /**
   * Execute an MCP on the user's current Chrome tab
   */
  async executeOnCurrentTab(mcp: MCP, context: { url: string; browser: string }): Promise<InjectionResult> {
    logger.info({ 
      mcp_id: mcp.id, 
      target_url: context.url, 
      browser: context.browser 
    }, 'Executing MCP on current browser tab');

    try {
      if (context.browser === 'chrome') {
        return await this.executeChromeTabMCP(mcp, context.url);
      } else if (context.browser === 'safari') {
        return await this.executeSafariTabMCP(mcp, context.url);
      } else {
        return {
          success: false,
          error: `Browser ${context.browser} not supported for injection`
        };
      }
    } catch (error) {
      logger.error({ error, mcp_id: mcp.id }, 'MCP injection failed');
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }

  private async executeChromeTabMCP(mcp: MCP, url: string): Promise<InjectionResult> {
    // Generate JavaScript code to execute the MCP steps
    const mcpScript = this.generateMCPScript(mcp);
    
    // Use AppleScript to inject JavaScript into Chrome's active tab
    const injectionScript = `
      tell application "Google Chrome"
        set activeTab to active tab of front window
        execute activeTab javascript "${mcpScript.replace(/"/g, '\\"')}"
      end tell
    `;

    return new Promise((resolve) => {
      const proc = spawn('osascript', ['-e', injectionScript]);
      let output = '';
      let error = '';

      proc.stdout.on('data', (data) => {
        output += data.toString();
      });

      proc.stderr.on('data', (data) => {
        error += data.toString();
      });

      proc.on('close', (code) => {
        if (code === 0) {
          logger.info({ mcp_id: mcp.id }, 'Chrome tab injection successful');
          resolve({
            success: true,
            data: output.trim() || null
          });
        } else {
          logger.error({ mcp_id: mcp.id, error }, 'Chrome tab injection failed');
          resolve({
            success: false,
            error: error || 'AppleScript execution failed'
          });
        }
      });

      // Timeout after 30 seconds
      setTimeout(() => {
        proc.kill();
        resolve({
          success: false,
          error: 'Injection timeout'
        });
      }, 30000);
    });
  }

  private async executeSafariTabMCP(mcp: MCP, url: string): Promise<InjectionResult> {
    const mcpScript = this.generateMCPScript(mcp);
    
    const injectionScript = `
      tell application "Safari"
        do JavaScript "${mcpScript.replace(/"/g, '\\"')}" in current tab of front window
      end tell
    `;

    return new Promise((resolve) => {
      const proc = spawn('osascript', ['-e', injectionScript]);
      let output = '';
      let error = '';

      proc.stdout.on('data', (data) => {
        output += data.toString();
      });

      proc.stderr.on('data', (data) => {
        error += data.toString();
      });

      proc.on('close', (code) => {
        if (code === 0) {
          resolve({
            success: true,
            data: output.trim() || null
          });
        } else {
          resolve({
            success: false,
            error: error || 'Safari injection failed'
          });
        }
      });

      setTimeout(() => {
        proc.kill();
        resolve({
          success: false,
          error: 'Injection timeout'
        });
      }, 30000);
    });
  }

  /**
   * Generate JavaScript code that executes MCP steps directly in the browser
   */
  private generateMCPScript(mcp: MCP): string {
    const steps = mcp.steps.map((step, index) => {
      switch (step.action) {
        case 'click':
          return `
            // Step ${index + 1}: Click ${step.selector?.prefer}
            try {
              const element = document.querySelector('${step.selector?.prefer}');
              if (element) {
                element.click();
                console.log('✅ Clicked: ${step.selector?.prefer}');
                await new Promise(resolve => setTimeout(resolve, 500));
              } else {
                throw new Error('Element not found: ${step.selector?.prefer}');
              }
            } catch (e) {
              console.error('❌ Click failed:', e.message);
            }
          `;
          
        case 'type':
          return `
            // Step ${index + 1}: Type into ${step.selector?.prefer}
            try {
              const element = document.querySelector('${step.selector?.prefer}');
              if (element) {
                element.focus();
                element.value = '${step.value || ''}';
                element.dispatchEvent(new Event('input', { bubbles: true }));
                console.log('✅ Typed into: ${step.selector?.prefer}');
                await new Promise(resolve => setTimeout(resolve, 300));
              } else {
                throw new Error('Element not found: ${step.selector?.prefer}');
              }
            } catch (e) {
              console.error('❌ Type failed:', e.message);
            }
          `;
          
        case 'navigate':
          // Skip navigation since we're already on the page
          return `console.log('ℹ️ Skipping navigation (already on page)');`;
          
        default:
          return `console.log('⚠️ Unknown action: ${step.action}');`;
      }
    });

    // Wrap everything in an async function with error handling
    return `
      (async function executeMCP() {
        console.log('🤖 Jarvis executing MCP: ${mcp.id}');
        console.log('🎯 Goal: ${mcp.goal}');
        
        try {
          ${steps.join('\n')}
          
          // Check postconditions
          ${this.generatePostconditionChecks(mcp)}
          
          console.log('✅ MCP execution completed successfully');
          return { status: 'ok', mcp_id: '${mcp.id}' };
          
        } catch (error) {
          console.error('❌ MCP execution failed:', error.message);
          return { status: 'failed', error: error.message, mcp_id: '${mcp.id}' };
        }
      })();
    `;
  }

  private generatePostconditionChecks(mcp: MCP): string {
    if (!mcp.postconditions || mcp.postconditions.length === 0) {
      return 'console.log("ℹ️ No postconditions to check");';
    }

    const checks = mcp.postconditions.map((pc, index) => {
      switch (pc.type) {
        case 'dom-contains':
          return `
            // Postcondition ${index + 1}: Check for ${pc.query}
            if (!document.body.textContent.includes('${pc.query?.replace(/text='([^']+)'/, '$1') || ''}')) {
              console.warn('⚠️ Postcondition failed: ${pc.query}');
            } else {
              console.log('✅ Postcondition passed: ${pc.query}');
            }
          `;
          
        case 'url-contains':
          return `
            // Postcondition ${index + 1}: Check URL contains ${pc.value}
            if (!window.location.href.includes('${pc.value || ''}')) {
              console.warn('⚠️ Postcondition failed: URL should contain ${pc.value}');
            } else {
              console.log('✅ Postcondition passed: URL contains ${pc.value}');
            }
          `;
          
        default:
          return `console.log('⚠️ Unknown postcondition type: ${pc.type}');`;
      }
    });

    return checks.join('\n');
  }

  private async getContextFromWindowTitle(): Promise<BrowserContext> {
    // Fallback method using window title detection
    return new Promise((resolve) => {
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
          
          let url = 'unknown';
          let browser: BrowserContext['browser'] = 'unknown';

          // Detect browser and try to infer URL from title
          if (appName.includes('Google Chrome')) {
            browser = 'chrome';
          } else if (appName.includes('Safari')) {
            browser = 'safari';
          } else if (appName.includes('Firefox')) {
            browser = 'firefox';
          }

          // Try to infer URL from common patterns in titles
          if (windowTitle.includes('Gmail') || windowTitle.includes('mail.google.com')) {
            url = 'https://mail.google.com';
          } else if (windowTitle.includes('HubSpot') || windowTitle.includes('hubspot.com')) {
            url = 'https://app.hubspot.com';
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
} 