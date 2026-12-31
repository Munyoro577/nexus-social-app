# Nexus — Social + AI

Full-stack social platform with built-in AI assistant.

## Stack

- **Frontend:** Vanilla JS, CSS custom properties, responsive grid layout
- **Backend:** Cloudflare Workers (Edge)
- **Database:** Cloudflare D1 (SQLite-compatible)
- **Auth:** Abstracted service layer (currently mock, ready for real provider)
- **AI:** Abstracted service layer (currently mock, ready for real provider)

## Project Structure

```
nexus/
├── public/                  # Frontend (static assets)
│   ├── index.html           # App entry point
│   ├── css/
│   │   └── styles.css       # Design tokens + responsive system
│   └── js/
│       ├── config.js        # Centralized configuration
│       ├── services.js      # Service layer (API + mock fallback)
│       └── app.js           # Application logic, onboarding, rendering
├── src/
│   ├── api/
│   │   ├── index.js         # Workers entry point, router
│   │   ├── lib/
│   │   │   └── utils.js     # Shared utilities (auth, CORS, validation)
│   │   └── routes/
│   │       ├── auth.js      # POST /sign-up, /sign-in, /sign-out, GET /session
│   │       ├── users.js     # GET/PUT /users/me, search
│   │       ├── posts.js     # GET/POST /posts, like/save
│   │       ├── messages.js  # conversations, messages
│   │       ├── ai.js        # personas, conversations, messages, usage
│   │       ├── media.js     # list, upload
│   │       ├── notifications.js # list, mark read
│   │       └── onboarding.js    # get, update, complete
│   └── db/
│       └── schema.sql       # D1 database schema (16 tables)
├── package.json
├── wrangler.toml            # Cloudflare Workers config
├── .dev.vars.example        # Environment variables template
└── .gitignore
```

## Cloudflare deployment

```bash
# Install dependencies
npm install

# Authenticate and create the production resources
npx wrangler login
npx wrangler d1 create nexus-db
npx wrangler r2 bucket create nexus-media
# Put the D1 database_id returned above into wrangler.toml

# Create the database schema and production signing secret
npm run db:migrate
npx wrangler secret put JWT_SECRET

# Build the PWA and deploy its pages, API, and Worker
npm run worker:deploy
```

The deploy command serves the static PWA and `/api/*` from one Worker origin. Cloudflare prints the public `https://nexus.<account>.workers.dev` URL; open it on your phone and use **Add to Home Screen**. Signed-in feed posts/comments refresh every 5 seconds and conversations refresh every 3 seconds. AI is mock-backed by default; configure a provider only if switching `AI_PROVIDER`.

Keep `JWT_SECRET` private and use a unique, long random value. Do not deploy while the D1 `database_id` is still the placeholder.

### Deploy through GitHub Actions

The **Deploy Nexus to Cloudflare** workflow provisions the `nexus-db` D1 database if needed, applies the schema, and deploys the PWA and API directly through Cloudflare's API. Add `CLOUDFLARE_API_TOKEN` as a repository Actions secret and `CLOUDFLARE_ACCOUNT_ID` as a repository Actions variable, then run the workflow from the **Actions** tab. The token needs Workers Scripts Edit and D1 Edit access for the account. The workflow creates a random `JWT_SECRET` on the Worker the first time and preserves it for subsequent deployments.

When R2 is not configured, small media uploads are stored in D1 (up to 1 MB per image or video, in PNG, JPEG, GIF, WebP, MP4, or WebM formats). This avoids activating a separate object-storage product and stays within D1's free-plan quotas for light MVP use; larger media needs R2 or another object store.

## Architecture

### Data Flow
```
UI → Service Client → API Endpoint → Backend Service → Repository → Database
```

### Service Boundaries
- AuthService, UserService, PostService, MessageService, AIService, MediaService, NotificationService, OnboardingService

### Database Entities
users, profiles, onboarding, interests, user_interests, follows, posts, comments, reactions, conversations, conversation_participants, messages, ai_conversations, ai_messages, ai_usage, media, notifications, privacy_settings, sessions

## Development Status

- **Onboarding:** Working state machine with localStorage persistence, API sync when authenticated
- **Responsive:** CSS Grid app shell, 5 breakpoint tiers, matchMedia + visualViewport
- **Backend:** Cloudflare Worker API with D1-backed auth, feed, comments, and direct messages
- **Auth:** Email/password sessions backed by D1
- **AI:** Mock-backed by default, with optional Workers AI, OpenAI, or Anthropic providers
- **Security:** Secrets server-side only, no secrets in client code

## Run the MVP on a phone

```bash
npm install
cp .dev.vars.example .dev.vars
npm run worker:dev -- --ip 0.0.0.0
```

Local preview reads secrets from the ignored `.dev.vars` file. Use the public Cloudflare URL from the deployment instructions for installation on a phone; a production HTTPS origin is needed for phone PWA installation. AI is mock-backed by default to avoid unconfigured provider calls; opt in to Workers AI by adding the binding and selecting `AI_PROVIDER = "workers"`.
