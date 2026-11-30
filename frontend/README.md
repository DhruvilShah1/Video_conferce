# Meetly frontend

React, Vite, and Tailwind CSS v4 client for the video-conferencing app.

## Local development

1. Install Node.js 20.19+ or 22.12+.
2. From `frontend`, run `npm install`.
3. Start the frontend with `npm run dev`.
4. Start the backend separately; the local socket URL defaults to
   `http://localhost:5000`.

The browser must have camera and microphone permissions. `getUserMedia` is
available on HTTPS deployments and on localhost during development.

## Deploy the frontend to Vercel

1. Import the repository into Vercel. Set **Root Directory** to the repository
   root or `frontend` (never `backend`).
2. The root `vercel.json` builds `frontend` when using the repository root.
   If **Root Directory** is `frontend`, its `vercel.json` builds and publishes
   `dist`.
3. Add the project environment variable `VITE_SOCKET_URL` with the public HTTPS
   URL of the backend, for example `https://meet-api.example.com`.
4. Redeploy after setting the environment variable.

Copy `.env.example` for the expected frontend variable name. Do not use
`localhost` for the production backend URL.

## Backend hosting requirement

Vercel hosts the static frontend; this app's Socket.IO + mediasoup backend
cannot run as a Vercel serverless function. Host `backend` on a persistent
server that supports long-lived WebSockets and inbound mediasoup UDP/TCP
traffic. Set `PORT`, `CORS_ORIGINS` (include the exact Vercel site origin), and
`MEDIASOUP_ANNOUNCED_ADDRESS` to the backend's public, reachable IP address.
Open the configured mediasoup worker UDP/TCP port range (`MEDIASOUP_MIN_PORT`
through `MEDIASOUP_MAX_PORT`) in the server firewall. Start it with `npm start`
from `backend`.

After deploying the backend, use its HTTPS URL for `VITE_SOCKET_URL`. HTTPS is
required for camera and microphone access on the Vercel site.

## Checks

- `npm run build`
- `npm run lint`
