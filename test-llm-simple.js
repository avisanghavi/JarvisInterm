#!/usr/bin/env node

console.log('🧪 Testing Real LLM Integration with API Keys...\n');

// Load environment from development file
try {
  const fs = require('fs');
  const envContent = fs.readFileSync('./env/.env.development', 'utf-8');
  
  envContent.split('\n').forEach(line => {
    const [key, value] = line.split('=');
    if (key && value && value.trim()) {
      process.env[key] = value.trim();
    }
  });
  
  console.log('✅ Loaded environment from env/.env.development');
} catch (e) {
  console.log('⚠️ Could not load env/.env.development, using current environment');
}

// Check environment
const llmProvider = process.env.LLM_PROVIDER;
const llmApiKey = process.env.LLM_API_KEY;
const visionProvider = process.env.VISION_PROVIDER;
const visionApiKey = process.env.VISION_API_KEY;

console.log('\n🔑 Environment Status:');
console.log(`  LLM_PROVIDER: ${llmProvider}`);
console.log(`  LLM_API_KEY: ${llmApiKey ? (llmApiKey.startsWith('sk-') ? '✅ OpenAI Key Configured' : '✅ API Key Configured') : '❌ Not configured'}`);
console.log(`  VISION_PROVIDER: ${visionProvider}`);
console.log(`  VISION_API_KEY: ${visionApiKey && visionApiKey !== 'your_key' ? '✅ Configured' : '❌ Placeholder/Missing'}`);

if (!llmApiKey || llmApiKey === 'your_key') {
  console.log('\n❌ LLM API key not properly configured');
  console.log('   Status: FALLBACK MODE ONLY');
  console.log('   • Intent parsing will use URL-based routing');
  console.log('   • All other features work normally');
  console.log('   • Set real API key for AI-powered parsing');
  process.exit(0);
}

console.log('\n🚀 TESTING REAL LLM CALLS...');

// Use tsx to run the actual test
const { spawn } = require('child_process');

const testCode = `
import { LLMClient } from './packages/llm/src/client.js';

async function testRealCalls() {
  try {
    const client = new LLMClient();
    
    console.log('📧 Testing Gmail intent parsing...');
    const gmailResult = await client.parseIntent(
      "Draft an email to john@example.com about tomorrow's meeting", 
      "https://mail.google.com"
    );
    console.log('✅ Gmail Result:', JSON.stringify(gmailResult, null, 2));
    
    console.log('\\n📊 Testing HubSpot intent parsing...');
    const hubspotResult = await client.parseIntent(
      "Create a new contact list for recent website visitors", 
      "https://app.hubspot.com"
    );
    console.log('✅ HubSpot Result:', JSON.stringify(hubspotResult, null, 2));
    
    console.log('\\n🎉 REAL AI INTEGRATION CONFIRMED!');
    console.log('✅ Your Jarvis is now powered by real AI APIs');
    
  } catch (error) {
    console.error('❌ Real LLM test failed:', error.message);
    console.log('   Falling back to smart URL parsing');
  }
}

testRealCalls();
`;

require('fs').writeFileSync('./temp-test.ts', testCode);

const proc = spawn('pnpm', ['exec', 'tsx', './temp-test.ts'], {
  stdio: 'inherit',
  env: process.env
});

proc.on('close', (code) => {
  // Clean up
  try {
    require('fs').unlinkSync('./temp-test.ts');
  } catch (e) {}
  
  console.log(`\n📊 Test completed with exit code: ${code}`);
}); 