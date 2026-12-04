
# Nayma — Productivity App

## Online mode (default)

The app runs on Supabase cloud. No extra setup needed — credentials are in `.env`.

## Offline mode (local Supabase with Docker)

This lets you run the full app on your PC without internet. The code stays identical — only the database URL changes.

### Prerequisites

1. **Docker Desktop** — install from <https://www.docker.com/products/docker-desktop>
2. **Node.js 18+** — install from <https://nodejs.org>
3. **Supabase CLI** — run:
   ```
   npm install -g supabase
   ```

### Steps

1. **Clone the project** (or copy the folder) to your PC.

2. **Install dependencies:**
   ```
   npm install
   ```

3. **Start local Supabase** (from the project root):
   ```
   supabase start
   ```
   This launches Postgres, Auth, Storage, and Realtime on `localhost`. The first run downloads Docker images (~500 MB) and takes a few minutes.

4. **Apply migrations** (creates all tables, policies, etc.):
   ```
   supabase db reset
   ```
   This runs every migration in `supabase/migrations/` and sets up the database schema.

5. **Create a `.env.local` file** in the project root with these values (the local Supabase output from step 3 shows them):
   ```
   VITE_SUPABASE_URL=http://localhost:54321
   VITE_SUPABASE_ANON_KEY=<anon key from supabase start output>
   ```
   The anon key is printed in the terminal when `supabase start` finishes — copy it from there.

6. **Start the app:**
   ```
   npm run dev
   ```

7. Open the URL shown in the terminal (usually `http://localhost:5173`).

### How to go back to online mode

Delete the `.env.local` file (or rename it). The app will use the cloud credentials from `.env` again.

### Notes

- Local data is separate from cloud data. Accounts and tasks created offline do NOT sync to the cloud.
- Each developer's local database is independent — your friends will have their own separate data.
- To reset the local database: `supabase db reset`
- To stop local Supabase: `supabase stop`
- To check status: `supabase status`

# Nayma
Full-stack web application built with Next.js and Supabase about organisation timining with an assistant AI

