"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { addDays, addMonths, addYears, endOfMonth, format, getDay, isSameMonth, parseISO, startOfMonth, startOfWeek, subMonths, subYears } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Bell, CalendarDays, Check, ChevronLeft, ChevronRight, CircleDollarSign, ClipboardList, CloudOff, Download, Ellipsis, ExternalLink, FileBarChart2, FileCheck2, Home, LogOut, Menu, Package, Plus, Search, Settings2, ShieldCheck, SlidersHorizontal, Trash2, Users, Wind, X } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import type { Client, ClientFields, Delivery, Photo, Service, Settings, Status } from "@/lib/types";
import { DEFAULT_TYPES, STATUS, emptyClient } from "@/lib/types";
import { withWarrantyDefaults } from "@/lib/warranty-defaults";
import { configured, setRemember, supabase } from "@/lib/supabase";
import { brl, clientName, clientPhone, dateBR, digits, mapsUrl, monthLabel, remaining, serviceTime, shortId, statusClass, today, total, whatsappUrl } from "@/lib/utils";
import ServiceEditor from "./ServiceEditor";
import { DeliveryEditor, DeliveryPage } from "./Deliveries";
import Warranties from "./Warranties";
import Notifications, { type NotificationItem } from "./Notifications";
import WarrantySettings from "./WarrantySettings";

