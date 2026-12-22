# Deploy RoomWise on Vercel Hobby

Use the same GitHub repository for two Vercel projects. Each directory has its own package manifest and lockfile.

```text
RoomWise/
├── backend/
│   ├── vercel.json       Express deployment settings
│   ├── src/app.ts        Express app exported for Vercel
│   └── src/server.ts     Local HTTP server
└── frontend/
    ├── next.config.ts    Next.js configuration
    ├── public/           Catalog images
    └── src/              RoomWise website and Studio
```

## 1. Deploy the backend

1. From the RoomWise folder, commit and push the deployment files if you are working from the local changes.

   ```powershell
   git add DEPLOYMENT.md backend/vercel.json backend/package.json backend/package-lock.json backend/src/app.ts backend/src/server.ts backend/src/routes/speech.ts backend/src/services/roomVision.ts frontend/src/lib/roomwiseApi.ts
   git commit -m "Prepare RoomWise for Vercel Hobby"
   git push origin main
   ```

   Sign in to [Vercel](https://vercel.com/dashboard) with GitHub and select your Hobby account.
2. Select **Add New → Project** and import the **RoomWise** repository.
3. Call the project `roomwise-api` or choose another available name.
4. Set **Root Directory** to `backend`. The **Express** preset and install command are configured in `backend/vercel.json`. Leave the dashboard build and output overrides off.
5. Add the **Production** environment variable `AI_PROVIDER` with value `fallback`. Leave API keys and `PORT` unset.
6. Click **Deploy**. Copy the backend's production URL and open its `/api/health` path. The JSON should include `"status":"ok"` and `"provider":"fallback"`.

## 2. Deploy the frontend

1. Select **Add New → Project** again and import the same **RoomWise** repository. Use a different project name, such as `roomwise-web`.
2. Set **Root Directory** to `frontend` and **Framework Preset** to **Next.js**. Keep **Include source files outside of the Root Directory in the Build Step** enabled (the Studio uses `backend/src/catalogLookup.ts`). Leave the default build and output settings. Use Node.js 24.x for consistency with the backend.
3. Add the **Production** variable `NEXT_PUBLIC_API_URL`. Paste the backend's production URL, for example `https://roomwise-api.vercel.app`. Omit the trailing slash and the `/api` suffix.
4. Click **Deploy** and copy the frontend's production URL.

## 3. Allow requests from the frontend

1. Open the **backend** project and go to **Settings → Environment Variables**.
2. Add `FRONTEND_ORIGIN` in **Production**. Use the exact frontend URL, for example `https://roomwise-web.vercel.app`, with no trailing slash.
3. Open the backend's **Deployments** tab and redeploy the latest production deployment to apply the new value.
4. Open the production frontend. Open Studio, enter a short design brief, and click **Generate Layout**. Verify the proposal appears, then preview and apply it.

If you change the backend domain, update `NEXT_PUBLIC_API_URL` and redeploy the frontend. If you change the frontend domain, update `FRONTEND_ORIGIN` and redeploy the backend. The configured origin is for the production frontend. A frontend preview domain needs its own matching backend configuration for API calls.

## Features in this deployment

- The fallback planner generates layouts without an API key.
- Small reference photos can inform the color palette. Furniture detection from photos and server-side speech transcription require models that this Vercel configuration omits. Voice depends on the browser's speech service when available, and the written brief works independently.
- Hobby Functions cap requests at 4.5 MB, including JSON and base64 encoding. Use one compressed photo under 3 MB when testing. For a live demonstration of model-based photo analysis or server speech, use the existing local backend with its model setup commands.

[Shared files in Vercel monorepos](https://vercel.com/docs/monorepos/monorepo-faq) · [Express on Vercel](https://vercel.com/docs/frameworks/backend/express) · [Function limits](https://vercel.com/docs/functions/limitations)
