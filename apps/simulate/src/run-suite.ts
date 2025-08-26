import fs from 'node:fs';
import path from 'node:path';
import { chromium, Browser, Page } from 'playwright';
import { resolveLocator } from '@executor/dom';
import { logger } from '@common/pino';

interface MutationConfig {
  name: string;
  mutate: (html: string) => string;
  description: string;
}

// Common DOM mutations that break selectors in the wild
const MUTATIONS: MutationConfig[] = [
  {
    name: 'rename_text',
    description: 'Change button text slightly',
    mutate: (html: string) => 
      html.replace(/Create list/g, 'Create new list')
        .replace(/Compose/g, 'New message')
  },
  
  {
    name: 'add_wrapper',
    description: 'Wrap buttons in extra divs',
    mutate: (html: string) => 
      html.replace(/<button([^>]*)>/g, '<div class="wrapper"><button$1>')
        .replace(/<\/button>/g, '</button></div>')
  },
  
  {
    name: 'duplicate_candidates',
    description: 'Add duplicate elements with different visibility',
    mutate: (html: string) => 
      html.replace(/<button([^>]*?)>([^<]+)<\/button>/g, 
        `<button$1 style="display:none;">$2</button><button$1>$2</button>`)
  },
  
  {
    name: 'reparent_elements',
    description: 'Move buttons to different containers',
    mutate: (html: string) => {
      // Move buttons into a new container
      const buttonPattern = /<button[^>]*>[^<]*<\/button>/g;
      const buttons = html.match(buttonPattern) || [];
      let mutated = html.replace(buttonPattern, '');
      
      if (buttons.length > 0) {
        const newContainer = `<div class="relocated-buttons">${buttons.join('')}</div>`;
        mutated = mutated.replace('</body>', `${newContainer}</body>`);
      }
      
      return mutated;
    }
  },
  
  {
    name: 'attribute_changes',
    description: 'Change IDs, classes, and attributes',
    mutate: (html: string) => 
      html.replace(/id="([^"]+)"/g, 'id="$1_v2"')
        .replace(/class="([^"]+)"/g, 'class="$1 updated"')
        .replace(/data-test="([^"]+)"/g, 'data-testid="$1"')
  }
];

interface SelectorTest {
  name: string;
  selectors: Array<{ prefer?: string; fallback?: string[] }>;
  expectedCount: number; // How many matching elements we expect
}

// Test selectors from our fixtures
const SELECTOR_TESTS: SelectorTest[] = [
  {
    name: 'Gmail Compose Button',
    selectors: [
      { prefer: 'button:text("Compose")', fallback: ['button:text("New message")', '#compose-btn'] },
      { prefer: 'button[id="compose-btn"]', fallback: ['button:contains("Compose")'] }
    ],
    expectedCount: 1
  },
  {
    name: 'HubSpot Create List Button', 
    selectors: [
      { prefer: 'button:text("Create list")', fallback: ['button:text("Create new list")', '[data-test="create-list"]'] },
      { prefer: '[data-test="create-list"]', fallback: ['button:contains("Create")'] }
    ],
    expectedCount: 1
  }
];

class MutationTestSuite {
  private browser: Browser | null = null;
  private results: Array<{
    fixture: string;
    mutation: string;
    selectorTest: string;
    success: boolean;
    error?: string;
    recoveryMethod?: string;
  }> = [];

  async setup() {
    this.browser = await chromium.launch({ headless: true });
    logger.info('🧪 Mutation test suite initialized');
  }

  async cleanup() {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }

  async loadFixtures(): Promise<Array<{ name: string; content: string }>> {
    const fixturesDir = path.join(process.cwd(), 'tests/fixtures/dom');
    const fixtures: Array<{ name: string; content: string }> = [];
    
    // Recursively find all HTML files
    const findHtmlFiles = (dir: string, basePath = ''): string[] => {
      const entries = fs.readdirSync(dir);
      const files: string[] = [];
      
      for (const entry of entries) {
        const fullPath = path.join(dir, entry);
        const relativePath = path.join(basePath, entry);
        
        if (fs.statSync(fullPath).isDirectory()) {
          files.push(...findHtmlFiles(fullPath, relativePath));
        } else if (entry.endsWith('.html')) {
          files.push(relativePath);
        }
      }
      
      return files;
    };
    
    const htmlFiles = findHtmlFiles(fixturesDir);
    
    for (const file of htmlFiles) {
      const content = fs.readFileSync(path.join(fixturesDir, file), 'utf-8');
      fixtures.push({ name: file, content });
    }
    
    logger.info({ count: fixtures.length }, 'Loaded fixtures');
    return fixtures;
  }

  async testSelectorResilience(page: Page, selector: any, expectedCount: number): Promise<{
    success: boolean;
    actualCount: number;
    recoveryMethod?: string;
  }> {
    try {
      // Try primary selector
      const locator = await resolveLocator(page, selector);
      if (locator) {
        const count = await locator.count();
        return {
          success: count === expectedCount && count > 0,
          actualCount: count,
          recoveryMethod: 'primary_selector'
        };
      }

      // If primary fails, try fallbacks
      if (selector.fallback && selector.fallback.length > 0) {
        for (let i = 0; i < selector.fallback.length; i++) {
          const fallbackSelector = { prefer: selector.fallback[i] };
          const fallbackLocator = await resolveLocator(page, fallbackSelector);
          
          if (fallbackLocator) {
            const count = await fallbackLocator.count();
            if (count === expectedCount && count > 0) {
              return {
                success: true,
                actualCount: count,
                recoveryMethod: `fallback_${i}`
              };
            }
          }
        }
      }

      return {
        success: false,
        actualCount: 0
      };
      
    } catch (error) {
      return {
        success: false,
        actualCount: 0
      };
    }
  }

