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
import { generateFallbackDesign, generateFallbackSuggestions } from '../services/fallback.js';
import { resolveEffectiveMode } from '../services/designStandards.js';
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
    if (!parsed.localPlanner && config.aiProvider === 'groq') {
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
    const effectiveMax =
      max !== undefined && resolveEffectiveMode(parsed) === 'enhance' && parsed.currentFurniture.length > max
        ? parsed.currentFurniture.length
        : max;

    if (effectiveMax !== undefined && design.furniture.length > effectiveMax) {
      validationIssues.push(
        `AI proposed ${design.furniture.length} items but maxFurnitureItems is ${effectiveMax}. Excess items were removed.`,
      );
      design.furniture = design.furniture.slice(0, effectiveMax);
    }

    // ── 5. Geometry validation (SAT, door clearance, boundary, window obstruction)
    const budget = parsed.preferences.budget;
    const total = design.furniture.reduce((sum, item) => sum + (item.price ?? 0), 0);
    if (budget !== undefined && total > budget) {
      validationIssues.push('Furniture total ' + total + ' exceeds the budget of ' + budget + '.');
    }
    if (!design.furniture.length) {
      validationIssues.push('No furniture could be placed within the room and budget constraints.');
    }

    const geoReport = validateGeometry(
      design.furniture.map((f: FurnitureInstance) => ({
        id: f.id,
        catalogItemId: f.catalogItemId,
        name: f.name,
        supportId: f.supportId,
        elevation: f.elevation,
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

    // ── 6. Build response ────────────────────────────────────────────────────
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

    if (parsed.localPlanner && validation.passed && resolveEffectiveMode(parsed) === 'replace') {
      const signature = (items: FurnitureInstance[]) => JSON.stringify(items.map(f => [f.catalogItemId, f.position, f.rotationY]));
      const seen = new Set([signature(design.furniture)]);
      const alternatives = [];
      for (let order = 1; order < 4; order++) {
        const candidate = generateFallbackDesign(parsed, order).design;
        const key = signature(candidate.furniture);
        if (!candidate.furniture.length || seen.has(key) || validateGeometry(candidate.furniture, parsed.room).issues.length) continue;
        seen.add(key);
        alternatives.push(candidate);
      }
      return void res.status(200).json({ ...result, alternatives });
    }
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
        supportId: f.supportId,
        elevation: f.elevation,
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
    const { report, model } = parsed.localPlanner
      ? { report: generateFallbackSuggestions(parsed, geometryIssues), model: 'RoomWise Spatial Critic' }
      : await suggestDesignImprovements(parsed, geometryIssues);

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
