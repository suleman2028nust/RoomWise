# RoomWise

RoomWise is a human–computer interaction (HCI) project for planning a room before buying or moving furniture. Build a layout by hand or ask the planner for a proposal, then check the fit in a 2D floor plan and an interactive 3D view.

## Team members

- Suleman Asghar
- Warda Rafi
- Tayyab Mumtaz

## Try a room

1. Choose **Start Designing** and **Try the demo**.
2. Select **Create New Room**, pick a room type and enter its dimensions. Set a furniture budget and currency if you want to track spending. Leave the name blank to use the room type.
3. In **Catalog**, choose furniture from the pictures. The **Room total** updates as you add or remove pieces. With a budget set, Studio shows how much remains or how far over budget you are.
4. Switch between **2D Floorplan** and **3D Isometric**. Move and rotate furniture to check walls, door swings and window access.
5. In **AI Designer**, try “Keep my sofa and add a coffee table and a floor lamp.” Compare the proposal with the original, then apply or discard it.
6. Save the room and reopen it from **Projects**. Export a JSON backup before switching browsers or clearing browser data.

## How the planner works

The frontend sends room dimensions, openings, existing furniture and the design brief to an Express API. The backend validates the request, generates a layout with the built-in planner or optional Groq integration, and checks furniture placement. Studio displays the proposal for review before applying changes.

- **Interaction** — Use the pointer, furniture selector, text commands or voice. Voice availability depends on browser support, microphone permission and local model setup.
- **Personalization** — Choose light or dark mode, reduced motion and metric or imperial measurements.
- **Reference photos** — Photos can guide the palette. With the local vision model installed, detected furniture can also influence layout suggestions. Results are approximate.
- **Storage** — Projects and demo accounts use browser storage. Use a demo password and keep backups. Accounts do not sync across devices.

## Run locally

Use Node.js 24 and npm. Clone the repository and open two terminals in the repository root. The default local planner works without an API key.

**Terminal 1 — Express backend**

```sh
cd backend
npm ci
npm run dev
```

Check [backend health](http://localhost:3001/api/health). A fresh setup without a Groq key should report `status` as `ok` and `provider` as `fallback`.

**Terminal 2 — Next.js frontend**

```sh
cd frontend
npm ci
npm run dev
```

Open [RoomWise](http://localhost:3000). Keep both servers running.

### Optional configuration

| Setting | Location | Purpose |
| --- | --- | --- |
| `AI_PROVIDER=fallback` | `backend/.env` | Force the built-in layout planner. |
| `AI_PROVIDER=groq` and `GROQ_API_KEY` | `backend/.env` | Enable Groq with your own key. Keep the key on the server. |
| `NEXT_PUBLIC_API_URL` | `frontend/.env.local` | Set the backend origin if it differs from `http://localhost:3001`. Omit the `/api` suffix. |

For local furniture detection or speech transcription, run `npm run setup:vision` or `npm run setup:speech` inside `backend/`, then restart the backend. These commands download model files.

## Development and testing

| Directory | Main technologies | Checks |
| --- | --- | --- |
| [Frontend](frontend/README.md) | Next.js, React, TypeScript, Zustand, Three.js, SVG | `npm run lint`, `npm run build`, `npm run test:studio` |
| [Backend](backend/README.md) | Node.js, Express, TypeScript, Zod | `npm run lint`, `npm run build`, `npm test` |

Run each command from its respective directory. Build the frontend before running the browser tests. See the [frontend guide](frontend/README.md) for browser and fixture requirements.

## Deployment

Follow the [Vercel deployment guide](DEPLOYMENT.md) to deploy the frontend and backend as separate projects. The Vercel configuration omits local vision and speech models. Use the local setup to demonstrate those features.
