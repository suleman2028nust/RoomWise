import 'dotenv/config';
import { z } from 'zod';

const EnvSchema = z.object({
  AI_PROVIDER: z.enum(['auto', 'groq', 'fallback']).optional().default('auto'),
  GROQ_API_KEY: z.string().optional().default(''),
  GROK_API_KEY: z.string().optional(),
  GROQ_VISION_MODEL: z.string().default('qwen/qwen3.8-27b'),
  GROQ_MODEL: z.string().optional().default('openai/gpt-oss-120b'),
  GROK_MODEL: z.string().optional(),
  GROQ_BASE_URL: z.string().optional().default('https://api.groq.com/openai/v1'),
  GROK_BASE_URL: z.string().optional(),
  PORT: z.string().optional().default('3001'),
  FRONTEND_ORIGIN: z.string().optional().default('http://localhost:3000'),
  RATE_LIMIT_MAX: z.string().optional().default('120'),
  AI_TIMEOUT_MS: z.string().optional().default('25000'),
  NODE_ENV: z.enum(['development', 'production', 'test']).optional().default('development'),
});

const parsedEnv = EnvSchema.parse(process.env);

const groqKey = (parsedEnv.GROQ_API_KEY || parsedEnv.GROK_API_KEY || '').trim();
const hasValidGroq = groqKey.length > 0 && groqKey !== 'your_groq_api_key_here';

const resolvedProvider: 'groq' | 'fallback' =
  parsedEnv.AI_PROVIDER === 'fallback'
    ? 'fallback'
    : hasValidGroq
    ? 'groq'
    : 'fallback';

export const config = {
  aiProvider: resolvedProvider,
  groqApiKey: groqKey,
  groqVisionModel: parsedEnv.GROQ_VISION_MODEL,
  groqModel: parsedEnv.GROQ_MODEL || parsedEnv.GROK_MODEL || 'openai/gpt-oss-120b',
  groqBaseUrl: parsedEnv.GROQ_BASE_URL || parsedEnv.GROK_BASE_URL || 'https://api.groq.com/openai/v1',
  port: parseInt(parsedEnv.PORT, 10) || 3001,
  frontendOrigin: parsedEnv.FRONTEND_ORIGIN,
  rateLimitMax: parseInt(parsedEnv.RATE_LIMIT_MAX, 10) || 120,
  aiTimeoutMs: parseInt(parsedEnv.AI_TIMEOUT_MS, 10) || 25000,
  nodeEnv: parsedEnv.NODE_ENV,
  isProduction: parsedEnv.NODE_ENV === 'production',
} as const;
