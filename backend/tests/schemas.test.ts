import test from 'node:test';
import assert from 'node:assert/strict';
import { GenerateDesignRequestSchema } from '../src/schemas.js';
import { BACKEND_FURNITURE_CATALOG } from '../src/constants/catalog.js';

test('Zod Schemas: Validation', async (t) => {
  const validPayload = {
    room: {
      width: 4.5,
      length: 5.2,
      height: 2.8,
      openings: [
        {
          type: 'door',
          wall: 'south',
          offsetFromCorner: 1.0,
          width: 0.9,
        },
      ],
    },
    preferences: {
      roomType: 'Bedroom',
      style: 'Warm Minimalist',
      brief: 'Serene sleeping environment',
      budget: 150000,
      currency: 'USD',
      maxFurnitureItems: 6,
    },
    catalogue: BACKEND_FURNITURE_CATALOG,
    images: [],
  };

  await t.test('accepts valid request payload', () => {
    const parsed = GenerateDesignRequestSchema.parse(validPayload);
    assert.strictEqual(parsed.room.width, 4.5);
    assert.strictEqual(parsed.preferences.roomType, 'Bedroom');
    assert.strictEqual(parsed.catalogue.length, BACKEND_FURNITURE_CATALOG.length);
  });

  await t.test('rejects negative room dimensions', () => {
    const invalid = {
      ...validPayload,
      room: { ...validPayload.room, width: -4.5 },
    };
    assert.throws(() => GenerateDesignRequestSchema.parse(invalid));
  });

  await t.test('rejects empty catalogue', () => {
    const invalid = {
      ...validPayload,
      catalogue: [],
    };
    assert.throws(() => GenerateDesignRequestSchema.parse(invalid));
  });

  await t.test('rejects invalid image mimeType', () => {
    const invalid = {
      ...validPayload,
      images: [
        {
          purpose: 'room-photo',
          mimeType: 'application/pdf', // invalid
          data: 'base64data',
        },
      ],
    };
    assert.throws(() => GenerateDesignRequestSchema.parse(invalid));
  });
});
