import 'dotenv/config';

export const config = {
  groqApiKey: process.env['GROQ_API_KEY'] ?? process.env['GROK_API_KEY'] ?? '',
  groqModel: process.env['GROQ_MODEL'] ?? process.env['GROK_MODEL'] ?? 'openai/gpt-oss-120b',
  groqBaseUrl: process.env['GROQ_BASE_URL'] ?? process.env['GROK_BASE_URL'] ?? 'https://api.groq.com/openai/v1',
  port: Number(process.env['PORT'] ?? 3001),
  frontendOrigin: process.env['FRONTEND_ORIGIN'] ?? 'http://localhost:3000',
  rateLimitMax: Number(process.env['RATE_LIMIT_MAX'] ?? 120),
} as const;
