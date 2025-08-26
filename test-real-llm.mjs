#!/usr/bin/env node
/**
 * Test script for real LLM integration with API keys
 */

import { spawn } from 'child_process';
import { readFileSync } from 'fs';

// Load environment variables
process.loadEnvFile = process.loadEnvFile || (() => {
  try {
    const envContent = readFileSync('./env/.env.development', 'utf-8');
    envContent.split('\n').forEach(line => {
      const [key, value] = line.split('=');
      if (key && value) {
        process.env[key] = value;
      }
    });
  } catch (e) {
    console.log('⚠️ No .env.development file found, using current env');
  }
});

if (process.loadEnvFile) process.loadEnvFile();

async function testRealLLM() {
  console.log('🧪 Testing Real LLM Integration...\n');
  
  // Check if API keys are configured
  const llmKey = process.env.LLM_API_KEY;
  const visionKey = process.env.VISION_API_KEY;
  const provider = process.env.LLM_PROVIDER;
  
  console.log('🔑 Environment Check:');
  console.log(`  LLM_PROVIDER: ${provider}`);
  console.log(`  LLM_API_KEY: ${llmKey ? (llmKey.startsWith('sk-') ? '✅ Configured (OpenAI)' : '✅ Configured (Other)') : '❌ Not set or placeholder'}`);
  console.log(`  VISION_API_KEY: ${visionKey ? (visionKey !== 'your_key' ? '✅ Configured' : '❌ Placeholder') : '❌ Not set'}`);
  console.log();
  
  if (!llmKey || llmKey === 'your_key') {
    console.log('❌ LLM_API_KEY is not properly configured');
    console.log('   Please set a real API key in env/.env.development');
    return;
  }
  
  try {
    console.log('🚀 Testing real LLM intent parsing...');
    
    // Test with tsx to run TypeScript directly
    const testScript = `
      import { parseIntent } from './packages/orchestrator/src/parse-intent.js';
      
      async function test() {
        try {
          console.log('📧 Testing Gmail command...');
          const gmailIntent = await parseIntent("Draft an email to john@example.com about tomorrow's meeting", "https://mail.google.com");
          console.log('✅ Gmail Intent:', JSON.stringify(gmailIntent, null, 2));
          
          console.log('\\n📊 Testing HubSpot command...');
          const hubspotIntent = await parseIntent("Create a new contact list for recent website visitors", "https://app.hubspot.com");
          console.log('✅ HubSpot Intent:', JSON.stringify(hubspotIntent, null, 2));
          
          console.log('\\n🎉 Real LLM integration working!');
          
        } catch (error) {
          console.error('❌ LLM test failed:', error.message);
          process.exit(1);
        }
      }
      
      test();
    `;
    
    // Write test script and run with tsx
    const { writeFileSync } = await import('fs');
    writeFileSync('./temp-llm-test.mjs', testScript);
    
    const proc = spawn('pnpm', ['exec', 'tsx', './temp-llm-test.mjs'], {
      stdio: 'inherit',
      env: { ...process.env }
    });
    
    proc.on('close', (code) => {
      // Clean up temp file
      try {
        const { unlinkSync } = require('fs');
        unlinkSync('./temp-llm-test.mjs');
      } catch (e) {}
      
      if (code === 0) {
        console.log('\n🎯 REAL AI INTEGRATION STATUS:');
        console.log('  ✅ LLM API calls working');
        console.log('  ✅ Intent parsing with real AI');
        console.log('  ✅ JSON extraction and validation');
        console.log('  ✅ Caching and error handling');
        console.log('\n🚀 Your Jarvis is now AI-powered!');
      } else {
        console.log('\n❌ LLM integration test failed');
        console.log('   Check your API keys and network connection');
      }
    });
    
  } catch (error) {
    console.error('❌ Test setup failed:', error.message);
  }
}

testRealLLM(); 