# RoomWise AI Backend

RoomWise uses a local layout planner with optional Groq inference.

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
    │       ├── fallback.ts    Local layouts and alternatives
    │       ├── reference.ts   Local photo analysis
    │       └── groq.ts        Optional Groq API client
    └── examples/
        ├── request.json       sample curl payload
        └── frontend-client.ts frontend helper (copy to your app)
```

**Responsibility split**

| Concern | Owner |
|---|---|
| UI, 2D editing, 3D visualization | Frontend |
| Zustand state, LocalStorage projects | Frontend |
| Groq API key (secret) | **Backend** |
| Style/palette/furniture proposals | **Backend** |
| Geometry validation (SAT) | **Backend** |

## Quick start

```bash
cd backend
npm install
npm run setup:vision
npm run setup:speech
cp .env.example .env
# Set AI_PROVIDER=fallback in .env for local-only processing
npm run dev
```

The server starts at **http://localhost:3001**.

### Local English voice input

Run `npm run setup:speech` once with internet access to install the
[quantized Whisper Tiny English model](https://huggingface.co/Xenova/whisper-tiny.en)
in `backend/models/whisper-tiny.en`. The model files are ignored by Git.
`GET /api/speech` reports whether the files are installed. On localhost, Voice
and Speak use the microphone with browser permission. Pause briefly after each
phrase. The backend transcribes short audio clips on the CPU without saving
them or contacting a cloud speech provider. Voice keeps listening until
stopped. Speak takes one phrase. If the model is missing or local capture
is unsupported, the browser speech service may require an internet connection.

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
| `AI_PROVIDER` | No | `auto` | Choose `fallback` to disable external inference |
| `GROQ_API_KEY` | No | — | Enables external inference when configured with `auto` or `groq` |
| `GROQ_MODEL` | No | `openai/gpt-oss-120b` | Text model |
| `GROQ_BASE_URL` | | `https://api.groq.com/openai/v1` | Groq API base URL |
| `PORT` | | `3001` | HTTP port |
| `FRONTEND_ORIGIN` | | `http://localhost:3000` | CORS allowed origin |
| `RATE_LIMIT_MAX` | | `120` | Max design requests per IP per 15 min |

## API

### `POST /api/design/generate`

See [`examples/request.json`](examples/request.json) for a full request body.

Use `localPlanner: true` to process a request locally even with a configured Groq key.
The local planner reads up to four base64 raster images (5 MiB and 32 megapixels each).
`npm run setup:vision` downloads and verifies the [quantized SegFormer B0 weights](https://huggingface.co/Xenova/segformer-b0-finetuned-ade-512-512)
once in `backend/models`. See the [original model card](https://huggingface.co/nvidia/segformer-b0-finetuned-ade-512-512)
for terms and intended use. To install offline, pass a local copy with `npm run setup:vision -- path/to/model_quantized.onnx`.
The runtime uses one CPU thread and no hosted inference in local mode.

In whole-room mode, the first readable `room-photo` guides furniture types and relative
placement. Additional photos inform the palette. Segmentation can miss hidden objects or
merge adjacent chairs. Distances and object counts are estimates. If weights are absent or
the main piece cannot be matched, the preview reports a color-only match. Check
`meta.imagesUsed` and `design.designNotes` for skipped items and unreadable photos.

For the optional real-photo Playwright tests, set `ROOMWISE_PHOTO_DIR` to a local folder
containing `roomwise-photo-ID.jpg` for Pexels IDs 12933002, 16052383, 7061089, 29696169,
7512042, 6180676 and 8373803. The samples use the 800-pixel wide JPEGs from
`https://images.pexels.com/photos/ID/pexels-photo-ID.jpeg?auto=compress&cs=tinysrgb&w=800`.
Run `npx playwright test tests/reference.spec.ts --workers=1` from the frontend.

Full designs (`designMode: "replace"`) can include up to three validated alternatives.
Pass an integer `variation` to repeat a choice of layout and furniture for the same
inputs. Omit it to cycle through designs. Edit mode preserves existing pieces and surfaces.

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
- When Groq is enabled, requests without `localPlanner: true` may send reference photos to Groq.
