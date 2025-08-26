import { logger } from "@common/pino";

interface CacheEntry<T> {
  value: T;
  timestamp: number;
  ttl: number;
}

class LLMCache {
  private cache = new Map<string, CacheEntry<any>>();
  private defaultTTL = 5 * 60 * 1000; // 5 minutes default TTL

  get<T>(key: string): T | null {
    const entry = this.cache.get(key);
    
    if (!entry) {
      return null;
    }

    // Check if expired
    if (Date.now() - entry.timestamp > entry.ttl) {
      this.cache.delete(key);
      logger.debug({ key }, "LLM cache entry expired");
      return null;
    }

    logger.debug({ key, age: Date.now() - entry.timestamp }, "LLM cache hit");
    return entry.value;
  }

  set<T>(key: string, value: T, ttlMs?: number): void {
    const entry: CacheEntry<T> = {
      value,
      timestamp: Date.now(),
      ttl: ttlMs || this.defaultTTL
    };

    this.cache.set(key, entry);
    logger.debug({ 
      key, 
      ttl: entry.ttl,
      cacheSize: this.cache.size 
    }, "LLM cache set");

    // Clean up expired entries periodically
    if (this.cache.size % 10 === 0) {
      this.cleanup();
    }
  }

  clear(): void {
    const size = this.cache.size;
    this.cache.clear();
    logger.info({ entriesCleared: size }, "LLM cache cleared");
  }

  private cleanup(): void {
    const now = Date.now();
    let cleaned = 0;

    for (const [key, entry] of this.cache.entries()) {
      if (now - entry.timestamp > entry.ttl) {
        this.cache.delete(key);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      logger.debug({ 
        entriesRemoved: cleaned, 
        remainingEntries: this.cache.size 
      }, "LLM cache cleanup completed");
    }
  }

  getStats() {
    const now = Date.now();
    let expired = 0;
    let active = 0;

    for (const entry of this.cache.values()) {
      if (now - entry.timestamp > entry.ttl) {
        expired++;
      } else {
        active++;
      }
    }

    return {
      total: this.cache.size,
      active,
      expired,
      hitRate: 0 // Would need hit/miss tracking for real hit rate
    };
  }
}

export const llmCache = new LLMCache(); 