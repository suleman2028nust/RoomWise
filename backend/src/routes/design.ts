/**
 * POST /api/design/generate
 *
 * Validates request, executes AI generation (or deterministic fallback),
 * runs SAT geometry + boundary + door clearance + budget checks,
 * and returns the validated design proposal.
 */

import { Router, type Request, type Response, type NextFunction } from 'express';
import { ZodError } from 'zod';
import { config } from '../config.js';
import { GenerateDesignRequestSchema, SuggestDesignRequestSchema } from '../schemas.js';
import { generateDesign, suggestDesignImprovements } from '../services/groq.js';
import { generateFallbackDesign } from '../services/fallback.js';
import { validateGeometry } from '../geometry.js';
import type {
  ValidationResult,
  GenerateDesignResponse,
  SuggestDesignResponse,
  FurnitureInstance,
} from '../types.js';

export const designRouter = Router();

designRouter.post('/generate', async (req: Request, res: Response, next: NextFunction) => {
  try {
    // ── 1. Parse & validate request body ──────────────────────────────────────
    let parsed;
    try {
      parsed = GenerateDesignRequestSchema.parse(req.body);
    } catch (err) {
      if (err instanceof ZodError) {
        res.status(400).json({ error: 'Invalid request body', details: err.flatten() });
        return;
      }
      throw err;
    }

    // ── 2. Trim image count to max 4 (belt-and-suspenders) ───────────────────
    if (parsed.images.length > 4) {
      parsed = { ...parsed, images: parsed.images.slice(0, 4) };
    }

    // ── 3. Call AI service (Groq -> deterministic fallback) ──────────────────
    let aiResult;
    if (config.aiProvider === 'groq') {
      try {
        aiResult = await generateDesign(parsed);
      } catch (err) {
        console.warn('[design/generate] Groq failed, falling back to deterministic engine:', err);
        aiResult = generateFallbackDesign(parsed);
      }
    } else {
      aiResult = generateFallbackDesign(parsed);
    }

    const { design, imagesUsed, model } = aiResult;

    // ── 4. Trim to maxFurnitureItems ─────────────────────────────────────────
    const max = parsed.preferences.maxFurnitureItems;
    const validationIssues: string[] = [];

    if (max !== undefined && design.furniture.length > max) {
      validationIssues.push(
        `AI proposed ${design.furniture.length} items but maxFurnitureItems is ${max}. Excess items were removed.`,
      );
      design.furniture = design.furniture.slice(0, max);
    }

    // ── 5. Geometry validation (SAT, door clearance, boundary, window obstruction)
    const geoReport = validateGeometry(
      design.furniture.map((f: FurnitureInstance) => ({
        id: f.id,
        catalogItemId: f.catalogItemId,
        name: f.name,
        category: f.category,
        position: f.position,
        rotationY: f.rotationY,
        dimensions: {
          width: f.dimensions.width,
          depth: f.dimensions.depth,
          height: f.dimensions.height,
        },
      })),
      {
        width: parsed.room.width,
        length: parsed.room.length,
        openings: parsed.room.openings,
      },
    );

    for (const issue of geoReport.issues) {
      validationIssues.push(issue.description);
    }

    // ── 6. Budget check ──────────────────────────────────────────────────────
    const { budget, currency } = parsed.preferences;
    if (budget !== undefined) {
      const priced = design.furniture.filter((f: FurnitureInstance) => f.price !== undefined);
      const unpriced = design.furniture.filter((f: FurnitureInstance) => f.price === undefined);

      if (unpriced.length > 0) {
        validationIssues.push(
          `${unpriced.length} item(s) have no price data; total cost cannot be fully verified.`,
        );
      }

      const totalCost = priced.reduce((sum: number, f: FurnitureInstance) => sum + (f.price ?? 0), 0);
      if (totalCost > budget) {
        validationIssues.push(
          `Estimated cost of priced items (${totalCost} ${currency ?? 'USD'}) exceeds the stated budget of ${budget} ${currency ?? 'USD'}.`,
        );
      }
    }

    // ── 7. Build response ────────────────────────────────────────────────────
    const validation: ValidationResult = {
      passed: validationIssues.length === 0,
      issues: validationIssues,
      requiresUserReview: true,
    };

    const result: GenerateDesignResponse = {
      design,
      validation,
      meta: {
        model,
        generatedAt: new Date().toISOString(),
        imagesUsed,
      },
    };

    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/design/suggest
 *
 * Reviews a user's existing room layout (furniture, openings, dimensions)
 * and returns actionable AI design suggestions & recommended catalog additions.
 */
designRouter.post('/suggest', async (req: Request, res: Response, next: NextFunction) => {
  try {
    let parsed;
    try {
      parsed = SuggestDesignRequestSchema.parse(req.body);
    } catch (err) {
      if (err instanceof ZodError) {
        res.status(400).json({ error: 'Invalid request body', details: err.flatten() });
        return;
      }
      throw err;
    }

    const geoReport = validateGeometry(
      parsed.currentFurniture.map((f) => ({
        id: f.id,
        catalogItemId: f.catalogItemId,
        name: f.name,
        category: f.category,
        position: f.position,
        rotationY: f.rotationY,
        dimensions: f.dimensions,
      })),
      {
        width: parsed.room.width,
        length: parsed.room.length,
        openings: parsed.room.openings,
      },
    );

    const geometryIssues = geoReport.issues.map((i) => i.description);
    const { report, model } = await suggestDesignImprovements(parsed, geometryIssues);

    const result: SuggestDesignResponse = {
      report,
      geometryIssues,
      meta: {
        model,
        generatedAt: new Date().toISOString(),
      },
    };

    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});
