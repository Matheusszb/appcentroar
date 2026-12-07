"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, PackageCheck, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import type { Client, Delivery, DeliveryFields } from "@/lib/types";
import { emptyDelivery } from "@/lib/types";
import { supabase } from "@/lib/supabase";
import { dateBR, today } from "@/lib/utils";

type Shared = { clients: Client[]; deliveries: Delivery[]; onSaved: () => Promise<void>; notify: (message: string, error?: boolean) => void };

export function DeliveryPage({ clients, deliveries, onSaved, notify, onEdit, ready }: Shared & { onEdit: (delivery: Delivery | "new") => void; ready: boolean }) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"pendente" | "recebido" | "cancelado" | "todos">("pendente");
  const [busyId, setBusyId] = useState<string | null>(null);
  const names = useMemo(() => new Map(clients.map(c => [c.id, c.name || "Cliente sem nome"])), [clients]);
  const shown = deliveries.filter(d => {
    const match = `${names.get(d.client_id) || ""} ${d.brand || ""} ${d.model} ${d.notes || ""}`.toLocaleLowerCase("pt-BR").includes(search.toLocaleLowerCase("pt-BR"));
    return match && (filter === "todos" || d.status === filter);
  }).sort((a, b) => {
    if (a.status === "pendente" && b.status !== "pendente") return -1;
    if (a.status !== "pendente" && b.status === "pendente") return 1;
    return (a.expected_date || "9999-12-31").localeCompare(b.expected_date || "9999-12-31") || b.created_at.localeCompare(a.created_at);
  });
  const overdue = deliveries.filter(d => d.status === "pendente" && d.expected_date && d.expected_date < today()).length;

  async function receive(d: Delivery) {
    setBusyId(d.id);
    const { error } = await supabase().from("deliveries").update({ status: "recebido", received_date: today() }).eq("id", d.id);
    setBusyId(null);
    if (error) return notify(error.message, true);
    notify("Entrega marcada como recebida."); await onSaved();
  }

  return <>
    <div className="page-heading"><div><span className="eyebrow">ACOMPANHE AS CHEGADAS</span><h2>Entregas de ar-condicionado</h2><p>Registre os aparelhos por cliente e veja o que ainda precisa chegar.</p></div><button className="button primary" disabled={!ready} onClick={() => onEdit("new")}><Plus size={18}/> Nova entrega</button></div>
    {!ready && <div className="alert error delivery-setup">Para ativar as entregas, execute <code>supabase/deliveries.sql</code> no SQL Editor do projeto Supabase da Centro Ar.</div>}
    <div className="stats-grid delivery-stats"><div className="stat-card"><span>Pendentes</span><strong>{deliveries.filter(d => d.status === "pendente").length}</strong><small>aguardando chegada</small></div><div className="stat-card"><span>Atrasadas</span><strong>{overdue}</strong><small>previsão já passou</small></div><div className="stat-card"><span>Recebidas</span><strong>{deliveries.filter(d => d.status === "recebido").length}</strong><small>entregas registradas</small></div></div>
    <section className="panel section-panel"><div className="delivery-toolbar"><div className="search-field"><Search size={18}/><input aria-label="Buscar entregas" placeholder="Buscar cliente, marca ou modelo" value={search} onChange={e => setSearch(e.target.value)}/></div><select aria-label="Filtrar entregas" value={filter} onChange={e => setFilter(e.target.value as typeof filter)}><option value="pendente">Pendentes</option><option value="recebido">Recebidas</option><option value="cancelado">Canceladas</option><option value="todos">Todas</option></select></div>
      <div className="delivery-list">{shown.map(d => <div className="delivery-row" key={d.id}><div className="delivery-info"><strong>{names.get(d.client_id) || "Cliente excluído"}</strong><span>{[d.brand, d.model].filter(Boolean).join(" · ")} · {d.quantity} {d.quantity === 1 ? "aparelho" : "aparelhos"}</span><small>{d.status === "recebido" ? `Recebido em ${dateBR(d.received_date)}` : d.status === "cancelado" ? "Entrega cancelada" : d.expected_date ? `${d.expected_date < today() ? "Atrasada · " : "Previsão · "}${dateBR(d.expected_date)}` : "Sem previsão de chegada"}</small>{d.notes && <small>{d.notes}</small>}</div><div className="delivery-actions"><span className={`delivery-status ${d.status === "pendente" && d.expected_date && d.expected_date < today() ? "late" : d.status}`}>{d.status === "pendente" && d.expected_date && d.expected_date < today() ? "atrasada" : d.status}</span>{d.status === "pendente" && <button className="button subtle" disabled={busyId === d.id} onClick={() => receive(d)}><PackageCheck size={16}/> Recebido</button>}<button className="icon-button" aria-label={`Editar entrega de ${names.get(d.client_id) || "cliente"}`} onClick={() => onEdit(d)}><Pencil size={17}/></button></div></div>)}{!shown.length && <div className="empty-inline">{deliveries.length ? "Nenhuma entrega encontrada neste filtro." : "Nenhuma entrega cadastrada. Use Nova entrega para começar."}</div>}</div>
    </section>
  </>;
}

