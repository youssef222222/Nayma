# Project memory

## Product intent & audience

- App name: **Nayma** — task/productivity management platform with admin oversight
- Core features: tasks, reminders, events, payments, user management
- Built-in AI assistant (also called "Nayma") scoped to productivity/planning only
- Assistant purpose: organizing the user's day — tasks, planning, time, productivity
- Assistant stays on-topic: off-topic requests (e.g. CV creation) get a polite redirect back to planning
- When user requests planning help, assistant asks about today's activities (work, study, sports, etc.) rather than generic questions
- Assistant identity & scope enforced via system prompt
- Role system: users, staff, admin
- Admin dashboard with user management actions: suspend, delete, grant staff, edit
- Activity Log tracks all admin actions with per-type filtering, icons, and color coding
- User Detail Drawer shows full profile: task stats, reminders, events, payments, recent activity
- Theme preference persisted per-user in database so it follows them across browsers/devices

## Brand personality & voice

- User communicates in Moroccan Darija; assistant responds in Darija
- Tone: casual, direct, helpful — production-grade but approachable
- In-app assistant persona: friendly, focused, keeps users on track with planning

## Visual design & UX direction

- Dark mode supported app-wide (planner, calendar, stats, reminders, pomodoro, budget, profile, settings, admin, auth, landing)
- Multi-language UI: Darija, French, English, Arabic — RTL support required for Arabic and Darija
- Admin dashboard uses tabbed navigation
- Drawer pattern for detail views (User Detail Drawer)
- Activity Log: filterable by action type, each type has distinct icon + color
- Use Lucide React icons throughout (per global instructions)
- Tailwind CSS for styling; JSX + React hooks
- Import via `@/` path alias (maps to `src/`)
- Landing page hero: animated floating feature cards orbiting/around dashboard mockup
  - Cards highlight AI Assistant, Pomodoro, Budget features
  - Each card has distinct animation for natural, lively feel
  - Uses blur, shadow, brand-coordinated colors
  - Cards hidden on small/mobile screens to stay lightweight
- Design goal: "wow" factor, visually arresting — not generic/cookie-cutter

## Decisions, constraints & rationale

- Framework: vite-react
- No additional UI/theme/icon packages beyond what template provides; Lucide React for all icons
- i18n covers 4 languages including Darija as a first-class locale
- Global design instructions in `.bolt/prompt` are authoritative — beautiful, production-worthy, non-cookie-cutter
- Added `theme_preference` column to `profiles` table to persist dark/light choice per user
- Theme resolution logic: read `localStorage` first (fast initial paint), then override with `themePreference` from DB after login
- When user toggles theme, preference is saved to DB automatically
- On login from a new browser, DB preference is applied automatically — last user choice wins
- Assistant system prompt defines identity ("Nayma", planning assistant) and scope guardrails
- Hero animated cards purposefully hidden on mobile to keep UX light and performant

## Open questions & assumptions

- AI assistant backend/provider (API, model) not yet detailed
- User-facing (non-admin) UI scope not yet detailed beyond theme support and landing hero
- Payment system specifics (provider, flow) not yet clarified
- Auth/registration flow partially inferred (auth context fetches profile incl. theme_preference); full flow not described
- Deployment target unknown