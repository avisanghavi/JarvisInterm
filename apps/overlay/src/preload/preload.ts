import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('jarvis', {
  // Main orchestration command
  invoke: (channel: string, data: any) => 
    ipcRenderer.invoke(channel, data),
  
  // Context detection
  getCurrentContext: () =>
    ipcRenderer.invoke('jarvis:getCurrentContext'),
  
  // Break-glass functionality
  enterBreakGlass: (runId: string, stepIdx: number) => 
    ipcRenderer.invoke('jarvis:enterBreakGlass', runId, stepIdx),
  
  pickElement: () => 
    ipcRenderer.invoke('jarvis:pickElement'),
  
  testCorrection: (stepData: any, newSelector: any) => 
    ipcRenderer.invoke('jarvis:testCorrection', stepData, newSelector),
  
  commitCorrection: (runId: string, stepIdx: number, fromSelector: string, toSelector: any, scope: 'local' | 'global') => 
    ipcRenderer.invoke('jarvis:commitCorrection', runId, stepIdx, fromSelector, toSelector, scope),
}); 