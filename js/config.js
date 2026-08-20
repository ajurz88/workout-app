// Fill these in with your Supabase project's values (Project Settings → API).
// The anon key is safe to ship in client-side code — it only has the
// permissions granted by your database's Row Level Security policies.
export const SUPABASE_URL = 'https://tqchaeeqkorxvwdjvfbl.supabase.co';
export const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRxY2hhZWVxa29yeHZ3ZGp2ZmJsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ0MDAyMTEsImV4cCI6MjA5OTk3NjIxMX0.iQUwUMLaD0hoJ1y5G6ELTdMBvwcgux4CItjk6GofbFg';

// Shared secret sent as a header on every request (see supabaseClient.js).
// Row Level Security policies (schema.sql) check this header before
// allowing any read/write — must match the value used in your RLS policies.
// Not real authentication (it ships in this file, same as the anon key
// above), but it stops casual scraping/bots since the anon key alone is no
// longer sufficient.
export const APP_SECRET = 'c8126ef5ef61cd7d0523bba6f1f20fd3826d24969265baf5';
