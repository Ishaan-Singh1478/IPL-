# IPL Universe — SIM IPL 2027

Complete IPL Auction, Franchise Management & Cricket Simulation Platform.

## Quick Start (Windows — One Click)
1. Extract this zip folder anywhere on your PC.
2. Make sure **Node.js 22 or newer** is installed (https://nodejs.org/).
3. Double-click **`START_IPL_UNIVERSE.bat`**.
   - On first run it installs dependencies automatically (~1 minute).
   - It opens **http://localhost:4000** in your browser.

## Manual Start (Windows / macOS / Linux)
```bash
npm install
npm run build   # optional — pre-built dist/ is already included
npm start
```
*(On Windows PowerShell, use `npm.cmd` instead of `npm` if script execution is blocked.)*

Then open **http://localhost:4000**.

## Initial PINs (10 Franchises + Super Admin)
On first launch, a fresh SQLite database is automatically seeded from `data/seed_data.json` (both PDF 1's 466-player pool and PDF 2's 224 post-trade squad players), and all 11 initial PINs are saved locally to **`CREDENTIALS.txt`** inside the folder.

- Change any PIN anytime inside **Admin & Security → Security & PINs**.
- PINs are hashed securely with `scrypt` + salt and are never exposed in frontend code.

## Modules Included
- **Command Centre** — Overview of all 10 IPL franchises, purses, squad counts & live matches
- **Mega Auction Room** — Manual Admin bidding across all 10 franchises with squad/overseas/purse guardrails, undo, SOLD/UNSOLD announcements & WebSocket sync
- **Franchises & XI** — Playing XI (max 4 OS), Captain, Wicketkeeper, Impact Player, batting order & per-player tactics
- **Live Match Centre** — Interactive toss animation, 4 pitch types (`Flat`, `Green`, `Dry`, `Hard Wicket`), weather & rain/DLS target adjuster, Normal/Fast/Instant ball-by-ball simulation, automatic over-by-over tactical checkpoint, commentary, scorecard & SVG worm chart
- **Tournament Manager** — Multi-season leagues (45 / 70 / 90 matches), exact IPL NRR points table, auto playoffs (`Q1`, `Eliminator`, `Q2`, `Final`), Orange/Purple Cap & MVP
- **Player Database** — 476 master players, 466 PDF 1 pool, PDF reconciliation report, CRUD & bulk CSV/JSON import/export
- **Stats & Records** — Batting, Bowling, MVP & Team analytics
- **Admin & Security** — PIN resets, lockouts, active session revocation & audit logs

## Note on Multiplayer (Playing Together Online)
This package runs a full local server on `http://localhost:4000`.
- On the **same Wi-Fi/LAN**, friends can open `http://<host-PC-IP>:4000`.
- Over the **internet**, deploy the folder to a Node.js host (e.g. Render, Railway, or a VPS) or share temporarily with a tunnel (e.g. Cloudflare Tunnel / ngrok).
