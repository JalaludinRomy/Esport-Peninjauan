import 'dotenv/config';
import type { Request, Response } from 'express';
import { createApiApp } from '../server/app.ts';

const app = createApiApp();

export default function handler(req: Request, res: Response) {
  if (req.url) {
    const parsed = new URL(req.url, 'http://localhost');
    const rewrittenPath = parsed.searchParams.get('__path');
    if (rewrittenPath !== null) {
      parsed.searchParams.delete('__path');
      const qs = parsed.searchParams.toString();
      const cleanPath = rewrittenPath.replace(/^\/+/, '');
      req.url = `/api/${cleanPath}${qs ? `?${qs}` : ''}`;
    }
  }
  return app(req, res);
}
