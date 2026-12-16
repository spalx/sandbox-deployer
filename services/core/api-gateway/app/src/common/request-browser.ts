import { Request } from 'express';

// 131.0.0.0, 18_1, the build id 15E148.
const VERSION_NUMBER = /\d[\w.]*/g;

// Without version numbers, a browser stays the same browser after it updates.
export function requestBrowser(req: Request): string {
  const browser = (req.headers['user-agent'] ?? '').replace(VERSION_NUMBER, '').replace(/\s+/g, ' ').trim();
  return browser || 'unknown';
}
