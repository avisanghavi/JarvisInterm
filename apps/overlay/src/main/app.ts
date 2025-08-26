import { app, BrowserWindow, ipcMain, globalShortcut } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { upsertSelectorRepair } from '@skill-graph/graph';
import { runMCP } from '@executor/run-mcp';
import { logger } from '@common/pino';
import { setupOrchestrationIPC } from './ipc';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let overlayWindow: BrowserWindow | null = null;

function createOverlayWindow() {
  overlayWindow = new BrowserWindow({
    width: 400,
    height: 600,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, '../preload/preload.js'),
    },
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
  });

  // Load renderer
  if (process.env.NODE_ENV === 'development') {
    overlayWindow.loadURL('http://localhost:3000');
    overlayWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    overlayWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  overlayWindow.on('closed', () => {
    overlayWindow = null;
  });
}

// IPC Handlers for Break-Glass functionality
ipcMain.handle('jarvis:enterBreakGlass', async (event, runId: string, stepIdx: number) => {
  logger.info({ runId, stepIdx }, 'Entering break-glass mode');
  
  // Get the current failure context
  // In a real implementation, you'd fetch this from the skill graph
  return {
    runId,
    stepIdx,
    failedStep: {
      action: 'click',
      selector: { prefer: 'button:text("Create list")' },
      error: 'selector_not_found'
    },
    pageUrl: 'https://app.hubspot.com/contacts',
    screenshot: null // Would include screenshot data
  };
});

ipcMain.handle('jarvis:pickElement', async (event) => {
  logger.info('Starting element picker');
  
  // Inject content script for element picking
  const contentScript = `
    (function() {
      let isPickingElement = false;
      let highlightOverlay = null;
      
      function createHighlight(element) {
        if (highlightOverlay) highlightOverlay.remove();
        
        const rect = element.getBoundingClientRect();
        highlightOverlay = document.createElement('div');
        highlightOverlay.style.cssText = \`
          position: fixed;
          top: \${rect.top}px;
          left: \${rect.left}px;
          width: \${rect.width}px;
          height: \${rect.height}px;
          background: rgba(59, 130, 246, 0.3);
          border: 2px solid #3b82f6;
          pointer-events: none;
          z-index: 999999;
          border-radius: 4px;
        \`;
        document.body.appendChild(highlightOverlay);
      }
      
      function generateSelector(element) {
        // Priority order for robust selectors
        const selectors = [];
        
        // Role-based selector
        const role = element.getAttribute('role');
        if (role) {
          const ariaLabel = element.getAttribute('aria-label');
          if (ariaLabel) {
            selectors.push(\`[role="\${role}"][aria-label="\${ariaLabel}"]\`);
          }
          selectors.push(\`[role="\${role}"]\`);
        }
        
        // Text-based selector
        const text = element.textContent?.trim();
        if (text && text.length < 50) {
          selectors.push(\`:text("\${text}")\`);
          selectors.push(\`button:text("\${text}")\`);
        }
        
        // Data attributes
        const testId = element.getAttribute('data-test') || element.getAttribute('data-testid');
        if (testId) {
          selectors.push(\`[data-test="\${testId}"]\`);
        }
        
        // Name attribute
        const name = element.getAttribute('name');
        if (name) {
          selectors.push(\`[name="\${name}"]\`);
        }
        
        // ID (less preferred but sometimes needed)
        if (element.id && !element.id.match(/[0-9]{6,}/)) {
          selectors.push(\`#\${element.id}\`);
        }
        
        return {
          prefer: selectors[0] || element.tagName.toLowerCase(),
          fallback: selectors.slice(1)
        };
      }
      
      function onMouseOver(event) {
        if (!isPickingElement) return;
        event.preventDefault();
        createHighlight(event.target);
      }
      
      function onMouseClick(event) {
        if (!isPickingElement) return;
        event.preventDefault();
        event.stopPropagation();
        
        isPickingElement = false;
        if (highlightOverlay) highlightOverlay.remove();
        
        const selector = generateSelector(event.target);
        document.removeEventListener('mouseover', onMouseOver);
        document.removeEventListener('click', onMouseClick);
        
        // Send result back to main process
        window.postMessage({
          type: 'ELEMENT_PICKED',
          selector,
          element: {
            tagName: event.target.tagName,
            textContent: event.target.textContent?.trim(),
            attributes: Array.from(event.target.attributes).reduce((acc, attr) => {
              acc[attr.name] = attr.value;
              return acc;
            }, {})
          }
        }, '*');
      }
      
      // Start picking
      isPickingElement = true;
      document.addEventListener('mouseover', onMouseOver);
      document.addEventListener('click', onMouseClick);
      
      // Add instruction overlay
      const instruction = document.createElement('div');
      instruction.textContent = '🎯 Click an element to select it';
      instruction.style.cssText = \`
        position: fixed;
        top: 20px;
        left: 50%;
        transform: translateX(-50%);
        background: #1f2937;
        color: white;
        padding: 12px 24px;
        border-radius: 8px;
        font-family: system-ui;
        font-size: 14px;
        z-index: 999999;
        box-shadow: 0 4px 12px rgba(0,0,0,0.3);
      \`;
      document.body.appendChild(instruction);
      
      setTimeout(() => instruction.remove(), 10000);
    })();
  `;
  
  return { contentScript };
});

ipcMain.handle('jarvis:testCorrection', async (event, stepData: any, newSelector: any) => {
  logger.info({ stepData, newSelector }, 'Testing selector correction');
  
  try {
    // Create a test MCP with just this step
    const testMCP = {
      id: `test_correction_${Date.now()}`,
      platform: 'test',
      goal: 'test_correction',
      steps: [{
        action: stepData.action,
        selector: newSelector,
        value: stepData.value,
        target: stepData.target
      }],
      postconditions: []
    };
    
    const result = await runMCP(testMCP);
    return {
      success: result.status === 'ok',
      error: result.status === 'failed' ? result.details : null
    };
  } catch (error) {
    logger.error({ error }, 'Error testing correction');
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error)
    };
  }
});

ipcMain.handle('jarvis:commitCorrection', async (event, runId: string, stepIdx: number, fromSelector: string, toSelector: any, scope: 'local' | 'global') => {
  logger.info({ runId, stepIdx, fromSelector, toSelector, scope }, 'Committing selector correction');
  
  try {
    const correctionId = upsertSelectorRepair(
      runId,
      stepIdx,
      fromSelector,
      JSON.stringify(toSelector),
      'manual_correction',
      0.95 // High confidence for manual corrections
    );
    
    return { success: true, correctionId };
  } catch (error) {
    logger.error({ error }, 'Error committing correction');
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error)
    };
  }
});

app.whenReady().then(() => {
  // Setup all IPC handlers
  setupOrchestrationIPC();
  
  createOverlayWindow();
  
  // Register global hotkey to toggle overlay
  globalShortcut.register('CommandOrControl+Shift+J', () => {
    if (overlayWindow) {
      if (overlayWindow.isVisible()) {
        overlayWindow.hide();
      } else {
        overlayWindow.show();
        overlayWindow.focus();
      }
    }
  });
  
  logger.info('🚀 Jarvis overlay application ready');
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (overlayWindow === null) {
    createOverlayWindow();
  }
}); 