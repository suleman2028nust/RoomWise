# RoomWise AI Backend

A small Node.js/TypeScript API that sits beside the frontend and provides **AI-assisted interior layout proposals** powered by xAI Grok.

## Architecture

```
d:\RoomWise\
├── frontend/          ← existing Next.js app
└── backend/           ← this package
    ├── src/
    │   ├── config.ts          env + config
    │   ├── types.ts           shared domain types
    │   ├── schemas.ts         Zod request validation
    │   ├── geometry.ts        SAT overlap + bounds + door clearance checker
    │   ├── app.ts             Express app factory
    │   ├── server.ts          entry point
    │   ├── routes/
    │   │   └── design.ts      POST /api/design/generate
    │   └── services/
    │       └── grok.ts        xAI Grok API client
    └── examples/
        ├── request.json       sample curl payload
        └── frontend-client.ts frontend helper (copy to your app)
```

**Responsibility split**

| Concern | Owner |
|---|---|
| UI, 2D editing, 3D visualization | Frontend |
| Zustand state, LocalStorage projects | Frontend |
| Grok API key (secret) | **Backend** |
| Style/palette/furniture proposals | **Backend** |
| Geometry validation (SAT) | **Backend** |

## Quick start

```bash
cd backend
npm install
cp .env.example .env
# Edit .env → add your GROK_API_KEY from https://console.x.ai/
npm run dev
```

The server starts at **http://localhost:3001**.

## Health check

```bash
curl http://localhost:3001/api/health
```

## Generate a design

```bash
curl -X POST http://localhost:3001/api/design/generate \
  -H "Content-Type: application/json" \
  --data @examples/request.json
```

## Environment variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `GROK_API_KEY` | ✅ | — | From https://console.x.ai/ |
| `GROK_MODEL` | | `grok-2-latest` | Default model (or `grok-2-vision-1212` for multimodal) |
| `GROK_BASE_URL` | | `https://api.x.ai/v1` | xAI API base URL |
| `PORT` | | `3001` | HTTP port |
| `FRONTEND_ORIGIN` | | `http://localhost:3000` | CORS allowed origin |
| `RATE_LIMIT_MAX` | | `120` | Max design requests per IP per 15 min |

## API

### `POST /api/design/generate`

See [`examples/request.json`](examples/request.json) for a full request body.

**Response**

```jsonc
{
  "design": {
    "styleName": "Warm modern",
    "summary": "...",
    "palette": [{ "name": "Warm ivory", "hex": "#F2EBDD" }],
    "furniture": [ /* FurnitureInstance[] */ ],
    "designNotes": []
  },
  "validation": {
    "passed": true,
    "issues": [],
    "requiresUserReview": true   // always true – user must click Apply
  },
  "meta": { "model": "...", "generatedAt": "...", "imagesUsed": 0 }
}
```

> **Important:** `validation.requiresUserReview` is always `true`. The frontend must never silently apply the result; always show a preview and require the user to choose **Apply design**.

## Known limitations (first slice)

- Door swing, window clearance, and walking corridors are not yet validated.
- Catalogue model paths are passed through; the backend does not verify GLBs exist.
- No project persistence (IndexedDB remains the source of truth).
- No authentication; uses a small IP rate limit for local/demo use only.
- Images are forwarded to Gemini; check Google's terms before using real user photos.
