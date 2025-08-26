export class JarvisError extends Error {
  constructor(message: string, public code?: string) {
    super(message);
    this.name = "JarvisError";
  }
} 