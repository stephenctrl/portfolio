# Stephen Pangan | Tabletop Portfolio

An interactive **3D voxel Dungeons & Dragons tabletop portfolio** built with **React**, **TypeScript**, **Three.js**, **Vite**, and **Tailwind CSS v4**.

Your GitHub repositories appear as static pixel-art miniature figures on a sculpted relief map inside a voxel tavern diorama. Hold and drag miniatures across the board to preview projects, click any miniature to unroll the full repository scroll, or click the 3D stat sheet to inspect Stephen's character record.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite
- **3D Scene:** Three.js (AO-baked voxel geometry & crisp `NearestFilter` pixel textures)
- **Styling:** Tailwind CSS v4 + procedural 9-slice pixel-art parchment scrolls
- **Data Sync:** Live public GitHub API refresh with a bundled `src/data/projects.json` fallback (filtered to repositories with descriptions)

## Local Development

```bash
npm install
npm run dev
```

The app runs on `http://localhost:3000`.

### Useful Scripts

- `npm run dev` — Start the Vite dev server on port 3000
- `npm run build` — Build production static bundle to `dist/`
- `npm run preview` — Preview the production build locally
- `npm run typecheck` — Run strict TypeScript checking (`tsc --noEmit`)
- `npm run sync-repos` — Refresh `src/data/projects.json` via `GH_PAT` and the GitHub GraphQL API

## Deploying to Vercel

1. Push this repository to GitHub.
2. Import the repository in [Vercel](https://vercel.com/new).
3. Vercel automatically detects **Vite** via `vercel.json`:
   - **Install Command:** `npm install`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. No environment variables are required for deployment (public GitHub repositories are refreshed automatically in the browser with `src/data/projects.json` as fallback).
5. Optional: store `GH_PAT` in your local `.env` or GitHub Actions secrets if you run `npm run sync-repos` to refresh the bundled snapshot.
