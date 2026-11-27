# Hub QR Attendance System

A fast, spoof-resistant digital office attendance system built with **Next.js (App Router + TypeScript + Tailwind CSS)** and **Supabase (PostgreSQL + Google OAuth)** to replace pen-and-paper sign-in books.

## Key Capabilities

- **Printed A4 QR Poster (`/admin/qr`):** High-resolution SVG wall poster with 1-click regeneration (immediately invalidates photos of old sheets).
- **Google Sign-In + Admin Gmail Allowlist (`/admin/staff`):** Works with personal `@gmail.com` accounts—no paid Google Workspace domain required.
- **Admin Security Toggles (`/admin/settings`):**
  - **Wi-Fi IP Check ON + GPS Geofence ON:** Enforces **strict AND** (must match both).
  - **Either Toggle ON:** Enforces that single check.
  - **Both Toggles OFF:** QR-only mode (active allowlisted Gmail + current QR token).
- **Spoof-Safe Dual-Stack IPv4/IPv6 + ISP Drift Alert:** Prioritizes edge-verified headers (`cf-connecting-ip`, `x-vercel-forwarded-for`, rightmost `x-forwarded-for`), supports IPv6 `/64` Wi-Fi router subnets, and warns admins on `/admin` if their ISP rotates the office IP.
- **Embedded WebView Guard (`/scan`):** Detects WhatsApp, Instagram, Google Lens, and in-app camera WebViews and prompts staff to open directly in Chrome or Safari.
- **Anti-Buddy-Punching Device Lock:** Binds each staff member's phone browser via an HMAC-signed `HttpOnly` cookie on first check-in (`Bound` / `Unbound` status + 1-click **Reset Device Lock** in `/admin/staff`).
- **One Shift Per Day + Manual Shift Overrides:** 5-minute check-out cooldown prevents accidental double-scans; admins can resolve missed check-outs via **Edit / Close Shift**, logged with `{ before, after }` snapshots in `/admin/audit`.

## Quick Setup

1. **Database & RLS Policies:**
   Open your Supabase project's **SQL Editor** and run [`supabase/migrations/0001_initial_schema.sql`](./supabase/migrations/0001_initial_schema.sql).
2. **Google OAuth Provider:**
   In **Supabase → Authentication → Providers → Google**, enable Google Sign-In and add `http://localhost:3000/auth/callback` (and your production URL) to **Redirect URLs**.
3. **Environment Variables:**
   Copy `.env.example` to `.env.local` and set your Supabase keys plus `BOOTSTRAP_ADMIN_EMAIL` (your personal Gmail, which is automatically provisioned as the initial Admin on first login).
4. **Run Locally:**
   ```bash
   npm install
   npm run dev
   ```
