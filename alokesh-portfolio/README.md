# Alokesh Bhattacharya — portfolio and leisure

A React + Vite portfolio with a dedicated Diwali experience, calendar-driven Indian festival themes, and a playable 8-ball pool game.

## Run locally

```powershell
npm install
npm run dev
```

Open the address printed by the server (`http://127.0.0.1:4173`). The app reads upcoming events from Google's public **Holidays in India** calendar. The server fetches and parses the public ICS feed so the browser does not need a Google API key or a cross-origin exception.

Build and run the production version:

```powershell
npm run build
npm start
```

## NOVA local knowledge and code proposals

NOVA is available from the floating button in the portfolio and leisure lobby while the local server is running. **Ask / Local** retrieves factual answers from the portfolio profile and public GitHub repository metadata without a hosted AI provider or per-request AI billing. GitHub data is fetched from its public API and cached in memory for six hours; profile facts remain available if GitHub cannot be reached. LinkedIn blocks automated profile reads, so LinkedIn details are limited to the information already present in the portfolio profile. This is retrieval, not model fine-tuning or a generative local model.

Completed pool matches are kept privately on the same device in `.local-data/pool-match-history.json` (ignored by Git). NOVA uses aggregate shot and outcome statistics to adjust its play and recommended power over time; the UI exposes aggregate training status, not the raw history. Matches abandoned before completion are not saved. This lightweight adaptation is not neural-network training.

**Code / Provider** creates a reviewable proposal and displays a diff; source files are changed only after you select **Approve & Apply**. Proposals expire after 10 minutes and are rejected if their source files changed in the meantime. Discarding a proposal makes no file changes. Source-editing routes are disabled in production. Code proposals still require the optional hosted provider configuration below and may incur provider charges.

To enable AI requests, open the ignored `.env` file in this folder and set your provider configuration. `.env.example` shows the required format. Keep the API key in `.env` only; it is ignored by Git and must never be committed or added to frontend code:

```env
NOVA_API_BASE_URL=https://api.openai.com/v1
NOVA_API_KEY=your-provider-key
NOVA_MODEL=gpt-4.1-mini
```

Restart `npm run dev` after editing `.env`. The server loads it automatically; existing process environment variables take precedence. NOVA uses an OpenAI-compatible `/chat/completions` endpoint. Hosted endpoints must use HTTPS; HTTP is accepted only for a loopback/local model. The server sends the prompt, recent conversation, and a bounded selection of relevant portfolio source files to the configured provider. The API key remains server-side and is never returned to the browser. Do not send sensitive information in prompts. Local development is required for generating, applying, or discarding proposals.

The festival experience opens automatically from two days before a calendar event through the event date (India time). The next event can also be opened manually from the hero's festival card. Diwali has its own interactive JSX experience; other festivals have distinct layouts, artwork, palettes, and greetings. National/patriotic observances use a separate, quiet tricolour design with no cracker effects. Add `?festival-preview=1` to the URL to preview Diwali.

## Structure

- `src/components/assistant/` — NOVA local Q&A and optional code-proposal interface
- `src/components/festivals/` — festival experiences, overlays, artwork, and effects
- `src/components/pool/` — 8-ball game, physics, input, rendering, rules, training, and dialogs
- `src/components/portfolio/` — portfolio sections and project details
- `src/components/shared/` — entry/lobby UI and shared ambient effects
- `src/data/profile.js` — editable profile, skills, projects, experience, and education
- `src/data/novaKnowledge.js` — local retrieval corpus and public GitHub metadata
- `poolMatchMemory.js` — private local match persistence and aggregate training profile
- `server.mjs` — local/prod server, calendar and NOVA APIs, and pool-training endpoints
- `public/company-logos/` — locally bundled real employer logo assets
- `src/hooks/useIndianFestivals.js` — calendar loading and India-time festival window

Personal home address and phone details from the profile export are intentionally not displayed on the public-facing portfolio. The contact section uses email and LinkedIn instead.

Experience entries are grouped by employer with roles, dates, locations, and skills. Employer marks are local copies of the real logos, so the timeline does not call external image services at runtime. Sources: [Cognizant logo](https://commons.wikimedia.org/wiki/File:Cognizant_logo_2022.svg), [HLTHTek](https://hlthtek.com/images/B-T-HLTH.svg), [NICT](https://www.nictindia.com/Images/logo.jpg), and [Cricket Association of Bengal](https://www.cricketassociationofbengal.com/img/logo.png).

National observances and patriotic dates (including Independence Day, Republic Day, Netaji's birthday, Gandhi Jayanti, and Armed Forces observances) use a separate reflection layout without fireworks or festival effects.
