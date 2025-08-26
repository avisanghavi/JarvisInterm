import React, { useState, useEffect } from 'react';
import './CommandInput.css';

interface CommandResult {
  runId: string;
  intent: any;
  mcp: any;
  result: any;
  performance: {
    parse_ms: number;
    plan_ms: number;
    execute_ms: number;
    total_ms: number;
  };
  corrections_applied: number;
}

interface CommandInputProps {
  onResult: (result: CommandResult) => void;
  onError?: (error: string) => void;
}

declare global {
  interface Window {
    jarvis: {
      invoke: (channel: string, data: any) => Promise<any>;
      enterBreakGlass: (runId: string, stepIdx: number) => Promise<any>;
      pickElement: () => Promise<{ contentScript: string }>;
      testCorrection: (stepData: any, newSelector: any) => Promise<{ success: boolean; error?: any }>;
      commitCorrection: (runId: string, stepIdx: number, fromSelector: string, toSelector: any, scope: 'local' | 'global') => Promise<{ success: boolean; correctionId?: string }>;
    };
  }
}

interface BrowserContext {
  url: string;
  title: string;
  browser: string;
}

export function CommandInput({ onResult, onError }: CommandInputProps) {
  const [prompt, setPrompt] = useState("");
  const [isExecuting, setIsExecuting] = useState(false);
  const [context, setContext] = useState<BrowserContext | null>(null);
  const [isDetecting, setIsDetecting] = useState(false);

  // Auto-detect browser context when component mounts
  useEffect(() => {
    detectCurrentContext();
  }, []);

  const detectCurrentContext = async () => {
    setIsDetecting(true);
    try {
      const detectedContext = await window.jarvis.invoke("jarvis:getCurrentContext", {});
      setContext(detectedContext);
      console.log('🔍 Detected browser context:', detectedContext);
    } catch (error) {
      console.warn('Could not detect browser context:', error);
      setContext({
        url: 'unknown',
        title: 'Unknown Page',
        browser: 'unknown'
      });
    } finally {
      setIsDetecting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!prompt.trim()) return;
    if (isExecuting) return;
    
    setIsExecuting(true);
    
    try {
      // Don't send URL - let the system auto-detect
      const request = { 
        nl: prompt.trim()
        // url will be auto-detected by the IPC handler
      };
      
      console.log('🚀 Executing contextual command:', { 
        command: request.nl, 
        context: context 
      });
      
      const result = await window.jarvis.invoke("jarvis:nlCommand", request);
      
      console.log('✅ Command completed:', result);
      onResult(result);
      setPrompt("");
      
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error('❌ Command failed:', errorMessage);
      
      if (onError) {
        onError(errorMessage);
      }
    } finally {
      setIsExecuting(false);
    }
  };

  const exampleCommands = [
    "Create a new list in HubSpot",
    "Draft an email to john@example.com",
    "Send a follow-up email about the meeting",
    "Create a contact list for recent website visitors",
    "Compose a thank you email"
  ];

  const handleExampleClick = (example: string) => {
    setPrompt(example);
  };

  const getContextDisplay = () => {
    if (isDetecting) return "🔍 Detecting...";
    if (!context || context.url === 'unknown') return "❓ Unknown Page";
    
    if (context.url.includes('mail.google.com')) return "📧 Gmail";
    if (context.url.includes('hubspot.com')) return "📊 HubSpot";
    if (context.url.includes('localhost')) return "🧪 Local";
    
    try {
      const domain = new URL(context.url).hostname;
      return `🌐 ${domain}`;
    } catch {
      return "🌐 Web Page";
    }
  };

  const getContextualExamples = () => {
    if (!context || context.url === 'unknown') {
      return [
        "Create a new list",
        "Draft an email", 
        "Send a follow-up message",
        "Update this contact",
        "Save this information"
      ];
    }
    
    if (context.url.includes('mail.google.com')) {
      return [
        "Draft an email to john@example.com",
        "Reply to this email", 
        "Forward this email to my team",
        "Create a draft about the meeting",
        "Send a thank you email"
      ];
    }
    
    if (context.url.includes('hubspot.com')) {
      return [
        "Create a new contact list",
        "Add this person as a contact",
        "Create a deal from this conversation", 
        "Update the contact information",
        "Schedule a follow-up task"
      ];
    }
    
    return [
      "Click the submit button",
      "Fill out this form",
      "Save the current information",
      "Navigate to the next page",
      "Extract data from this page"
    ];
  };

  return (
    <div className="command-input-container">
      <div className="command-input-header">
        <h3>🤖 Jarvis Command Center</h3>
        <div className="context-display">
          <div className="context-info">
            <span className="context-label">Current page:</span>
            <span className="context-value">{getContextDisplay()}</span>
          </div>
          <button 
            onClick={detectCurrentContext} 
            disabled={isDetecting}
            className="refresh-context-btn"
            title="Refresh page detection"
          >
            🔄
          </button>
        </div>
      </div>
      
      <form onSubmit={handleSubmit} className="command-form">
        <div className="input-row">
          <input 
            value={prompt} 
            onChange={e => setPrompt(e.target.value)}
            placeholder={context?.url?.includes('hubspot.com') ? 
              "Create a new contact list..." : 
              context?.url?.includes('mail.google.com') ? 
              "Draft an email to..." : 
              "What would you like me to do?"}
            disabled={isExecuting}
            className="command-input"
          />
          <button 
            type="submit" 
            disabled={isExecuting || !prompt.trim()}
            className={`run-button ${isExecuting ? 'executing' : ''}`}
          >
            {isExecuting ? '🔄' : '▶️'}
          </button>
        </div>
      </form>
      
      <div className="examples-section">
        <h4>💡 Try these contextual commands:</h4>
        <div className="example-commands">
          {getContextualExamples().map((example, index) => (
            <button
              key={index}
              onClick={() => handleExampleClick(example)}
              className="example-button"
              disabled={isExecuting}
            >
              {example}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
} 