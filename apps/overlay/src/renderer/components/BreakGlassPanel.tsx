import React, { useState, useEffect } from 'react';
import './BreakGlassPanel.css';

interface FailureContext {
  runId: string;
  stepIdx: number;
  failedStep: {
    action: string;
    selector: { prefer?: string; fallback?: string[] };
    value?: string;
    target?: string;
    error: string;
  };
  pageUrl: string;
  screenshot: string | null;
}

interface SelectorCandidate {
  prefer: string;
  fallback: string[];
}

// Remove duplicate jarvis interface - it's defined in CommandInput.tsx

export function BreakGlassPanel() {
  const [isActive, setIsActive] = useState(false);
  const [context, setContext] = useState<FailureContext | null>(null);
  const [selectedElement, setSelectedElement] = useState<SelectorCandidate | null>(null);
  const [isPickingElement, setIsPickingElement] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; error?: any } | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);

  // Simulate a failure to show the panel
  useEffect(() => {
    // In real implementation, this would be triggered by the executor
    const simulateFailure = async () => {
      const mockContext = await window.jarvis.enterBreakGlass('run_123', 2);
      setContext(mockContext);
      setIsActive(true);
    };
    
    setTimeout(simulateFailure, 2000);
  }, []);

  const handlePickElement = async () => {
    try {
      setIsPickingElement(true);
      const { contentScript } = await window.jarvis.pickElement();
      
      // In real implementation, you'd inject this into the target page
      console.log('Content script to inject:', contentScript);
      
      // Simulate element selection after 3 seconds
      setTimeout(() => {
        const mockSelector: SelectorCandidate = {
          prefer: '[role="button"][aria-label="Create contact list"]',
          fallback: [
            'button:text("Create list")',
            '[data-test="create-list-btn"]',
            'button[class*="create"]'
          ]
        };
        setSelectedElement(mockSelector);
        setIsPickingElement(false);
      }, 3000);
      
    } catch (error) {
      console.error('Error picking element:', error);
      setIsPickingElement(false);
    }
  };

  const handleTestCorrection = async () => {
    if (!context || !selectedElement) return;
    
    try {
      setIsTesting(true);
      setTestResult(null);
      
      const result = await window.jarvis.testCorrection(
        context.failedStep,
        selectedElement
      );
      
      setTestResult(result);
    } catch (error) {
      console.error('Error testing correction:', error);
      setTestResult({ success: false, error });
    } finally {
      setIsTesting(false);
    }
  };

  const handleCommitCorrection = async (scope: 'local' | 'global') => {
    if (!context || !selectedElement) return;
    
    try {
      setIsCommitting(true);
      
      const result = await window.jarvis.commitCorrection(
        context.runId,
        context.stepIdx,
        context.failedStep.selector.prefer || '',
        selectedElement,
        scope
      );
      
      if (result.success) {
        setIsActive(false);
        setContext(null);
        setSelectedElement(null);
        setTestResult(null);
      }
    } catch (error) {
      console.error('Error committing correction:', error);
    } finally {
      setIsCommitting(false);
    }
  };

  if (!isActive || !context) {
    return (
      <div className="break-glass-minimized">
        <div className="status-indicator">🤖 Jarvis</div>
      </div>
    );
  }

  return (
    <div className="break-glass-panel">
      <div className="panel-header">
        <h3>🚨 Break Glass Mode</h3>
        <button 
          className="close-btn"
          onClick={() => setIsActive(false)}
        >
          ×
        </button>
      </div>

      <div className="failure-context">
        <div className="failure-info">
          <strong>Failed Step:</strong> {context.failedStep.action}
        </div>
        <div className="failed-selector">
          <strong>Selector:</strong> 
          <code>{context.failedStep.selector.prefer}</code>
        </div>
        <div className="error-message">
          <strong>Error:</strong> {context.failedStep.error}
        </div>
        <div className="page-url">
          <strong>Page:</strong> {context.pageUrl}
        </div>
      </div>

      <div className="correction-workflow">
        <div className="step">
          <button 
            className={`pick-element-btn ${isPickingElement ? 'picking' : ''}`}
            onClick={handlePickElement}
            disabled={isPickingElement}
          >
            {isPickingElement ? '🎯 Click an element...' : '🎯 Pick Element'}
          </button>
        </div>

        {selectedElement && (
          <div className="selected-element">
            <h4>Selected Element:</h4>
            <div className="selector-info">
              <div><strong>Prefer:</strong> <code>{selectedElement.prefer}</code></div>
              {selectedElement.fallback.length > 0 && (
                <div><strong>Fallbacks:</strong>
                  {selectedElement.fallback.map((fallback, idx) => (
                    <div key={idx}><code>{fallback}</code></div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {selectedElement && (
          <div className="step">
            <button 
              className="test-btn"
              onClick={handleTestCorrection}
              disabled={isTesting}
            >
              {isTesting ? '🔄 Testing...' : '🧪 Test Step'}
            </button>
          </div>
        )}

        {testResult && (
          <div className={`test-result ${testResult.success ? 'success' : 'error'}`}>
            {testResult.success ? (
              <div className="success-message">✅ Selector works!</div>
            ) : (
              <div className="error-message">
                ❌ Test failed: {testResult.error?.message || 'Unknown error'}
              </div>
            )}
          </div>
        )}

        {testResult?.success && (
          <div className="commit-actions">
            <button 
              className="commit-btn local"
              onClick={() => handleCommitCorrection('local')}
              disabled={isCommitting}
            >
              💾 Save (Local)
            </button>
            <button 
              className="commit-btn global"
              onClick={() => handleCommitCorrection('global')}
              disabled={isCommitting}
            >
              🌍 Save (Global)
            </button>
          </div>
        )}
      </div>
    </div>
  );
} 