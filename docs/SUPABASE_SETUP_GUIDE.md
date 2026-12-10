# CollegeHR Pro — Production Setup & Deployment Guide

## 1. Create a Supabase Project
1. Sign in at [supabase.com](https://supabase.com) and create a new project in **Mumbai (`ap-south-1`)** for lowest latency in India.
2. Save your **Project URL** and **Anon (public) Key** from **Project Settings -> API**.
3. Never expose `service_role` in frontend code or `.env` variables prefixed with `VITE_`.

## 2. Run the Complete Database Schema & RLS
1. Open **SQL Editor** in the Supabase Dashboard.
2. Copy the entire contents of `supabase/migrations/001_initial_schema.sql` and run it.
3. Verify in **Table Editor** and **Storage** that all 25 tables, RLS policies, and the 4 buckets (`attendance-selfies`, `employee-docs`, `payslips`, `logos`) were created.
4. Confirm Realtime is enabled for `attendance`, `leave_requests`, and `notices` under **Database -> Publications -> supabase_realtime**.

## 3. Configure Authentication (Email + Phone OTP)
1. Under **Authentication -> Providers**, ensure **Email** is enabled.
2. To enable **Phone OTP**, configure your SMS provider (e.g., MSG91 / Twilio) under **Authentication -> Providers -> Phone**.
3. Create your initial Principal account in **Authentication -> Users**, then update its role in `public.profiles`:
   ```sql
   UPDATE public.profiles SET role = 'super_admin' WHERE email = 'principal@vidyavikas.edu.in';
   ```

## 4. Set Environment Variables
Copy `.env.example` to `.env` (or configure in your hosting/AI Studio Secrets panel):
```env
VITE_SUPABASE_URL="https://YOUR_PROJECT_REF.supabase.co"
VITE_SUPABASE_ANON_KEY="YOUR_SUPABASE_ANON_KEY"
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
APP_URL="https://your-production-domain.com"
```

## 5. Deploy Supabase Edge Functions
Install the Supabase CLI (`npm i -g supabase`) and deploy:
```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF

# Store server-side Gemini key in Supabase Secrets
supabase secrets set GEMINI_API_KEY=your_gemini_api_key

# Deploy all 5 Edge Functions
supabase functions deploy ai-insights
supabase functions deploy verify-attendance
supabase functions deploy run-payroll
supabase functions deploy scheduled-backup
supabase functions deploy invite-staff
```
To schedule weekly automated backups (`scheduled-backup`), enable `pg_cron` in Supabase Extensions and schedule an HTTP POST via `pg_net` every Sunday at 02:00 IST.

## 6. Build & Publish the Progressive Web App (PWA)
1. Run `npm install` and `npm run build` to generate the service worker (`sw.js`), Web App Manifest (`manifest.webmanifest`), and optimized bundle in `dist/`.
2. Serve with `npm start` (runs `server.ts` on port `3000` with `/api/ai-insights` proxy) or deploy the frontend to Vercel/Netlify/Cloud Run with HTTPS enabled (required for Camera, GPS Geolocation, and PWA installation).
3. On Android Chrome or iOS Safari, open the app and tap **Install App** (or **Share -> Add to Home Screen** on iOS).
