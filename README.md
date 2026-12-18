# Eric Preventivi

Quote management app for "azienda termoidraulica di eric" (React + Vite, Firebase Auth/Firestore).

Live: https://eric-preventivi.web.app (Firebase project `n8n-yamehomepub`).

## Architecture

- Static app on Firebase Hosting (site `eric-preventivi`). The Firebase web config is loaded at runtime from `/__/firebase/init.json`, so the bundle contains no API key.
- AI logo generation goes through the `generateLogo` callable Cloud Function (`functions/`, region `europe-west2`). The Gemini key is the Secret Manager secret `GEMINI_API_KEY` and never reaches the browser. The function only accepts allowed origins and signed-in allowed users, takes no input, uses a fixed prompt and model, and enforces a daily quota.
- **Never put a Gemini key in a `VITE_*` variable.** CI fails if `AIza` appears in `dist/`.

## Run locally

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in the Firebase web config.
3. `npm run dev`

## Deploy

```bash
npm run build
cd functions && npm install && cd ..
firebase deploy --only "functions,hosting:app" --project n8n-yamehomepub
```
