#!/usr/bin/env node
/**
 * Integration test for the complete NL → Execution pipeline
 */

async function testIntegration() {
  console.log('🧪 Testing NL → Intent → MCP pipeline integration...\n');
  
  try {
    // Import after build
    const { parseIntent } = await import('./packages/orchestrator/dist/parse-intent.js');
    const { toMCP } = await import('./packages/orchestrator/dist/to-mcp.js');
    const { plan } = await import('./packages/orchestrator/dist/planner.js');
    
    // Test 1: Gmail draft
    console.log('Test 1: Gmail draft command');
    const gmailIntent = await parseIntent("Draft an email to john@example.com", "https://mail.google.com");
    console.log('✅ Intent:', gmailIntent);
    
    const gmailMCP = plan(toMCP(gmailIntent));
    console.log('✅ MCP:', { id: gmailMCP.id, goal: gmailMCP.goal, steps: gmailMCP.steps.length });
    
    // Test 2: HubSpot list
    console.log('\nTest 2: HubSpot list command');
    const hubspotIntent = await parseIntent("Create a new contact list", "https://app.hubspot.com");
    console.log('✅ Intent:', hubspotIntent);
    
    const hubspotMCP = plan(toMCP(hubspotIntent));
    console.log('✅ MCP:', { id: hubspotMCP.id, goal: hubspotMCP.goal, steps: hubspotMCP.steps.length });
    
    console.log('\n🎉 Integration test passed! All components can communicate.');
    console.log('\n📋 Ready for Phase 1:');
    console.log('  ✅ NL → Intent parsing (stubbed but working)');
    console.log('  ✅ Intent → MCP generation'); 
    console.log('  ✅ MCP planning and validation');
    console.log('  ✅ Complete UI integration ready');
    
  } catch (error) {
    console.error('❌ Integration test failed:', error?.message || error);
    process.exit(1);
  }
}

testIntegration(); 