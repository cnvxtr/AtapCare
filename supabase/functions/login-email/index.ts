// Edge Function: resolusi nama pengguna -> email untuk login.
// Email hanya dibuka SETELAH kata sandi terverifikasi - anon tidak bisa
// memanen email milik pengguna lain dari nama penggunanya.
// Deploy: supabase functions deploy login-email
import { createClient } from "npm:@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const supabaseAnonKey = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")!)["default"];
const supabaseSecretKey = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!)["default"];

// Service client: membaca users.username tanpa terkena RLS.
const service = createClient(
  supabaseUrl,
  supabaseSecretKey,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
};

const MAX_FAILS = 5;
const LOCK_MINUTES = 15;

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: corsHeaders });
}

async function getThrottle(email: string) {
  const { data } = await service
    .from("login_throttle")
    .select("fail_count, locked_until")
    .eq("email", email)
    .maybeSingle();
  return data as { fail_count: number; locked_until: string | null } | null;
}

async function clearThrottle(email: string) {
  await service.from("login_throttle").delete().eq("email", email);
}

async function recordFail(email: string) {
  const row = await getThrottle(email);
  const now = Date.now();
  // Kunci lama sudah lewat -> mulai hitung ulang.
  const prev =
    row?.locked_until && new Date(row.locked_until).getTime() > now ? row.fail_count : row?.fail_count ?? 0;
  const fail_count = prev + 1;
  const locked_until =
    fail_count >= MAX_FAILS ? new Date(now + LOCK_MINUTES * 60 * 1000).toISOString() : null;
  await service.from("login_throttle").upsert({ email, fail_count, locked_until, updated_at: new Date().toISOString() });
  return { fail_count, locked_until };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });

  let body: { identifier?: string; password?: string };
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const identifier = typeof body.identifier === "string" ? body.identifier.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!identifier || !password) return json({ error: "invalid_credentials" }, 401);

  // Identifier berupa email -> langsung dipakai; selain itu -> cari via username.
  let email = identifier.toLowerCase();
  if (!identifier.includes("@")) {
    const { data } = await service
      .from("users")
      .select("email")
      .eq("username", identifier)
      .maybeSingle();
    if (!data?.email) return json({ error: "invalid_credentials" }, 401);
    email = String(data.email).toLowerCase();
  }

  // Kunci sementara setelah 5x salah.
  const throttle = await getThrottle(email);
  if (throttle?.locked_until && new Date(throttle.locked_until).getTime() > Date.now()) {
    return json({ error: "too_many_attempts", locked_until: throttle.locked_until }, 429);
  }

  // Bukti kata sandi sebelum email diakui - jawaban gagal selalu generik.
  const probe = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await probe.auth.signInWithPassword({ email, password });
  if (error) {
    await recordFail(email);
    // Tetap generik agar tidak bocorkan status akun.
    return json({ error: "invalid_credentials" }, 401);
  }

  // Akun nonaktif / ditandai terhapus tetap diblokir walau sandi benar.
  const { data: account } = await service
    .from("users")
    .select("status, is_deleted")
    .eq("email", email)
    .maybeSingle();
  if (!account || account.status === "nonaktif" || account.is_deleted) {
    return json({ error: "invalid_credentials" }, 401);
  }

  await clearThrottle(email);
  return json({ email });
});
