# AI Buddy

A voice-first peer-learning app with Supabase authentication, subject onboarding, simulated matchmaking, and a spoken AI practice partner. Study transcripts are saved privately to the signed-in student's account.

## Run locally

```bash
npm install
```

Configure `.env.local` with:

```env
DEEPSEEK_API_KEY=your-newly-rotated-deepseek-key
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
```

The Supabase publishable key is intended for browser use; never use a Supabase `service_role` key in this app. Keep the DeepSeek key server-only: never put it in React code or a `VITE_` variable. Environment files are ignored by Git.

In the Supabase dashboard, open **SQL Editor**, run [`supabase/schema.sql`](./supabase/schema.sql), and enable email/password sign-in under **Authentication → Providers**. If email confirmation is enabled, new accounts must confirm their email before logging in.

Start the API and frontend in separate terminals:

```bash
npm run server
```

```bash
npm run dev
```

Open the Vite URL shown in the second terminal.

## Authentication and chat history

Sign-up, login, session persistence, and sign-out use Supabase Auth. The selected subject is saved in the authenticated user's metadata. Voice conversation transcripts are saved in `study_messages` and are only readable by the account that created them, enforced by row-level security.

## Voice support

AI Buddy uses the browser SpeechSynthesis API for spoken explanations and Web Speech Recognition for voice input. Voice recognition is supported in current Chrome and Edge versions; allow microphone access when prompted.

This MVP has no live matchmaking server, so sessions currently use AI Buddy. Real-time groups of 2–3 students require a shared presence service and WebRTC/signaling backend.