  async runMutationTests() {
    if (!this.browser) throw new Error('Browser not initialized');
    
    const fixtures = await this.loadFixtures();
    let totalTests = 0;
    let passedTests = 0;
    
    for (const fixture of fixtures) {
      logger.info({ fixture: fixture.name }, 'Testing fixture');
      
      for (const mutation of MUTATIONS) {
        logger.debug({ mutation: mutation.name }, 'Applying mutation');
        
        // Apply mutation to HTML
        const mutatedHtml = mutation.mutate(fixture.content);
        
        // Create a temporary page
        const page = await this.browser.newPage();
        
        try {
          // Load mutated HTML
          await page.setContent(mutatedHtml);
          
          // Test each selector
          for (const selectorTest of SELECTOR_TESTS) {
            for (const selector of selectorTest.selectors) {
              totalTests++;
              
              const result = await this.testSelectorResilience(
                page, 
                selector, 
                selectorTest.expectedCount
              );
              
              const testResult = {
                fixture: fixture.name,
                mutation: mutation.name,
                selectorTest: selectorTest.name,
                success: result.success,
                recoveryMethod: result.recoveryMethod,
                error: result.success ? undefined : `Expected ${selectorTest.expectedCount}, got ${result.actualCount}`
              };
              
              this.results.push(testResult);
              
              if (result.success) {
                passedTests++;
              }
              
              logger.debug({
                fixture: fixture.name,
                mutation: mutation.name,
                selector: selector.prefer,
                success: result.success,
                recoveryMethod: result.recoveryMethod
              }, 'Selector test result');
            }
          }
          
        } finally {
          await page.close();
        }
      }
    }
    
    const recoveryRate = totalTests > 0 ? (passedTests / totalTests) * 100 : 0;
    
    logger.info({
      totalTests,
      passedTests,
      recoveryRate: `${recoveryRate.toFixed(1)}%`
    }, '🎯 Mutation testing completed');
    
    return {
      totalTests,
      passedTests,
      recoveryRate,
      results: this.results
    };
  }

  generateReport(): string {
    const totalTests = this.results.length;
    const passedTests = this.results.filter(r => r.success).length;
    const recoveryRate = totalTests > 0 ? (passedTests / totalTests) * 100 : 0;
    
    let report = `# 🧪 Selector Mutation Test Report\n\n`;
    report += `**Overall Results:**\n`;
    report += `- Total Tests: ${totalTests}\n`;
    report += `- Passed: ${passedTests}\n`;
    report += `- Recovery Rate: ${recoveryRate.toFixed(1)}%\n\n`;
    
    // Group results by mutation type
    const byMutation = this.results.reduce((acc, result) => {
      if (!acc[result.mutation]) acc[result.mutation] = [];
      acc[result.mutation].push(result);
      return acc;
    }, {} as Record<string, typeof this.results>);
    
    report += `## Results by Mutation Type\n\n`;
    
    for (const [mutation, results] of Object.entries(byMutation)) {
      const passed = results.filter(r => r.success).length;
      const total = results.length;
      const rate = total > 0 ? (passed / total) * 100 : 0;
      
      report += `### ${mutation} (${rate.toFixed(1)}% success)\n`;
      
      // Show failures for this mutation
      const failures = results.filter(r => !r.success);
      if (failures.length > 0) {
        report += `**Failures:**\n`;
        failures.forEach(failure => {
          report += `- ${failure.fixture} → ${failure.selectorTest}: ${failure.error}\n`;
        });
      }
      
      report += `\n`;
    }
    
    return report;
  }
}

// CLI interface
export async function runMutationSuite(options: { minRecoveryRate?: number } = {}) {
  const minRecoveryRate = options.minRecoveryRate || 80;
  
  const suite = new MutationTestSuite();
  
  try {
    await suite.setup();
    const results = await suite.runMutationTests();
    const report = suite.generateReport();
    
    // Write report to file
    const reportPath = path.join(process.cwd(), 'var', 'runs', `mutation-test-${Date.now()}.md`);
    fs.mkdirSync(path.dirname(reportPath), { recursive: true });
    fs.writeFileSync(reportPath, report, 'utf-8');
    
    logger.info({ reportPath }, 'Test report written');
    console.log(report);
    
    // Exit with error if recovery rate is below threshold
    if (results.recoveryRate < minRecoveryRate) {
      console.error(`❌ Recovery rate ${results.recoveryRate.toFixed(1)}% is below minimum ${minRecoveryRate}%`);
      process.exit(1);
    } else {
      console.log(`✅ Recovery rate ${results.recoveryRate.toFixed(1)}% meets minimum ${minRecoveryRate}%`);
      process.exit(0);
    }
    
  } finally {
    await suite.cleanup();
  }
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  runMutationSuite().catch(console.error);
} 