type Page = "Início" | "Agenda" | "Clientes" | "Entregas" | "Garantias" | "Financeiro" | "Relatórios" | "Configurações" | "Conta";
type View = "dia" | "semana" | "mês" | "ano";
const nav: [Page, typeof Home][] = [["Início", Home], ["Agenda", CalendarDays], ["Clientes", Users], ["Entregas", Package], ["Garantias", FileCheck2], ["Financeiro", CircleDollarSign], ["Relatórios", FileBarChart2], ["Configurações", Settings2]];
const clientInputs: [keyof ClientFields, string][] = [["name", "Nome"], ["phone", "Telefone"], ["whatsapp", "WhatsApp"], ["address", "Endereço"], ["number", "Número"], ["neighborhood", "Bairro"], ["city", "Cidade"], ["complement", "Complemento"], ["reference", "Ponto de referência"]];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [online, setOnline] = useState(true);
  const [page, setPage] = useState<Page>("Início");
  const [editor, setEditor] = useState<Service | null | "new">(null);
  const [editorDate, setEditorDate] = useState<string | undefined>();
  const [services, setServices] = useState<Service[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [deliveriesReady, setDeliveriesReady] = useState(true);
  const [deliveryEditor, setDeliveryEditor] = useState<Delivery | "new" | null>(null);
  const [deliveryClientId, setDeliveryClientId] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [toast, setToast] = useState<{ text: string; error?: boolean } | null>(null);
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [remember, setRememberState] = useState(true);
  const [authBusy, setAuthBusy] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [date, setDate] = useState(() => parseISO(today()));
  const [view, setView] = useState<View>("mês");
  const [selectedDay, setSelectedDay] = useState(today());
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [techFilter, setTechFilter] = useState("");
  const [financeRange, setFinanceRange] = useState("mês");
  const [rangeStart, setRangeStart] = useState("");
  const [rangeEnd, setRangeEnd] = useState("");
  const [clientEditor, setClientEditor] = useState<Client | "new" | null>(null);
  const [clientForm, setClientForm] = useState<ClientFields>(emptyClient());
  const [clientOpen, setClientOpen] = useState<Client | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsForm, setSettingsForm] = useState({ company: withWarrantyDefaults(), service_types: DEFAULT_TYPES, technicians: [] as string[], reminders: { appointments: 1, maintenance: 7, warranty: 7 } });
  const [typeDraft, setTypeDraft] = useState(""); const [techDraft, setTechDraft] = useState("");
  const [installPrompt, setInstallPrompt] = useState<Event | null>(null);
  const [pushEnabled, setPushEnabled] = useState(false);

  const notify = useCallback((text: string, error = false) => { setToast({ text, error }); window.setTimeout(() => setToast(null), 5000); }, []);

  const load = useCallback(async () => {
    const db = supabase();
    const allRows = async (table: string) => {
      const rows: Record<string, unknown>[] = [];
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await db.from(table).select("*").order("id").range(offset, offset + 999);
        if (error) throw error;
        rows.push(...(data || []));
        if (!data || data.length < 1000) return rows;
      }
    };
    const [sr, cr, deliveryResult, pr, cfg] = await Promise.all([
      allRows("services"), allRows("clients"), allRows("deliveries").then(rows => ({ rows, ready: true })).catch(error => {
        if (error?.code === "PGRST205" || error?.code === "42P01") return { rows: [], ready: false };
        throw error;
      }), allRows("service_photos"),
      db.from("app_settings").select("*").eq("id", 1).maybeSingle()
    ]);
    if (cfg.error) throw cfg.error;
    setServices((sr as unknown as Service[]).sort((a, b) => `${a.scheduled_date || "9999"} ${a.start_time || ""}`.localeCompare(`${b.scheduled_date || "9999"} ${b.start_time || ""}`)));
    setClients((cr as unknown as Client[]).sort((a, b) => (a.name || "").localeCompare(b.name || "", "pt-BR")));
    setDeliveries(deliveryResult.rows as unknown as Delivery[]);
    setDeliveriesReady(deliveryResult.ready);
    setPhotos((pr as unknown as Photo[]).sort((a, b) => b.created_at.localeCompare(a.created_at)));
    setSettings(cfg.data as Settings | null);
    if (cfg.data) setSettingsForm({ company: withWarrantyDefaults(cfg.data.company || {}), service_types: cfg.data.service_types || DEFAULT_TYPES, technicians: cfg.data.technicians || [], reminders: { appointments: cfg.data.reminders?.appointments ?? 1, maintenance: cfg.data.reminders?.maintenance ?? 7, warranty: cfg.data.reminders?.warranty ?? 7 } });
  }, []);

  const verify = useCallback(async () => {
    try {
      const db = supabase(); const { data, error } = await db.auth.getUser();
      if (error || !data.user) { setUser(null); setAuthorized(false); setReady(true); return; }
      setUser(data.user);
      const membership = await db.from("admins").select("user_id").eq("user_id", data.user.id).maybeSingle();
      if (membership.error) throw membership.error;
      setAuthorized(Boolean(membership.data));
      if (membership.data) await load();
    } catch (e) { notify(e instanceof Error ? e.message : "Falha ao carregar os dados.", true); }
    finally { setReady(true); }
  }, [load, notify]);

  useEffect(() => {
    setOnline(navigator.onLine);
    const onOnline = () => setOnline(true); const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline); window.addEventListener("offline", onOffline);
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const onInstall = (e: Event) => { e.preventDefault(); setInstallPrompt(e); };
    window.addEventListener("beforeinstallprompt", onInstall);
    if (configured) {
      verify(); const { data } = supabase().auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") { setUser(null); setAuthorized(false); } if (event === "PASSWORD_RECOVERY") setResetMode(true); });
      return () => { data.subscription.unsubscribe(); window.removeEventListener("online", onOnline); window.removeEventListener("offline", onOffline); window.removeEventListener("beforeinstallprompt", onInstall); };
    }
    setReady(true);
    return () => { window.removeEventListener("online", onOnline); window.removeEventListener("offline", onOffline); window.removeEventListener("beforeinstallprompt", onInstall); };
  }, [verify]);

  useEffect(() => {
    if (!authorized || !("serviceWorker" in navigator) || !("PushManager" in window)) return;
    navigator.serviceWorker.ready.then(reg => reg.pushManager.getSubscription()).then(sub => setPushEnabled(Boolean(sub))).catch(() => {});
  }, [authorized]);

  async function togglePush() {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return notify("Este navegador não oferece notificações push.", true);
    if (!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) return notify("Configure a chave pública VAPID na Vercel.", true);
    try {
      const registration = await navigator.serviceWorker.ready;
      const old = await registration.pushManager.getSubscription();
      if (pushEnabled) {
        if (old) {
          const { error } = await supabase().from("push_subscriptions").delete().eq("endpoint", old.endpoint).eq("user_id", user!.id);
          if (error) throw error;
          await old.unsubscribe();
        }
        setPushEnabled(false); notify("Notificações desativadas neste dispositivo."); return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") return notify("Permissão de notificações não concedida.", true);
      const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY.replace(/-/g, "+").replace(/_/g, "/");
      const bytes = Uint8Array.from(atob(key.padEnd(Math.ceil(key.length / 4) * 4, "=")), c => c.charCodeAt(0));
      const subscription = old || await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
      const json = subscription.toJSON();
      const { error } = await supabase().from("push_subscriptions").upsert({ user_id: user!.id, endpoint: subscription.endpoint, p256dh: json.keys?.p256dh, auth_key: json.keys?.auth }, { onConflict: "endpoint" });
      if (error) throw error;
      setPushEnabled(true); notify("Notificações ativadas neste dispositivo.");
    } catch (e) { notify(e instanceof Error ? e.message : "Falha ao configurar notificações.", true); }
  }

  async function signIn(e: React.FormEvent) {
    e.preventDefault(); setAuthBusy(true);
    try {
      const identifier = loginIdentifier.trim();
      setRemember(remember);
      if (identifier.toLowerCase() === "centroar") {
        const response = await fetch("/api/auth/alias", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: identifier, password: loginPassword }), cache: "no-store" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Falha no login.");
        const { error } = await supabase().auth.setSession({ access_token: result.access_token, refresh_token: result.refresh_token });
        if (error) throw error;
      } else {
        const { error } = await supabase().auth.signInWithPassword({ email: identifier, password: loginPassword });
        if (error) throw error;
      }
      setLoginPassword(""); await verify();
    }
    catch (e) { notify(e instanceof Error ? e.message : "Falha no login.", true); }
    finally { setAuthBusy(false); }
  }
  async function recover() {
    if (!loginIdentifier.trim() || !loginIdentifier.includes("@")) return notify("Informe seu e-mail para recuperar a senha.", true);
    const { error } = await supabase().auth.resetPasswordForEmail(loginIdentifier.trim(), { redirectTo: window.location.origin });
    notify(error ? error.message : "Enviamos um link de recuperação para seu e-mail.", Boolean(error));
  }
  async function changePassword() {
    if (newPassword.length < 8) return notify("A senha deve ter pelo menos 8 caracteres.", true);
    const { error } = await supabase().auth.updateUser({ password: newPassword });
    notify(error ? error.message : "Senha alterada.", Boolean(error)); if (!error) { setNewPassword(""); setResetMode(false); }
  }
  async function signOut() { await supabase().auth.signOut(); setPage("Início"); }
  async function refresh() { try { await load(); } catch (e) { notify(e instanceof Error ? e.message : "Falha ao atualizar.", true); } }
  function newService(day?: string) { setEditorDate(day); setEditor("new"); }
  function navigateDate(direction: number) { const next = view === "ano" ? addYears(date, direction) : view === "mês" ? addMonths(date, direction) : addDays(date, direction * (view === "semana" ? 7 : 1)); setDate(next); setSelectedDay(format(next, "yyyy-MM-dd")); }

  async function deleteService(s: Service) {
    if (!window.confirm(`Excluir permanentemente a OS #${shortId(s.id)} e suas fotos?`)) return;
    const filePaths = photos.filter(p => p.service_id === s.id).map(p => p.path);
    if (filePaths.length) { const removal = await supabase().storage.from("service-photos").remove(filePaths); if (removal.error) return notify(removal.error.message, true); }
    const { error } = await supabase().from("services").delete().eq("id", s.id);
    if (error) return notify(error.message, true);
    setEditor(null); notify("Atendimento excluído."); await refresh();
  }
  async function duplicateService(s: Service) {
    const { error } = await supabase().from("services").insert({ client_id: s.client_id, client_snapshot: s.client_snapshot, scheduled_date: s.scheduled_date, start_time: s.start_time, end_time: s.end_time, technician: s.technician, description: s.description, priority: s.priority, status: "pendente", service_types: s.service_types, equipment: s.equipment, notes: s.notes, finance: s.finance });
    if (error) return notify(error.message, true);
    setEditor(null); notify("Atendimento duplicado."); await refresh();
  }
  function editClient(c: Client | "new") { setClientEditor(c); setClientForm(c === "new" ? emptyClient() : Object.fromEntries(clientInputs.map(([k]) => [k, c[k]])) as ClientFields); }
  function editDelivery(d: Delivery | "new", clientId = "") { setDeliveryClientId(clientId); setDeliveryEditor(d); }
  async function saveClient() {
    const query = clientEditor === "new" ? supabase().from("clients").insert(clientForm) : supabase().from("clients").update(clientForm).eq("id", (clientEditor as Client).id);
    const { error } = await query.select("id").single(); if (error) return notify(error.message, true);
    setClientEditor(null); notify("Cliente salvo."); await refresh();
  }
  async function deleteClient(c: Client) {
    if (!window.confirm(`Excluir ${c.name || "este cliente"}? O histórico de serviços será preservado, mas as entregas vinculadas serão excluídas.`)) return;
    const { error } = await supabase().from("clients").delete().eq("id", c.id); if (error) return notify(error.message, true);
    setClientOpen(null); notify("Cliente excluído."); await refresh();
  }
  async function saveSettings() {
    const { error } = await supabase().from("app_settings").upsert({ id: 1, ...settingsForm });
    if (error) return notify(error.message, true); notify("Configurações salvas."); await refresh();
  }
  async function uploadWarrantySignature(file: File) {
    if (file.size > 2_000_000) throw new Error("A assinatura deve ter no máximo 2 MB.");
    const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    if (![137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => header[index] === value)) throw new Error("Escolha um arquivo PNG para a assinatura.");
    const db = supabase();
    const path = `warranty-signatures/${crypto.randomUUID()}.png`;
    const upload = await db.storage.from("service-photos").upload(path, file, { contentType: "image/png", upsert: false });
    if (upload.error) throw upload.error;
    const nextSettings = { ...settingsForm, company: { ...settingsForm.company, warrantySignaturePath: path } };
    const save = await db.from("app_settings").upsert({ id: 1, ...nextSettings });
    if (save.error) {
      await db.storage.from("service-photos").remove([path]);
      throw save.error;
    }
    setSettingsForm(nextSettings);
    setSettings({ id: 1, ...nextSettings, updated_at: new Date().toISOString() });
    notify("Assinatura salva. Ela entrará nas ordens de serviço e poderá ser incluída nas garantias.");
  }

  const filtered = useMemo(() => services.filter(s => {
    const hay = [clientName(s), clientPhone(s), s.client_snapshot?.address, s.client_snapshot?.city, s.description, s.technician, s.scheduled_date, s.finance?.method, s.finance?.paymentStatus, ...s.service_types].join(" ").toLocaleLowerCase("pt-BR");
    return (!search || hay.includes(search.toLocaleLowerCase("pt-BR"))) && (!statusFilter || s.status === statusFilter) && (!typeFilter || s.service_types.includes(typeFilter)) && (!techFilter || s.technician === techFilter);
  }), [services, search, statusFilter, typeFilter, techFilter]);
  const dayServices = filtered.filter(s => s.scheduled_date === selectedDay);
  const unscheduled = filtered.filter(s => !s.scheduled_date);
  const upcoming = services.filter(s => s.scheduled_date && s.scheduled_date >= today() && s.status !== "cancelado" && s.status !== "concluído").slice(0, 5);
  const saoPauloHour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
  const greeting = saoPauloHour < 12 ? "Bom dia" : saoPauloHour < 18 ? "Boa tarde" : "Boa noite";
  const thisMonth = today().slice(0, 7);
  const monthServices = services.filter(s => s.scheduled_date?.startsWith(thisMonth));
  const monthRevenue = monthServices.reduce((sum, s) => sum + Number(s.finance?.received || 0), 0);

  const financeFiltered = services.filter(s => {
    if (!s.scheduled_date) return false;
    const now = parseISO(today()); const start = financeRange === "dia" ? today() : financeRange === "semana" ? format(startOfWeek(now, { weekStartsOn: 1 }), "yyyy-MM-dd") : financeRange === "mês" ? format(startOfMonth(now), "yyyy-MM-dd") : financeRange === "ano" ? `${now.getFullYear()}-01-01` : rangeStart;
    const end = financeRange === "período" ? rangeEnd : today();
    return (!start || s.scheduled_date >= start) && (!end || s.scheduled_date <= end);
  });
  const financialTotal = financeFiltered.reduce((a, s) => a + total(s.finance), 0);
  const financialReceived = financeFiltered.reduce((a, s) => a + Number(s.finance?.received || 0), 0);
  const pendingPayments = services.filter(s => remaining(s.finance) > 0 && s.status !== "cancelado");
  const reminderItems = services.filter(s => {
    const distance = s.scheduled_date ? Math.round((parseISO(s.scheduled_date).getTime() - parseISO(today()).getTime()) / 86400000) : 999;
    return (distance >= 0 && distance <= settingsForm.reminders.appointments && s.status !== "cancelado" && s.status !== "concluído") || (distance < 0 && !["concluído", "cancelado"].includes(s.status)) || (remaining(s.finance) > 0 && s.finance?.paymentStatus === "Pendente");
  });

  const equipmentReminders = services.flatMap(s => (s.equipment || []).flatMap(eq => ([{ kind: "Manutenção próxima", date: eq.nextMaintenance, lead: settingsForm.reminders.maintenance }, { kind: "Garantia próxima do vencimento", date: eq.warrantyUntil, lead: settingsForm.reminders.warranty }]).filter(item => item.date && Math.round((parseISO(item.date).getTime() - parseISO(today()).getTime()) / 86400000) >= 0 && Math.round((parseISO(item.date).getTime() - parseISO(today()).getTime()) / 86400000) <= item.lead).map(item => ({ ...item, service: s }))));

  const notificationItems: NotificationItem[] = [];
  const currentDay = today();
  const daysUntil = (value: string) => Math.round((parseISO(value).getTime() - parseISO(currentDay).getTime()) / 86400000);
  for (const service of services) {
    if (service.status === "cancelado") continue;
    const distance = service.scheduled_date ? daysUntil(service.scheduled_date) : null;
    if (distance !== null && service.status !== "concluído" && distance <= settingsForm.reminders.appointments) {
      notificationItems.push({
        id: `appointment-${service.id}`, category: "ATENDIMENTO", title: distance < 0 ? "Atendimento atrasado" : distance === 0 ? "Atendimento hoje" : "Atendimento próximo",
        summary: `${clientName(service)} · ${dateBR(service.scheduled_date)}${service.start_time ? ` às ${service.start_time.slice(0, 5)}` : ""}`,
        details: [`Cliente: ${clientName(service)}`, `Data: ${dateBR(service.scheduled_date)}${service.start_time ? ` às ${service.start_time.slice(0, 5)}` : " · horário a definir"}`, `Serviço: ${service.service_types.join(", ") || "Não informado"}`, service.description ? `Descrição: ${service.description}` : "", `Status: ${service.status}`, service.technician ? `Técnico: ${service.technician}` : "", clientPhone(service) ? `Contato: ${clientPhone(service)}` : ""],
        date: service.scheduled_date!, service
      });
    }
    if (remaining(service.finance) > 0 && service.finance?.paymentStatus === "Pendente") {
      notificationItems.push({
        id: `payment-${service.id}`, category: "PAGAMENTO", title: "Pagamento pendente",
        summary: `${clientName(service)} · ${brl(remaining(service.finance))} a receber`,
        details: [`Cliente: ${clientName(service)}`, `A receber: ${brl(remaining(service.finance))}`, `Valor total: ${brl(total(service.finance))}`, `Recebido: ${brl(Number(service.finance?.received || 0))}`, service.scheduled_date ? `Atendimento: ${dateBR(service.scheduled_date)}` : "", service.finance?.method ? `Forma de pagamento: ${service.finance.method}` : ""],
        date: service.scheduled_date || currentDay, service
      });
    }
    for (const [index, equipment] of (service.equipment || []).entries()) {
      for (const reminder of [
        { kind: "Manutenção próxima", date: equipment.nextMaintenance, lead: settingsForm.reminders.maintenance },
        { kind: "Garantia próxima do vencimento", date: equipment.warrantyUntil, lead: settingsForm.reminders.warranty }
      ]) {
        if (!reminder.date || daysUntil(reminder.date) < 0 || daysUntil(reminder.date) > reminder.lead) continue;
        notificationItems.push({
          id: `equipment-${service.id}-${index}-${reminder.kind}`, category: "EQUIPAMENTO", title: reminder.kind,
          summary: `${clientName(service)} · ${dateBR(reminder.date)}`,
          details: [`Cliente: ${clientName(service)}`, `Data: ${dateBR(reminder.date)}`, [equipment.brand, equipment.model].filter(Boolean).length ? `Equipamento: ${[equipment.brand, equipment.model].filter(Boolean).join(" · ")}` : "", equipment.serial ? `Série: ${equipment.serial}` : "", service.service_types.length ? `Serviço: ${service.service_types.join(", ")}` : ""],
          date: reminder.date, service
        });
      }
    }
  }
  for (const delivery of deliveries) {
    if (delivery.status !== "pendente" || !delivery.expected_date || daysUntil(delivery.expected_date) > 7) continue;
    const client = clients.find(item => item.id === delivery.client_id);
    notificationItems.push({
      id: `delivery-${delivery.id}`, category: "ENTREGA", title: daysUntil(delivery.expected_date) < 0 ? "Entrega atrasada" : "Entrega prevista",
      summary: `${client?.name || "Cliente sem nome"} · ${dateBR(delivery.expected_date)}`,
      details: [`Cliente: ${client?.name || "Cliente sem nome"}`, `Previsão: ${dateBR(delivery.expected_date)}`, `Equipamento: ${[delivery.brand, delivery.model].filter(Boolean).join(" · ")}`, `Quantidade: ${delivery.quantity}`, delivery.notes ? `Observações: ${delivery.notes}` : ""],
      date: delivery.expected_date, delivery
    });
  }
  notificationItems.sort((a, b) => a.date.localeCompare(b.date));

  function serviceCard(s: Service) {
    return <button className="service-row" key={s.id} onClick={() => setEditor(s)}><span className={`service-accent ${statusClass(s.status)}`}></span><span className="service-time">{s.scheduled_date ? serviceTime(s) : "Sem data"}</span><span className="service-main"><strong>{clientName(s)}</strong><small>{s.service_types.join(" · ") || s.description || "Serviço sem descrição"}</small></span><span className={statusClass(s.status)}>{s.status}</span><ChevronRight size={18}/></button>;
  }

  if (!ready) return <div className="splash"><img src="/logo-ui.webp" alt="Centro Ar"/><div className="spinner"/><p>Carregando sua agenda...</p></div>;
  if (!configured) return <div className="setup-screen"><img src="/logo-ui.webp" alt="Centro Ar"/><h1>Configuração necessária</h1><p>Adicione <code>NEXT_PUBLIC_SUPABASE_URL</code> e <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> no arquivo <code>.env.local</code> e na Vercel. Execute <code>supabase/setup.sql</code> no projeto Supabase da Centro Ar.</p></div>;
  if (resetMode && user) return <div className="auth-screen"><div className="auth-brand"><img src="/logo-ui.webp" alt="Centro Ar"/><div><span>ACESSO ADMINISTRATIVO</span><h1>Nova senha</h1><p>Defina uma senha segura para voltar à sua agenda.</p></div></div><div className="auth-card"><h2>Alterar senha</h2><label className="field">Nova senha<input type="password" autoComplete="new-password" value={newPassword} onChange={e => setNewPassword(e.target.value)}/></label><button className="button primary" onClick={changePassword}>Salvar nova senha</button></div></div>;
  if (!user || !authorized) return <div className="auth-screen"><div className="auth-brand"><img src="/logo-ui.webp" alt="Centro Ar Climatização"/><div><span>GESTÃO DE SERVIÇOS</span><h1>Sua operação, em ordem.</h1><p>Agendamentos, clientes e atendimentos em um único lugar.</p></div></div><form className="auth-card" onSubmit={signIn}><span className="eyebrow">ACESSO ADMINISTRATIVO</span><h2>Bem-vindo de volta</h2><p>Entre para acompanhar a agenda da equipe.</p>{user && !authorized ? <div className="alert error">Esta conta não foi autorizada como administradora. Cadastre o UUID em <code>public.admins</code>.</div> : null}<label className="field">E-mail<input type="text" autoComplete="username" value={loginIdentifier} onChange={e => setLoginIdentifier(e.target.value)} required placeholder="Digite seu e-mail"/></label><label className="field">Senha<input type="password" autoComplete="current-password" value={loginPassword} onChange={e => setLoginPassword(e.target.value)} required placeholder="••••••••"/></label><div className="auth-options"><label className="check"><input type="checkbox" checked={remember} onChange={e => setRememberState(e.target.checked)}/> Continuar conectado</label><button type="button" className="link-button" onClick={recover}>Esqueci minha senha</button></div><button className="button primary auth-submit" disabled={authBusy}>{authBusy ? "Entrando..." : "Entrar na agenda"}</button>{user && <button type="button" className="link-button" onClick={signOut}>Sair desta conta</button>}{resetMode && <div className="reset-box"><label className="field">Nova senha<input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)}/></label><button type="button" className="button subtle" onClick={changePassword}>Salvar nova senha</button></div>}<small>Acesso reservado à equipe da Centro Ar.</small></form></div>;

  return <div className="app-shell">
    <aside className={`sidebar ${menuOpen ? "open" : ""}`}><div className="sidebar-brand"><img src="/logo-ui.webp" alt="Centro Ar"/><div><strong>Centro Ar</strong><small>Climatização</small></div></div><div className="sidebar-label">MENU PRINCIPAL</div><nav>{nav.map(([label, Icon]) => <button key={label} className={page === label ? "active" : ""} onClick={() => { setPage(label); setMenuOpen(false); }}><Icon size={19}/>{label}</button>)}</nav><div className="sidebar-bottom"><button onClick={() => { setPage("Conta"); setMenuOpen(false); }}><ShieldCheck size={19}/> Minha conta</button><button onClick={signOut}><LogOut size={19}/> Sair da conta</button></div></aside>
    {menuOpen && <div className="sidebar-scrim" onClick={() => setMenuOpen(false)}/>}
    <div className="main-area"><header className="topbar"><div className="topbar-left"><button className="icon-button mobile-menu" aria-label="Abrir menu" onClick={() => setMenuOpen(true)}><Menu size={22}/></button><div><span className="eyebrow">CENTRO AR CLIMATIZAÇÃO</span><h1>{page}</h1></div></div><div className="topbar-actions">{!online && <span className="offline"><CloudOff size={16}/> Sem conexão</span>}<Notifications items={notificationItems} onOpenService={setEditor} onOpenDelivery={delivery => editDelivery(delivery)}/><div className="avatar">{user.email?.slice(0, 1).toUpperCase()}</div></div></header>
    <main className="content">
      {page === "Início" && <><div className="welcome"><div><span className="eyebrow light">PAINEL DE CONTROLE</span><h2>{greeting}, {user.email?.split("@")[0] || "equipe"}.</h2><p>{format(parseISO(today()), "EEEE, d 'de' MMMM 'de' yyyy", { locale: ptBR })}. Veja o que precisa da sua atenção.</p><button className="button white" onClick={() => newService(today())}><Plus size={18}/> Novo agendamento</button></div><div className="welcome-art"><Wind size={82}/><span>Seu dia começa aqui</span></div></div><div className="stats-grid dashboard-stats"><div className="stat-card"><span>Hoje</span><strong>{services.filter(s => s.scheduled_date === today()).length}</strong><small>atendimentos</small></div><div className="stat-card"><span>Pendentes</span><strong>{services.filter(s => s.status === "pendente").length}</strong><small>serviços</small></div><div className="stat-card"><span>Concluídos</span><strong>{services.filter(s => s.status === "concluído").length}</strong><small>serviços</small></div><div className="stat-card"><span>Cancelados</span><strong>{services.filter(s => s.status === "cancelado").length}</strong><small>serviços</small></div><div className="stat-card"><span>Este mês</span><strong>{monthServices.length}</strong><small>atendimentos</small></div><div className="stat-card money"><span>Recebido no mês</span><strong>{brl(monthRevenue)}</strong><small>valor registrado</small></div></div><div className="two-col"><section className="panel section-panel"><div className="section-head"><div><span className="eyebrow">AGENDA</span><h3>Próximos atendimentos</h3></div><button className="link-button" onClick={() => setPage("Agenda")}>Ver agenda</button></div><div className="list">{upcoming.map(serviceCard)}{!upcoming.length && <div className="empty-inline">Nenhum atendimento próximo. <button onClick={() => newService(today())}>Criar agendamento</button></div>}</div></section><section className="panel section-panel"><div className="section-head"><div><span className="eyebrow">ATENÇÃO</span><h3>Lembretes</h3></div><Bell size={20}/></div><div className="reminders">{reminderItems.slice(0, 5).map(s => <button key={s.id} onClick={() => setEditor(s)}><span className="reminder-dot"/><span><strong>{clientName(s)}</strong><small>{s.scheduled_date && s.scheduled_date < today() ? "Atendimento atrasado" : remaining(s.finance) > 0 && s.finance?.paymentStatus === "Pendente" ? `Pagamento pendente · ${brl(remaining(s.finance))}` : `Atendimento em ${dateBR(s.scheduled_date)}`}</small></span></button>)}{equipmentReminders.slice(0, Math.max(0, 5 - reminderItems.length)).map((item, i) => <button key={`${item.service.id}-${item.kind}-${i}`} onClick={() => setEditor(item.service)}><span className="reminder-dot"/><span><strong>{clientName(item.service)}</strong><small>{item.kind} · {dateBR(item.date)}</small></span></button>)}{!reminderItems.length && !equipmentReminders.length && <div className="empty-inline">Tudo em dia por aqui.</div>}</div></section></div></>}
      {page === "Início" && deliveriesReady && <section className="panel section-panel delivery-home"><div className="section-head"><div><span className="eyebrow">ENTREGAS</span><h3>Aparelhos aguardados</h3></div><button className="link-button" onClick={() => setPage("Entregas")}>Ver entregas</button></div>{deliveries.filter(d => d.status === "pendente").sort((a, b) => (a.expected_date || "9999").localeCompare(b.expected_date || "9999")).slice(0, 4).map(d => <button className="delivery-home-row" key={d.id} onClick={() => editDelivery(d)}><span><strong>{clients.find(c => c.id === d.client_id)?.name || "Cliente sem nome"}</strong><small>{[d.brand, d.model].filter(Boolean).join(" · ")}</small></span><span>{d.expected_date ? `${d.expected_date < today() ? "Atrasada · " : "Previsão · "}${dateBR(d.expected_date)}` : "Sem previsão"}</span></button>)}{!deliveries.some(d => d.status === "pendente") && <div className="empty-inline">Nenhuma entrega pendente.</div>}</section>}
      {page === "Agenda" && <><div className="page-heading"><div><span className="eyebrow">ORGANIZE A ROTINA</span><h2>Agenda de serviços</h2><p>Acompanhe cada atendimento em um só lugar.</p></div><button className="button primary" onClick={() => newService(selectedDay)}><Plus size={18}/> Novo serviço</button></div><div className="panel agenda-panel"><div className="agenda-toolbar"><div className="calendar-controls"><button className="icon-button" onClick={() => navigateDate(-1)}><ChevronLeft size={20}/></button><h3>{view === "ano" ? date.getFullYear() : monthLabel(date)}</h3><button className="icon-button" onClick={() => navigateDate(1)}><ChevronRight size={20}/></button><button className="button subtle today-button" onClick={() => { setDate(parseISO(today())); setSelectedDay(today()); }}>Hoje</button></div><div className="segmented">{(["dia", "semana", "mês", "ano"] as View[]).map(v => <button className={view === v ? "active" : ""} key={v} onClick={() => setView(v)}>{v}</button>)}</div></div><div className="filters"><div className="search-field"><Search size={17}/><input placeholder="Buscar cliente, telefone, endereço..." value={search} onChange={e => setSearch(e.target.value)}/></div><select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}><option value="">Todos os status</option>{STATUS.map(s => <option key={s}>{s}</option>)}</select><select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}><option value="">Todos os serviços</option>{(settings?.service_types || DEFAULT_TYPES).map(t => <option key={t}>{t}</option>)}</select><select value={techFilter} onChange={e => setTechFilter(e.target.value)}><option value="">Todos os técnicos</option>{settings?.technicians?.map(t => <option key={t}>{t}</option>)}</select></div>
        {view === "mês" && <div className="calendar-grid"><div className="weekdays">{["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map(d => <span key={d}>{d}</span>)}</div><div className="days">{Array.from({ length: 42 }, (_, i) => { const first = startOfWeek(startOfMonth(date), { weekStartsOn: 1 }); const day = addDays(first, i); const key = format(day, "yyyy-MM-dd"); const count = filtered.filter(s => s.scheduled_date === key).length; return <button key={key} className={`${!isSameMonth(day, date) ? "other" : ""} ${selectedDay === key ? "selected" : ""} ${key === today() ? "is-today" : ""}`} onClick={() => { setSelectedDay(key); if (!isSameMonth(day, date)) setDate(day); }}><span>{format(day, "d")}</span>{count > 0 && <small>{count} {count === 1 ? "serviço" : "serviços"}</small>}</button>; })}</div></div>}
        {view === "semana" && <div className="week-grid">{Array.from({ length: 7 }, (_, i) => { const d = addDays(startOfWeek(date, { weekStartsOn: 1 }), i); const key = format(d, "yyyy-MM-dd"); return <button key={key} className={selectedDay === key ? "selected" : ""} onClick={() => setSelectedDay(key)}><small>{format(d, "EEE", { locale: ptBR })}</small><strong>{format(d, "d")}</strong><span>{filtered.filter(s => s.scheduled_date === key).length} serviços</span></button>; })}</div>}
        {view === "ano" && <div className="year-grid">{Array.from({ length: 12 }, (_, i) => { const d = new Date(date.getFullYear(), i, 1); const key = format(d, "yyyy-MM"); return <button key={key} onClick={() => { setDate(d); setView("mês"); }}><strong>{format(d, "MMMM", { locale: ptBR })}</strong><span>{filtered.filter(s => s.scheduled_date?.startsWith(key)).length} atendimentos</span></button>; })}</div>}
        {view === "dia" && <div className="day-picker"><input type="date" value={selectedDay} onChange={e => { setSelectedDay(e.target.value); if (e.target.value) setDate(parseISO(e.target.value)); }}/></div>}
        <div className="agenda-list"><div className="section-head"><div><span className="eyebrow">{dateBR(selectedDay)}</span><h3>Atendimentos do dia</h3></div><button className="link-button" onClick={() => newService(selectedDay)}>+ Adicionar</button></div>{dayServices.map(serviceCard)}{!dayServices.length && <div className="empty-inline">Nenhum atendimento neste dia.</div>}</div></div><section className="panel section-panel unscheduled"><div className="section-head"><div><span className="eyebrow">A DEFINIR</span><h3>Serviços sem agendamento</h3></div><span className="count-pill">{unscheduled.length}</span></div>{unscheduled.map(serviceCard)}{!unscheduled.length && <div className="empty-inline">Nenhum serviço sem data.</div>}</section></>}
      {page === "Clientes" && <><div className="page-heading"><div><span className="eyebrow">RELACIONAMENTO</span><h2>Clientes</h2><p>Dados e histórico de atendimentos.</p></div><button className="button primary" onClick={() => editClient("new")}><Plus size={18}/> Novo cliente</button></div><div className="panel section-panel"><div className="search-field client-search"><Search size={18}/><input placeholder="Buscar por nome ou telefone" value={search} onChange={e => setSearch(e.target.value)}/></div><div className="client-list">{clients.filter(c => [c.name, c.phone, c.whatsapp].join(" ").toLowerCase().includes(search.toLowerCase())).map(c => <button key={c.id} onClick={() => setClientOpen(c)}><span className="client-avatar">{c.name?.slice(0, 1).toUpperCase() || "?"}</span><span><strong>{c.name || "Cliente sem nome"}</strong><small>{c.phone || c.whatsapp || "Sem telefone"} · {services.filter(s => s.client_id === c.id).length} atendimentos</small></span><ChevronRight size={18}/></button>)}{!clients.length && <div className="empty-inline">Nenhum cliente cadastrado.</div>}</div></div></>}
      {page === "Entregas" && <DeliveryPage ready={deliveriesReady} clients={clients} deliveries={deliveries} onEdit={editDelivery} onSaved={refresh} notify={notify}/>}
      {page === "Garantias" && <Warranties clients={clients} settings={settings} notify={notify}/>}
      {page === "Financeiro" && <><div className="page-heading"><div><span className="eyebrow">VISÃO FINANCEIRA</span><h2>Financeiro</h2><p>Valores registrados nos atendimentos.</p></div></div><div className="panel filter-panel"><div className="segmented">{["dia", "semana", "mês", "ano", "período"].map(v => <button key={v} className={financeRange === v ? "active" : ""} onClick={() => setFinanceRange(v)}>{v}</button>)}</div>{financeRange === "período" && <div className="inline-actions"><input type="date" value={rangeStart} onChange={e => setRangeStart(e.target.value)}/><span>até</span><input type="date" value={rangeEnd} onChange={e => setRangeEnd(e.target.value)}/></div>}</div><div className="stats-grid finance-stats"><div className="stat-card"><span>Valor total</span><strong>{brl(financialTotal)}</strong></div><div className="stat-card"><span>Recebido</span><strong>{brl(financialReceived)}</strong></div><div className="stat-card"><span>A receber</span><strong>{brl(Math.max(0, financialTotal - financialReceived))}</strong></div><div className="stat-card"><span>Atendimentos</span><strong>{financeFiltered.length}</strong></div></div><div className="panel section-panel"><div className="section-head"><h3>Movimentações</h3><span className="count-pill">{financeFiltered.length}</span></div>{financeFiltered.filter(s => total(s.finance) || s.finance?.received).map(s => <button key={s.id} className="finance-row" onClick={() => setEditor(s)}><span><strong>{clientName(s)}</strong><small>{dateBR(s.scheduled_date)} · {s.finance?.method || "Pagamento não definido"}</small></span><span>{brl(total(s.finance))}<small>Recebido {brl(Number(s.finance?.received || 0))}</small></span></button>)}{!financeFiltered.length && <div className="empty-inline">Nenhuma movimentação neste período.</div>}</div></>}
      {page === "Relatórios" && <><div className="page-heading"><div><span className="eyebrow">ACOMPANHAMENTO</span><h2>Relatórios</h2><p>Indicadores do seu histórico de serviços.</p></div></div><div className="stats-grid"><div className="stat-card"><span>Total de serviços</span><strong>{services.length}</strong></div><div className="stat-card"><span>Concluídos</span><strong>{services.filter(s => s.status === "concluído").length}</strong></div><div className="stat-card"><span>Pendentes</span><strong>{services.filter(s => s.status === "pendente").length}</strong></div><div className="stat-card"><span>Pagamentos em aberto</span><strong>{pendingPayments.length}</strong></div></div><div className="two-col"><div className="panel section-panel"><div className="section-head"><h3>Por tipo de serviço</h3></div>{(settings?.service_types || DEFAULT_TYPES).map(t => { const n = services.filter(s => s.service_types.includes(t)).length; return n ? <div className="report-bar" key={t}><span>{t}</span><div><i style={{ width: `${Math.max(3, n / Math.max(services.length, 1) * 100)}%` }}/></div><strong>{n}</strong></div> : null; })}{!services.length && <div className="empty-inline">Sem dados para exibir.</div>}</div><div className="panel section-panel"><div className="section-head"><h3>Pagamentos pendentes</h3></div>{pendingPayments.slice(0, 12).map(s => <button className="finance-row" key={s.id} onClick={() => setEditor(s)}><span><strong>{clientName(s)}</strong><small>{dateBR(s.scheduled_date)}</small></span><strong>{brl(remaining(s.finance))}</strong></button>)}{!pendingPayments.length && <div className="empty-inline">Nenhum valor pendente.</div>}</div></div></>}
      {page === "Configurações" && <><div className="page-heading"><div><span className="eyebrow">PREFERÊNCIAS</span><h2>Configurações</h2><p>Personalize os dados usados no aplicativo.</p></div><button className="button primary" onClick={saveSettings}><Check size={18}/> Salvar alterações</button></div><div className="two-col settings-grid"><div className="panel section-panel"><div className="section-head"><h3>Dados da empresa</h3></div>{[["name", "Nome da empresa"], ["phone", "Telefone comercial"], ["address", "Endereço"], ["hours", "Horários de funcionamento"]].map(([key, label]) => <label className="field" key={key}>{label}<input value={settingsForm.company[key] || ""} onChange={e => setSettingsForm(f => ({ ...f, company: { ...f.company, [key]: e.target.value } }))}/></label>)}</div><div className="panel section-panel"><div className="section-head"><h3>Serviços e técnicos</h3></div><label className="field">Tipos de serviço<div className="chips">{settingsForm.service_types.map(t => <span className="chip selected" key={t}>{t}<button onClick={() => setSettingsForm(f => ({ ...f, service_types: f.service_types.filter(x => x !== t) }))} aria-label={`Remover ${t}`}><X size={13}/></button></span>)}</div></label><div className="inline-actions"><input placeholder="Novo tipo de serviço" value={typeDraft} onChange={e => setTypeDraft(e.target.value)}/><button className="button subtle" onClick={() => { if (!typeDraft.trim()) return; setSettingsForm(f => ({ ...f, service_types: [...new Set([...f.service_types, typeDraft.trim()])] })); setTypeDraft(""); }}>Adicionar</button></div><label className="field">Técnicos<div className="chips">{settingsForm.technicians.map(t => <span className="chip selected" key={t}>{t}<button onClick={() => setSettingsForm(f => ({ ...f, technicians: f.technicians.filter(x => x !== t) }))} aria-label={`Remover ${t}`}><X size={13}/></button></span>)}</div></label><div className="inline-actions"><input placeholder="Nome do técnico" value={techDraft} onChange={e => setTechDraft(e.target.value)}/><button className="button subtle" onClick={() => { if (!techDraft.trim()) return; setSettingsForm(f => ({ ...f, technicians: [...new Set([...f.technicians, techDraft.trim()])] })); setTechDraft(""); }}>Adicionar</button></div></div><div className="panel section-panel"><div className="section-head"><h3>Lembretes</h3></div>{[["appointments", "Atendimentos próximos"], ["maintenance", "Próximas manutenções"], ["warranty", "Garantias próximas"]].map(([key, label]) => <label className="field" key={key}>{label} (dias de antecedência)<input type="number" min="0" value={settingsForm.reminders[key as keyof typeof settingsForm.reminders]} onChange={e => setSettingsForm(f => ({ ...f, reminders: { ...f.reminders, [key]: Number(e.target.value) } }))}/></label>)}<button className="button subtle" onClick={togglePush}><Bell size={17}/>{pushEnabled ? "Desativar push neste dispositivo" : "Ativar push neste dispositivo"}</button><p className="muted">Lembretes aparecem no painel e, com push ativado, chegam ao dispositivo pela manhã.</p></div><div className="panel section-panel"><div className="section-head"><h3>Instalar aplicativo</h3></div><p className="muted">No Android, use “Instalar app” no menu do navegador. No iPhone, toque em Compartilhar e depois “Adicionar à Tela de Início”.</p>{installPrompt && <button className="button primary" onClick={async () => { await (installPrompt as Event & { prompt: () => Promise<void> }).prompt(); setInstallPrompt(null); }}><Download size={17}/> Instalar agora</button>}</div></div></>}
      {page === "Configurações" && <WarrantySettings company={settingsForm.company} onChange={(key, value) => setSettingsForm(form => ({ ...form, company: { ...form.company, [key]: value } }))} onSignatureUpload={uploadWarrantySignature}/>}
      {page === "Conta" && <><div className="page-heading"><div><span className="eyebrow">ACESSO</span><h2>Minha conta</h2><p>Gerencie sua sessão e senha.</p></div></div><div className="panel section-panel account-panel"><div className="account-icon"><ShieldCheck size={27}/></div><h3>{user.email}</h3><p className="muted">Conta administrativa</p><label className="field">Nova senha<input type="password" placeholder="Pelo menos 8 caracteres" value={newPassword} onChange={e => setNewPassword(e.target.value)}/></label><div className="inline-actions"><button className="button primary" onClick={changePassword}>Alterar senha</button><button className="button subtle" onClick={signOut}><LogOut size={17}/> Sair</button></div></div></>}
    </main></div>
    <nav className="bottom-nav"><button className={page === "Início" ? "active" : ""} onClick={() => setPage("Início")}><Home size={21}/><span>Início</span></button><button className={page === "Agenda" ? "active" : ""} onClick={() => setPage("Agenda")}><CalendarDays size={21}/><span>Agenda</span></button><button className="bottom-new" onClick={() => newService(today())}><Plus size={25}/><span>Novo</span></button><button className={page === "Clientes" ? "active" : ""} onClick={() => setPage("Clientes")}><Users size={21}/><span>Clientes</span></button><button className={["Entregas", "Garantias", "Financeiro", "Relatórios", "Configurações", "Conta"].includes(page) ? "active" : ""} onClick={() => setMenuOpen(true)}><Ellipsis size={21}/><span>Mais</span></button></nav>
    {deliveryEditor && <DeliveryEditor key={deliveryEditor === "new" ? "new-" + deliveryClientId : deliveryEditor.id} delivery={deliveryEditor} initialClientId={deliveryClientId} clients={clients} onClose={() => setDeliveryEditor(null)} onSaved={refresh} notify={notify}/>}
    {editor && <ServiceEditor service={editor === "new" ? null : editor} clients={clients} settings={settings} photos={photos} initialDate={editorDate} onClose={() => setEditor(null)} onSaved={refresh} onDelete={deleteService} onDuplicate={duplicateService} notify={notify}/>}
    {clientEditor && <div className="overlay" role="dialog" aria-modal="true"><div className="small-modal panel"><div className="modal-head"><h2>{clientEditor === "new" ? "Novo cliente" : "Editar cliente"}</h2><button className="icon-button" onClick={() => setClientEditor(null)}><X size={20}/></button></div><div className="form-grid">{clientInputs.map(([k, label]) => <label className="field" key={k}>{label}<input value={clientForm[k] || ""} onChange={e => setClientForm(f => ({ ...f, [k]: e.target.value || null }))}/></label>)}</div><div className="modal-actions"><button className="button subtle" onClick={() => setClientEditor(null)}>Cancelar</button><button className="button primary" onClick={saveClient}>Salvar cliente</button></div></div></div>}
    {clientOpen && <div className="overlay" role="dialog" aria-modal="true"><div className="small-modal panel"><div className="modal-head"><div><span className="eyebrow">HISTÓRICO DO CLIENTE</span><h2>{clientOpen.name || "Cliente sem nome"}</h2></div><button className="icon-button" onClick={() => setClientOpen(null)}><X size={20}/></button></div><p className="muted">{clientOpen.phone || clientOpen.whatsapp || "Sem telefone"}</p><div className="inline-actions">{(clientOpen.whatsapp || clientOpen.phone) && <a className="button subtle" target="_blank" rel="noreferrer" href={whatsappUrl(clientOpen.whatsapp || clientOpen.phone || "", "Olá! Aqui é da Centro Ar Climatização.")}><ExternalLink size={16}/> WhatsApp</a>}{clientOpen.address && <a className="button subtle" target="_blank" rel="noreferrer" href={mapsUrl(clientOpen)}><ExternalLink size={16}/> Maps</a>}<button className="button subtle" onClick={() => { editClient(clientOpen); setClientOpen(null); }}>Editar</button><button className="button danger-ghost" onClick={() => deleteClient(clientOpen)}><Trash2 size={16}/> Excluir</button></div><h3>Atendimentos</h3><div className="list">{services.filter(s => s.client_id === clientOpen.id).map(serviceCard)}{!services.some(s => s.client_id === clientOpen.id) && <div className="empty-inline">Nenhum atendimento registrado.</div>}</div><div className="section-head delivery-client-heading"><h3>Entregas de aparelhos</h3><button className="link-button" disabled={!deliveriesReady} onClick={() => { editDelivery("new", clientOpen.id); setClientOpen(null); }}>+ Nova entrega</button></div><div className="list">{deliveries.filter(d => d.client_id === clientOpen.id).map(d => <button className="delivery-client-row" key={d.id} onClick={() => { editDelivery(d); setClientOpen(null); }}><span><strong>{[d.brand, d.model].filter(Boolean).join(" · ")}</strong><small>{d.status === "recebido" ? `Recebido em ${dateBR(d.received_date)}` : d.status === "cancelado" ? "Cancelado" : d.expected_date ? `Previsto para ${dateBR(d.expected_date)}` : "Aguardando, sem previsão"}</small></span><ChevronRight size={17}/></button>)}{!deliveries.some(d => d.client_id === clientOpen.id) && <div className="empty-inline">Nenhuma entrega registrada.</div>}</div></div></div>}
    {toast && <div className={`toast ${toast.error ? "error" : ""}`} role="status">{toast.error ? <X size={18}/> : <Check size={18}/>} {toast.text}</div>}
  </div>;
}
