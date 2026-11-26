import 'dotenv/config';

export const config = {
  grokApiKey: process.env['GROK_API_KEY'] ?? process.env['XAI_API_KEY'] ?? '',
  grokModel: process.env['GROK_MODEL'] ?? 'grok-2-latest',
  grokBaseUrl: process.env['GROK_BASE_URL'] ?? 'https://api.x.ai/v1',
  port: Number(process.env['PORT'] ?? 3001),
  frontendOrigin: process.env['FRONTEND_ORIGIN'] ?? 'http://localhost:3000',
  rateLimitMax: Number(process.env['RATE_LIMIT_MAX'] ?? 120),
} as const;
