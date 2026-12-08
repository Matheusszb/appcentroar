"use client";

import { useEffect, useRef, useState } from "react";
import { addDays, differenceInCalendarDays, format, parseISO, subDays } from "date-fns";
import { Download, FileCheck2, Plus, RotateCw, Share2, Trash2 } from "lucide-react";
import type { Client, ClientFields, Settings } from "@/lib/types";
import { emptyClient } from "@/lib/types";
import { dateBR, today } from "@/lib/utils";
import { supabase } from "@/lib/supabase";
import { withWarrantyDefaults } from "@/lib/warranty-defaults";
import { createWarrantyPdf, type WarrantyData } from "@/lib/warranty-pdf";

type Props = { clients: Client[]; settings: Settings | null; notify: (message: string, error?: boolean) => void };
type WarrantyRecord = {
  id: string; client_id: string | null; parent_id: string | null;
  issued_on: string; starts_on: string; ends_on: string;
  form: WarrantyData; company: Record<string, string>; created_at: string;
};
const expiryCutoff = () => format(subDays(parseISO(today()), 20), "yyyy-MM-dd");
const pdfName = (data: WarrantyData) => `garantia-${(data.client.name || "cliente").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${data.issuedOn}.pdf`;
async function fetchWarranties(): Promise<WarrantyRecord[]> {
  const records: WarrantyRecord[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase().from("warranties")
      .select("id,client_id,parent_id,issued_on,starts_on,ends_on,form,company,created_at")
      .gt("ends_on", expiryCutoff()).order("ends_on", { ascending: false }).order("created_at", { ascending: false })
      .range(offset, offset + 999);
    if (error) throw error;
    records.push(...(data as WarrantyRecord[] || []));
    if (!data || data.length < 1000) return records;
  }
}
const clientFields: [keyof ClientFields, string, string?][] = [
  ["name", "Nome do cliente"], ["phone", "Telefone", "tel"], ["whatsapp", "WhatsApp", "tel"],
  ["address", "Endereço"], ["number", "Número"], ["neighborhood", "Bairro"],
  ["city", "Cidade"], ["complement", "Complemento"], ["reference", "Ponto de referência"]
];
const warrantyDays = (company: Record<string, string>) => Math.min(3650, Math.max(1, Number(company.warrantyDays) || 90));
const initialForm = (company: Record<string, string>): WarrantyData => {
  const start = today();
  return {
    clientId: "", client: emptyClient(), issuedOn: start, startsOn: start,
    endsOn: format(addDays(parseISO(start), warrantyDays(company)), "yyyy-MM-dd"),
    service: "", equipment: "", brand: "", model: "", serial: "",
    coverage: company.warrantyCoverage || "", terms: company.warrantyTerms || "", notes: "",
    technician: company.warrantyTechnician || "", includeSignature: false
  };
};

