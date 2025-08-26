import React, { useState } from 'react';
import { CommandInput } from './components/CommandInput';
import { ExecutionResult } from './components/ExecutionResult';
import { BreakGlassPanel } from './components/BreakGlassPanel';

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

export function App() {
  const [lastResult, setLastResult] = useState<CommandResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleCommandResult = (result: CommandResult) => {
    setLastResult(result);
    setError(null);
  };

  const handleCommandError = (errorMessage: string) => {
    setError(errorMessage);
  };

  const handleClearResult = () => {
    setLastResult(null);
    setError(null);
  };

  return (
    <div className="app">
      <div className="main-interface">
        <CommandInput 
          onResult={handleCommandResult} 
          onError={handleCommandError}
        />
        
        {error && (
          <div className="error-banner">
            <div className="error-content">
              <span className="error-icon">⚠️</span>
              <span className="error-message">{error}</span>
              <button onClick={() => setError(null)} className="error-dismiss">×</button>
            </div>
          </div>
        )}
        
        <ExecutionResult 
          result={lastResult} 
          onClear={handleClearResult}
        />
      </div>
      
      <BreakGlassPanel />
    </div>
  );
} 