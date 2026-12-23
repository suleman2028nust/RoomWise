# RoomWise frontend

The Next.js app contains the project dashboard, furniture catalog and interactive Studio. Start with the [RoomWise setup guide](../README.md) to run both services.

## Development

From this directory, run `npm ci` and `npm run dev`. Open [localhost:3000](http://localhost:3000). The frontend expects the backend at `http://localhost:3001` by default. To change it, set `NEXT_PUBLIC_API_URL` in `.env.local` and restart Next.js.

Keep the sibling `backend/` directory available. Studio shares catalog lookup code with the backend.

## Checks

```sh
npm run lint
npm run build
npm run test:studio
```

The [Playwright configuration](playwright.config.ts) starts the production frontend on port 3100 and starts or reuses the backend on port 3001. It uses Chrome by default. Set `ROOMWISE_BROWSER_CHANNEL` to select another installed Playwright browser channel.

For the media tests, see the [reference photo fixtures](tests/reference.spec.ts) and [speech fixture](tests/speech.spec.ts). They use `ROOMWISE_PHOTO_DIR` and `ROOMWISE_SPEECH_WAV` respectively. Install the corresponding local models before running those scenarios.
