import { createClient } from "@supabase/supabase-js";
import { sendNotification, setVapidDetails } from "web-push";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Item = { id: string; client_snapshot: { name?: string }; scheduled_date: string | null; status: string; equipment: Array<{ nextMaintenance?: string; warrantyUntil?: string }>; finance: { service?: number; materials?: number; extra?: number; discount?: number; received?: number; paymentStatus?: string } };
function dayInSaoPaulo() { const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date()); const get = (type: string) => parts.find(p => p.type === type)?.value || ""; return `${get("year")}-${get("month")}-${get("day")}`; }
function daysBetween(a: string, b: string) { return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000); }
function remaining(f: Item["finance"]) { return Math.max(0, Number(f.service || 0) + Number(f.materials || 0) + Number(f.extra || 0) - Number(f.discount || 0) - Number(f.received || 0)); }

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!url || !serviceKey || !publicKey || !privateKey || !subject) return NextResponse.json({ error: "Configuração incompleta" }, { status: 503 });
  setVapidDetails(subject, publicKey, privateKey);
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const [servicesResult, subscriptionsResult, settingsResult] = await Promise.all([
    db.from("services").select("id,client_snapshot,scheduled_date,status,equipment,finance"),
    db.from("push_subscriptions").select("id,endpoint,p256dh,auth_key"),
    db.from("app_settings").select("reminders").eq("id", 1).maybeSingle()
  ]);
  const error = servicesResult.error || subscriptionsResult.error || settingsResult.error;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const now = dayInSaoPaulo();
  const lead = settingsResult.data?.reminders || { appointments: 1, maintenance: 7, warranty: 7 };
  const alerts: { service_id: string; kind: string; title: string; body: string }[] = [];
  for (const service of (servicesResult.data || []) as Item[]) {
    const name = service.client_snapshot?.name || "Cliente não informado";
    if (service.scheduled_date && !["concluído", "cancelado"].includes(service.status)) {
      const days = daysBetween(now, service.scheduled_date);
      if (days >= 0 && days <= Number(lead.appointments ?? 1)) alerts.push({ service_id: service.id, kind: "appointment", title: days === 0 ? "Atendimento hoje" : "Atendimento próximo", body: `${name} · ${service.scheduled_date.split("-").reverse().join("/")}` });
      if (days < 0) alerts.push({ service_id: service.id, kind: "overdue", title: "Atendimento atrasado", body: name });
    }
    if (remaining(service.finance || {}) > 0 && service.finance?.paymentStatus === "Pendente") alerts.push({ service_id: service.id, kind: "payment", title: "Pagamento pendente", body: name });
    for (const [i, eq] of (service.equipment || []).entries()) {
      for (const [kind, value, days] of [["maintenance", eq.nextMaintenance, Number(lead.maintenance ?? 7)], ["warranty", eq.warrantyUntil, Number(lead.warranty ?? 7)]] as const) {
        if (value && daysBetween(now, value) >= 0 && daysBetween(now, value) <= days) alerts.push({ service_id: service.id, kind: `${kind}-${i}`, title: kind === "maintenance" ? "Manutenção próxima" : "Garantia próxima do vencimento", body: name });
      }
    }
  }
  let sent = 0;
  for (const subscription of subscriptionsResult.data || []) {
    for (const alert of alerts) {
      const { data: log, error: logError } = await db.from("sent_notifications").insert({ subscription_id: subscription.id, service_id: alert.service_id, kind: alert.kind, send_date: now }).select("id").single();
      if (logError?.code === "23505") continue;
      if (logError || !log) continue;
      try {
        await sendNotification({ endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth_key } }, JSON.stringify({ title: alert.title, body: alert.body, url: "/", tag: `${alert.kind}-${alert.service_id}` }));
        sent++;
      } catch (e) {
        await db.from("sent_notifications").delete().eq("id", log.id);
        const statusCode = (e as { statusCode?: number }).statusCode;
        if (statusCode === 404 || statusCode === 410) await db.from("push_subscriptions").delete().eq("id", subscription.id);
      }
    }
  }
  return NextResponse.json({ ok: true, sent });
}
