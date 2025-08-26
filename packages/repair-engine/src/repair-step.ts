import { Page } from "playwright";
import { SelectorSpec } from "@common/types";
import { resolveLocator } from "@executor/dom";
import { textToBBox } from "@perception/vision";

import { logger } from "@common/pino";

export async function repairStep(page: Page, failedSpec: SelectorSpec, domText: string): Promise<SelectorSpec> {
  logger.info({ failedSpec }, 'Starting selector repair');
  
  // 1. Try fallback selectors first (fastest)
  if (failedSpec.fallback && failedSpec.fallback.length > 0) {
    logger.debug({ fallback: failedSpec.fallback[0] }, 'Trying fallback selector');
    
    // Test the fallback selector
    const testSelector = { prefer: failedSpec.fallback[0] };
    const locator = await resolveLocator(page, testSelector);
    
    if (locator && await locator.count() > 0) {
      logger.info({ selector: failedSpec.fallback[0] }, 'Fallback selector succeeded');
      return { prefer: failedSpec.fallback[0], fallback: failedSpec.fallback.slice(1) };
    }
  }
  
  // 2. Semantic analysis of DOM text (medium speed)
  logger.debug('Attempting semantic DOM analysis');
  const semanticCandidate = generateSemanticSelector(domText, failedSpec);
  if (semanticCandidate) {
    logger.debug({ candidate: semanticCandidate }, 'Generated semantic selector candidate');
    
    const locator = await resolveLocator(page, { prefer: semanticCandidate });
    if (locator && await locator.count() > 0) {
      logger.info({ selector: semanticCandidate }, 'Semantic selector succeeded');
      return { prefer: semanticCandidate, fallback: failedSpec.fallback };
    }
  }
  
  // 3. Vision fallback (slowest, only if enabled)
  if (process.env.VISION_PROVIDER && process.env.VISION_PROVIDER !== 'disabled') {
    logger.debug('Attempting vision-based repair');
    
    try {
      const screenshot = await page.screenshot({ fullPage: true });
      
      // Extract likely target text from the failed selector
      const targetText = extractTargetFromSelector(failedSpec.prefer || '');
      const bbox = await textToBBox(screenshot, targetText || 'button');
      
      if (bbox) {
        logger.info({ bbox, targetText }, 'Vision identified element location');
        
        // Generate selector based on vision result
        // In real implementation, you'd convert bbox to a selector
        // For now, return a generic vision-based selector
        const visionSelector = `[data-vision-target="${targetText}"]`;
        return { 
          prefer: visionSelector, 
          fallback: [failedSpec.prefer || '', ...(failedSpec.fallback || [])] 
        };
      }
    } catch (error) {
      logger.warn({ error }, 'Vision-based repair failed');
    }
  }
  
  // 4. Give up - return original spec unchanged
  logger.warn({ failedSpec }, 'All repair attempts failed');
  return failedSpec;
}

function generateSemanticSelector(domText: string, failedSpec: SelectorSpec): string | null {
  // Extract text content that might help identify the target
  const originalSelector = failedSpec.prefer || '';
  
  // Look for text patterns in the original selector
  const textMatch = originalSelector.match(/text\(["']([^"']+)["']\)/);
  if (textMatch) {
    const targetText = textMatch[1];
    
    // Try variations of text-based selectors
    return `button:has-text("${targetText}")`;
  }
  
  // Look for role-based patterns
  if (originalSelector.includes('button')) {
    return 'button[role="button"], [role="button"]';
  }
  
  // Look for common form elements
  if (originalSelector.includes('input')) {
    return 'input, [role="textbox"]';
  }
  
  return null;
}

function extractTargetFromSelector(selector: string): string | null {
  // Extract meaningful text from selector for vision analysis
  const textMatch = selector.match(/text\(["']([^"']+)["']\)/);
  if (textMatch) return textMatch[1];
  
  const hasTextMatch = selector.match(/has-text\(["']([^"']+)["']\)/);
  if (hasTextMatch) return hasTextMatch[1];
  
  const ariaLabelMatch = selector.match(/aria-label=["']([^"']+)["']/);
  if (ariaLabelMatch) return ariaLabelMatch[1];
  
  return null;
} 