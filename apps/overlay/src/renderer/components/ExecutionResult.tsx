import React from 'react';
import './ExecutionResult.css';

interface CommandResult {
  runId: string;
  intent: {
    platform: string;
    goal: string;
    slots: Record<string, any>;
  };
  mcp: {
    id: string;
    goal: string;
    steps: Array<{ action: string; selector?: any; value?: string; target?: string }>;
  };
  result: {
    status: 'ok' | 'failed';
    details?: any;
  };
  performance: {
    parse_ms: number;
    plan_ms: number;
    execute_ms: number;
    total_ms: number;
  };
  corrections_applied: number;
}

interface ExecutionResultProps {
  result: CommandResult | null;
  onClear: () => void;
}

export function ExecutionResult({ result, onClear }: ExecutionResultProps) {
  if (!result) {
    return (
      <div className="execution-result-empty">
        <div className="empty-state">
          <div className="empty-icon">🤖</div>
          <h3>Ready to help!</h3>
          <p>Enter a command above to see execution details here.</p>
        </div>
      </div>
    );
  }

  const isSuccess = result.result.status === 'ok';
  const isWithinBudget = result.performance.total_ms < 5000;

  return (
    <div className="execution-result-container">
      <div className="result-header">
        <div className="result-status">
          <span className={`status-indicator ${isSuccess ? 'success' : 'failed'}`}>
            {isSuccess ? '✅' : '❌'}
          </span>
          <div className="result-info">
            <div className="result-title">
              {isSuccess ? 'Command Completed' : 'Command Failed'}
            </div>
            <div className="result-meta">
              Run ID: <code>{result.runId}</code>
            </div>
          </div>
        </div>
        <button onClick={onClear} className="clear-button">
          Clear
        </button>
      </div>

      <div className="result-content">
        {/* Intent Section */}
        <div className="result-section">
          <h4>🎯 Parsed Intent</h4>
          <div className="intent-details">
            <div><strong>Platform:</strong> {result.intent.platform}</div>
            <div><strong>Goal:</strong> {result.intent.goal}</div>
            {Object.keys(result.intent.slots).length > 0 && (
              <div><strong>Parameters:</strong> {JSON.stringify(result.intent.slots, null, 2)}</div>
            )}
          </div>
        </div>

        {/* MCP Section */}
        <div className="result-section">
          <h4>📋 Generated MCP</h4>
          <div className="mcp-details">
            <div><strong>ID:</strong> <code>{result.mcp.id}</code></div>
            <div><strong>Steps:</strong> {result.mcp.steps.length}</div>
            {result.corrections_applied > 0 && (
              <div className="corrections-applied">
                <strong>🔧 Corrections Applied:</strong> {result.corrections_applied}
              </div>
            )}
          </div>
          
          <details className="mcp-steps">
            <summary>View Steps ({result.mcp.steps.length})</summary>
            <div className="steps-list">
              {result.mcp.steps.map((step, index) => (
                <div key={index} className="step-item">
                  <div className="step-index">{index + 1}</div>
                  <div className="step-details">
                    <div><strong>Action:</strong> {step.action}</div>
                    {step.selector && (
                      <div><strong>Selector:</strong> <code>{step.selector.prefer}</code></div>
                    )}
                    {step.value && (
                      <div><strong>Value:</strong> <code>{step.value}</code></div>
                    )}
                    {step.target && (
                      <div><strong>Target:</strong> <code>{step.target}</code></div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </details>
        </div>

        {/* Performance Section */}
        <div className="result-section">
          <h4>⏱️ Performance</h4>
          <div className="performance-metrics">
            <div className="metric">
              <span className="metric-label">Parse:</span>
              <span className="metric-value">{result.performance.parse_ms}ms</span>
            </div>
            <div className="metric">
              <span className="metric-label">Plan:</span>
              <span className="metric-value">{result.performance.plan_ms}ms</span>
            </div>
            <div className="metric">
              <span className="metric-label">Execute:</span>
              <span className="metric-value">{result.performance.execute_ms}ms</span>
            </div>
            <div className="metric total">
              <span className="metric-label">Total:</span>
              <span className={`metric-value ${isWithinBudget ? 'good' : 'slow'}`}>
                {result.performance.total_ms}ms
              </span>
            </div>
          </div>
          <div className="performance-status">
            {isWithinBudget ? (
              <span className="budget-ok">✅ Within performance budget</span>
            ) : (
                             <span className="budget-exceeded">⚠️ Exceeded performance budget (&gt;5s)</span>
            )}
          </div>
        </div>

        {/* Error Details */}
        {!isSuccess && result.result.details && (
          <div className="result-section error">
            <h4>❌ Error Details</h4>
            <div className="error-details">
              {result.result.details.code && (
                <div><strong>Code:</strong> <code>{result.result.details.code}</code></div>
              )}
              <div><strong>Message:</strong> {result.result.details.message || 'Unknown error'}</div>
              {result.result.details.step_index !== undefined && (
                <div><strong>Failed Step:</strong> {result.result.details.step_index + 1}</div>
              )}
              {result.result.details.selector && (
                <div><strong>Failed Selector:</strong> <code>{result.result.details.selector}</code></div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
} 