export function DeliveryEditor({ delivery, initialClientId = "", clients, onClose, onSaved, notify }: Pick<Shared, "clients" | "onSaved" | "notify"> & { delivery: Delivery | "new"; initialClientId?: string; onClose: () => void }) {
  const [form, setForm] = useState<DeliveryFields>(() => delivery === "new" ? emptyDelivery(initialClientId) : {
    client_id: delivery.client_id, brand: delivery.brand, model: delivery.model, quantity: delivery.quantity,
    expected_date: delivery.expected_date, received_date: delivery.received_date, status: delivery.status, notes: delivery.notes
  });
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (form.status === "recebido" && !form.received_date) setForm(f => ({ ...f, received_date: today() })); }, [form.status, form.received_date]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form.client_id || !form.model.trim()) return notify("Selecione o cliente e informe o modelo.", true);
    setBusy(true);
    const payload = { ...form, model: form.model.trim(), brand: form.brand?.trim() || null, notes: form.notes?.trim() || null, expected_date: form.expected_date || null, received_date: form.status === "recebido" ? form.received_date || today() : null };
    const query = delivery === "new" ? supabase().from("deliveries").insert(payload) : supabase().from("deliveries").update(payload).eq("id", delivery.id);
    const { error } = await query;
    setBusy(false);
    if (error) return notify(error.message, true);
    onClose(); notify("Entrega salva."); await onSaved();
  }

  async function remove() {
    if (delivery === "new" || !window.confirm("Excluir esta entrega permanentemente?")) return;
    setBusy(true);
    const { error } = await supabase().from("deliveries").delete().eq("id", delivery.id);
    setBusy(false);
    if (error) return notify(error.message, true);
    onClose(); notify("Entrega excluída."); await onSaved();
  }

  return <div className="overlay" role="dialog" aria-modal="true" aria-label={delivery === "new" ? "Nova entrega" : "Editar entrega"}><form className="small-modal panel" onSubmit={save}><div className="modal-head"><div><span className="eyebrow">CONTROLE DE APARELHOS</span><h2>{delivery === "new" ? "Nova entrega" : "Editar entrega"}</h2></div><button type="button" className="icon-button" aria-label="Fechar" onClick={onClose}><X size={20}/></button></div><div className="form-grid"><label className="field wide">Cliente<select required value={form.client_id} onChange={e => setForm(f => ({ ...f, client_id: e.target.value }))}><option value="">Selecione um cliente</option>{clients.map(c => <option value={c.id} key={c.id}>{c.name || "Cliente sem nome"}</option>)}</select></label><label className="field">Marca<input placeholder="Ex.: LG" value={form.brand || ""} onChange={e => setForm(f => ({ ...f, brand: e.target.value }))}/></label><label className="field">Modelo<input required placeholder="Ex.: Dual Inverter 12.000 BTUs" value={form.model} onChange={e => setForm(f => ({ ...f, model: e.target.value }))}/></label><label className="field">Quantidade<input type="number" min="1" step="1" required value={form.quantity} onChange={e => setForm(f => ({ ...f, quantity: Number(e.target.value) }))}/></label><label className="field">Previsão de chegada<input type="date" value={form.expected_date || ""} onChange={e => setForm(f => ({ ...f, expected_date: e.target.value || null }))}/></label><label className="field">Situação<select value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value as DeliveryFields["status"] }))}><option value="pendente">Pendente</option><option value="recebido">Recebido</option><option value="cancelado">Cancelado</option></select></label>{form.status === "recebido" && <label className="field">Data de recebimento<input type="date" required value={form.received_date || ""} onChange={e => setForm(f => ({ ...f, received_date: e.target.value || null }))}/></label>}<label className="field wide">Observações<textarea rows={3} placeholder="Transportadora, código de rastreio ou detalhes da entrega" value={form.notes || ""} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}/></label></div><div className="modal-actions">{delivery !== "new" && <button type="button" className="button danger-ghost delivery-delete" disabled={busy} onClick={remove}><Trash2 size={16}/> Excluir</button>}<button type="button" className="button subtle" onClick={onClose}>Cancelar</button><button className="button primary" disabled={busy || !clients.length}><Check size={17}/>{busy ? "Salvando..." : "Salvar entrega"}</button></div>{!clients.length && <p className="muted">Cadastre um cliente antes de registrar a entrega.</p>}</form></div>;
}