export default function Warranties({ clients, settings, notify }: Props) {
  const [companyForm, setCompanyForm] = useState(() => withWarrantyDefaults(settings?.company || {}));
  const [form, setForm] = useState<WarrantyData>(() => initialForm(withWarrantyDefaults(settings?.company || {})));
  const [busy, setBusy] = useState(false);
  const [records, setRecords] = useState<WarrantyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [source, setSource] = useState<WarrantyRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [currentDay, setCurrentDay] = useState(today);
  const formRef = useRef<HTMLDivElement>(null);
  const visibleRecords = records.filter(record => record.ends_on > format(subDays(parseISO(currentDay), 20), "yyyy-MM-dd"));

  useEffect(() => {
    let active = true;
    fetchWarranties().then(data => { if (active) setRecords(data); })
      .catch(error => { if (active) setLoadError(error instanceof Error ? error.message : "Falha ao carregar garantias."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    const timer = window.setInterval(() => setCurrentDay(today()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  function newWarranty() {
    const company = withWarrantyDefaults(settings?.company || {});
    setSource(null); setCompanyForm(company); setForm(initialForm(company));
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function renew(record: WarrantyRecord) {
    if (!record.client_id || !clients.some(client => client.id === record.client_id)) {
      notify("O cliente desta garantia não está mais cadastrado. Cadastre-o antes de prorrogar.", true); return;
    }
    const company = withWarrantyDefaults({ ...record.company, warrantySignaturePath: settings?.company?.warrantySignaturePath ?? record.company.warrantySignaturePath });
    const start = record.ends_on >= today() ? format(addDays(parseISO(record.ends_on), 1), "yyyy-MM-dd") : today();
    setSource(record);
    setCompanyForm(company);
    const duration = Math.min(3650, Math.max(1, differenceInCalendarDays(parseISO(record.ends_on), parseISO(record.starts_on))));
    setForm({ ...record.form, client: { ...record.form.client }, clientId: record.client_id,
      issuedOn: today(), startsOn: start, endsOn: format(addDays(parseISO(start), duration), "yyyy-MM-dd") });
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function selectClient(id: string) {
    const selected = clients.find(client => client.id === id);
    setForm(current => ({ ...current, clientId: selected?.id || "", client: selected ? {
      name: selected.name, phone: selected.phone, whatsapp: selected.whatsapp, address: selected.address,
      number: selected.number, neighborhood: selected.neighborhood, city: selected.city,
      complement: selected.complement, reference: selected.reference
    } : emptyClient() }));
  }
  function setClientField(key: keyof ClientFields, value: string) {
    setForm(current => ({ ...current, client: { ...current.client, [key]: value || null } }));
  }
  function setField(key: Exclude<keyof WarrantyData, "client" | "clientId" | "includeSignature">, value: string) {
    setForm(current => key === "startsOn" ? {
      ...current, startsOn: value,
      endsOn: value ? format(addDays(parseISO(value), warrantyDays(companyForm)), "yyyy-MM-dd") : ""
    } : { ...current, [key]: value });
  }

  async function downloadSaved(record: WarrantyRecord) {
    if (busy) return;
    setBusy(true);
    try {
      const pdf = await createWarrantyPdf(record.form, record.company);
      pdf.save(pdfName(record.form));
      notify("PDF da garantia baixado.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Falha ao gerar o PDF.", true);
    } finally { setBusy(false); }
  }

  async function deleteWarranty(record: WarrantyRecord) {
    if (busy || confirmDeleteId !== record.id) return;
    setBusy(true);
    try {
      const { data, error } = await supabase().from("warranties").delete().eq("id", record.id).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Esta garantia não foi encontrada. Atualize a página e tente novamente.");
      setRecords(current => current.filter(item => item.id !== record.id));
      setConfirmDeleteId(null);
      if (source?.id === record.id) setSource(null);
      notify("Garantia excluída definitivamente.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Não foi possível excluir a garantia.", true);
    } finally { setBusy(false); }
  }

  async function generate(share: boolean) {
    if (busy || loading || loadError) return;
    if (!clients.some(client => client.id === form.clientId)) return notify("Selecione um cliente cadastrado.", true);
    if (!form.client.name?.trim()) return notify("Informe o nome do cliente.", true);
    if (!form.service.trim()) return notify("Descreva o serviço coberto pela garantia.", true);
    if (!form.issuedOn || !form.startsOn || !form.endsOn) return notify("Preencha as datas de emissão, início e término.", true);
    if (form.endsOn < form.startsOn) return notify("O término da garantia deve ser depois do início.", true);
    if (!form.coverage.trim()) return notify("Descreva a cobertura da garantia.", true);
    setBusy(true);
    let saved = false;
    try {
      const pdf = await createWarrantyPdf(form, companyForm);
      const { data: record, error } = await supabase().from("warranties").insert({
        client_id: form.clientId, parent_id: source?.id || null,
        issued_on: form.issuedOn, starts_on: form.startsOn, ends_on: form.endsOn,
        form, company: companyForm
      }).select("id,client_id,parent_id,issued_on,starts_on,ends_on,form,company,created_at").single();
      if (error) throw error;
      saved = true;
      if (record.ends_on > expiryCutoff()) setRecords(current => [record as WarrantyRecord, ...current].sort((a, b) => b.ends_on.localeCompare(a.ends_on) || b.created_at.localeCompare(a.created_at)));
      const filename = pdfName(form);
      const file = new File([pdf.output("blob")], filename, { type: "application/pdf" });
      if (share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "Certificado de garantia" });
      } else {
        pdf.save(filename);
      }
      notify(source ? "Prorrogação salva. Novo PDF gerado." : "Garantia salva e PDF gerado.");
      newWarranty();
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError" && saved) { notify("Garantia salva. O compartilhamento foi cancelado."); newWarranty(); return; }
      notify(saved ? "A garantia foi salva, mas o PDF não pôde ser entregue. Baixe-o na lista de garantias." : error instanceof Error ? error.message : "Falha ao gerar a garantia.", true);
      if (saved) newWarranty();
    } finally { setBusy(false); }
  }

  return <>
    <div className="page-heading"><div><span className="eyebrow">DOCUMENTOS</span><h2>Garantias</h2><p>Emita, consulte e prorrogue certificados de garantia.</p></div></div>
    <div className="panel section-panel warranty-history">
      <div className="section-head"><div><h3>Garantias salvas</h3><p className="muted">A garantia é apagada definitivamente 20 dias após o vencimento.</p></div><button className="button subtle" onClick={newWarranty}><Plus size={17}/> Nova garantia</button></div>
      {loading ? <p className="muted">Carregando garantias...</p> : loadError ? <p className="warranty-error">Não foi possível abrir o histórico de garantias. A configuração do banco precisa ser concluída.</p> : visibleRecords.length ? <div className="warranty-list">{visibleRecords.map(record => <div className="warranty-row" key={record.id}>
        <div className="warranty-row-main"><strong>{record.form.client.name || "Cliente sem nome"}</strong><span>{record.form.service}</span><small>Emissão: {dateBR(record.issued_on)} · Vigência: {dateBR(record.starts_on)} a {dateBR(record.ends_on)}</small>{record.parent_id && <small>Prorrogação de garantia anterior</small>}</div>
        <div className="warranty-row-actions"><span className={`warranty-badge ${record.ends_on < today() ? "expired" : ""}`}>{record.ends_on < today() ? "Vencida" : "Vigente"}</span><button className="button subtle" disabled={busy} onClick={() => downloadSaved(record)}><Download size={16}/> PDF</button><button className="button primary" disabled={busy} onClick={() => renew(record)}><RotateCw size={16}/> Prorrogar</button><button className="button danger-ghost" disabled={busy} aria-expanded={confirmDeleteId === record.id} onClick={() => setConfirmDeleteId(record.id)}><Trash2 size={16}/> Excluir</button></div>
        {confirmDeleteId === record.id && <div className="warranty-delete-confirm" role="group" aria-label={`Excluir garantia de ${record.form.client.name || "cliente"}`}><span>Excluir definitivamente esta garantia?</span><button className="button danger" disabled={busy} onClick={() => deleteWarranty(record)}><Trash2 size={16}/> Confirmar exclusão</button><button className="button subtle" disabled={busy} onClick={() => setConfirmDeleteId(null)}>Cancelar</button></div>}
      </div>)}</div> : <p className="muted">Nenhuma garantia salva dentro do prazo de exibição.</p>}
    </div>
    <div ref={formRef} className="warranty-form-heading"><h3>{source ? "Prorrogar garantia" : "Nova garantia"}</h3>{source && <p>Os dados anteriores foram preenchidos. Revise e edite as informações antes de salvar o novo certificado.</p>}</div>
    <div className="warranty-layout">
      <div className="panel section-panel warranty-form">
        <div className="section-head"><h3>Cliente cadastrado</h3></div>
        <label className="field">Selecione um cliente *<select value={form.clientId} onChange={event => selectClient(event.target.value)} required><option value="">Escolher cliente...</option>{clients.map(client => <option key={client.id} value={client.id}>{client.name || "Cliente sem nome"}{client.phone ? ` · ${client.phone}` : ""}</option>)}</select></label>
        {!clients.length && <p className="muted">Cadastre um cliente na seção Clientes antes de emitir uma garantia.</p>}
        {form.clientId && <><p className="warranty-hint">Os dados abaixo vieram do cadastro. Você pode editar esta garantia sem alterar o cliente cadastrado.</p><div className="form-grid">{clientFields.map(([key, label, type]) => <label className="field" key={key}>{label}<input type={type || "text"} value={form.client[key] || ""} onChange={event => setClientField(key, event.target.value)}/></label>)}</div></>}
      </div>
      <div className="panel section-panel warranty-form">
        <div className="section-head"><h3>Serviço e equipamento</h3></div>
        <div className="form-grid">
          <label className="field wide">Serviço coberto *<textarea rows={3} placeholder="Descreva o serviço realizado" value={form.service} onChange={event => setField("service", event.target.value)}/></label>
          <label className="field">Tipo de equipamento<input placeholder="Ex.: ar-condicionado split" value={form.equipment} onChange={event => setField("equipment", event.target.value)}/></label>
          <label className="field">Marca<input value={form.brand} onChange={event => setField("brand", event.target.value)}/></label>
          <label className="field">Modelo<input value={form.model} onChange={event => setField("model", event.target.value)}/></label>
          <label className="field">Número de série<input value={form.serial} onChange={event => setField("serial", event.target.value)}/></label>
          <label className="field wide">Responsável técnico<input value={form.technician} onChange={event => setField("technician", event.target.value)}/></label>
        </div>
      </div>
      <div className="panel section-panel warranty-form">
        <div className="section-head"><h3>Prazo e condições</h3></div>
        <div className="form-grid">
          <label className="field">Data de emissão *<input type="date" value={form.issuedOn} onChange={event => setField("issuedOn", event.target.value)}/></label>
          <label className="field">Início da garantia *<input type="date" value={form.startsOn} onChange={event => setField("startsOn", event.target.value)}/></label>
          <label className="field">Término da garantia *<input type="date" min={form.startsOn} value={form.endsOn} onChange={event => setField("endsOn", event.target.value)}/></label>
          <label className="field wide">Cobertura *<textarea rows={4} placeholder="Descreva o que a garantia cobre" value={form.coverage} onChange={event => setField("coverage", event.target.value)}/></label>
          <label className="field wide">Condições<textarea rows={4} placeholder="Informe as condições desta garantia" value={form.terms} onChange={event => setField("terms", event.target.value)}/></label>
          <label className="field wide">Observações<textarea rows={3} value={form.notes} onChange={event => setField("notes", event.target.value)}/></label>
        </div>
      </div>
      <div className="panel section-panel warranty-form">
        <div className="section-head"><h3>Empresa neste certificado</h3></div>
        <p className="warranty-hint">Dados preenchidos com os padrões da empresa. Mudanças aqui valem só para este PDF.</p>
        <div className="form-grid">
          <label className="field">Empresa<input value={companyForm.name || ""} onChange={event => setCompanyForm(current => ({ ...current, name: event.target.value }))}/></label>
          <label className="field">CNPJ<input value={companyForm.cnpj || ""} onChange={event => setCompanyForm(current => ({ ...current, cnpj: event.target.value }))}/></label>
          <label className="field wide">Contato para garantia<input value={companyForm.warrantyContact || ""} onChange={event => setCompanyForm(current => ({ ...current, warrantyContact: event.target.value }))}/></label>
          <label className="field wide">Endereço da empresa<input value={companyForm.address || ""} onChange={event => setCompanyForm(current => ({ ...current, address: event.target.value }))}/></label>
        </div>
        <div className="warranty-signature-option"><label><input type="checkbox" checked={!!form.includeSignature} disabled={!companyForm.warrantySignaturePath} onChange={event => setForm(current => ({ ...current, includeSignature: event.target.checked }))}/> Incluir minha assinatura no PDF</label><p>{companyForm.warrantySignaturePath ? "A assinatura cadastrada aparece somente quando esta opção estiver marcada." : "Cadastre sua assinatura em Configurações para liberar esta opção."}</p></div>
      </div>
      <div className="panel section-panel warranty-actions"><FileCheck2 size={31}/><div><h3>{source ? "Novo certificado de prorrogação" : "Certificado de garantia"}</h3><p>Ao gerar, a garantia fica salva e você pode baixar o PDF novamente.</p></div><div className="inline-actions"><button className="button primary" disabled={busy || loading || !!loadError || !clients.length} onClick={() => generate(false)}><Download size={17}/> {source ? "Salvar e gerar novo PDF" : "Salvar e gerar PDF"}</button><button className="button subtle" disabled={busy || loading || !!loadError || !clients.length} onClick={() => generate(true)}><Share2 size={17}/> Salvar e compartilhar</button></div></div>
    </div>
  </>;
}
