import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const email = process.env.LOGIN_ALIAS_EMAIL?.trim();
  if (!url || !key || !email) return NextResponse.json({ error: "Acesso por usuário ainda não configurado." }, { status: 503, headers: { "Cache-Control": "no-store" } });

  let body: { username?: unknown; password?: unknown };
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Dados de acesso inválidos." }, { status: 400 }); }
  if (typeof body.username !== "string" || body.username.trim().toLowerCase() !== "centroar" || typeof body.password !== "string" || !body.password || body.password.length > 1024) {
    return NextResponse.json({ error: "Usuário ou senha inválidos." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const { data, error } = await db.auth.signInWithPassword({ email, password: body.password });
  if (error || !data.session) return NextResponse.json({ error: "Usuário ou senha inválidos." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token }, { headers: { "Cache-Control": "no-store" } });
}
