import { logger } from '@common/pino';

export type BBox = { x: number; y: number; w: number; h: number };

export type VisionProvider = 'gpt4o' | 'gemini' | 'disabled';

interface VisionResponse {
  bbox: BBox | null;
  confidence: number;
  reasoning?: string;
}

class GPT4oVisionProvider {
  async identifyElement(screenshotBase64: string, query: string): Promise<VisionResponse> {
    // Stub implementation for GPT-4o vision
    logger.debug({ query }, 'GPT-4o vision: analyzing screenshot');
    
    // In real implementation, this would make an API call to OpenAI
    // For now, return a mock bbox for demo purposes
    if (query.toLowerCase().includes('create list') || query.toLowerCase().includes('compose')) {
      return {
        bbox: { x: 100, y: 200, w: 120, h: 40 },
        confidence: 0.85,
        reasoning: 'Found button with matching text content'
      };
    }
    
    return {
      bbox: null,
      confidence: 0,
      reasoning: 'No matching element found in screenshot'
    };
  }
}

class GeminiVisionProvider {
  async identifyElement(screenshotBase64: string, query: string): Promise<VisionResponse> {
    // Stub implementation for Gemini vision
    logger.debug({ query }, 'Gemini vision: analyzing screenshot');
    
    // In real implementation, this would make an API call to Google AI
    // For now, return a mock bbox for demo purposes
    if (query.toLowerCase().includes('create list') || query.toLowerCase().includes('compose')) {
      return {
        bbox: { x: 105, y: 205, w: 115, h: 38 },
        confidence: 0.80,
        reasoning: 'Identified button element using visual features'
      };
    }
    
    return {
      bbox: null,
      confidence: 0,
      reasoning: 'Could not locate element in image'
    };
  }
}

class VisionService {
  private provider: GPT4oVisionProvider | GeminiVisionProvider | null = null;
  private providerType: VisionProvider;

  constructor() {
    this.providerType = (process.env.VISION_PROVIDER as VisionProvider) || 'disabled';
    
    switch (this.providerType) {
      case 'gpt4o':
        this.provider = new GPT4oVisionProvider();
        break;
      case 'gemini':
        this.provider = new GeminiVisionProvider();
        break;
      case 'disabled':
      default:
        this.provider = null;
        break;
    }
    
    logger.info({ provider: this.providerType }, 'Vision service initialized');
  }

  async identifyElement(screenshotPng: Buffer, query: string): Promise<BBox | null> {
    if (!this.provider) {
      logger.debug('Vision provider disabled, returning null');
      return null;
    }

    try {
      const screenshotBase64 = screenshotPng.toString('base64');
      const response = await this.provider.identifyElement(screenshotBase64, query);
      
      logger.info({
        provider: this.providerType,
        query,
        bbox: response.bbox,
        confidence: response.confidence,
        reasoning: response.reasoning
      }, 'Vision analysis result');
      
      // Return bbox only if confidence is above threshold
      return response.confidence > 0.7 ? response.bbox : null;
      
    } catch (error) {
      logger.error({ error, provider: this.providerType }, 'Vision analysis failed');
      return null;
    }
  }
}

// Global vision service instance
const visionService = new VisionService();

export async function textToBBox(screenshotPng: Buffer, query: string): Promise<BBox | null> {
  return visionService.identifyElement(screenshotPng, query);
} 