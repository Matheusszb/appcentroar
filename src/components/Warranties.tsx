"use client";

import { useState } from "react";
import { addDays, format, parseISO } from "date-fns";
import { Download, FileCheck2, Share2 } from "lucide-react";
import type { Client, ClientFields, Settings } from "@/lib/types";
import { emptyClient } from "@/lib/types";
import { today } from "@/lib/utils";
import { withWarrantyDefaults } from "@/lib/warranty-defaults";
import { createWarrantyPdf, type WarrantyData } from "@/lib/warranty-pdf";

type Props = { clients: Client[]; settings: Settings | null; notify: (message: string, error?: boolean) => void };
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
    technician: company.warrantyTechnician || ""
  };
};

export default function Warranties({ clients, settings, notify }: Props) {
  const [companyForm, setCompanyForm] = useState(() => withWarrantyDefaults(settings?.company || {}));
  const [form, setForm] = useState<WarrantyData>(() => initialForm(withWarrantyDefaults(settings?.company || {})));
  const [busy, setBusy] = useState(false);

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
  function setField(key: Exclude<keyof WarrantyData, "client" | "clientId">, value: string) {
    setForm(current => key === "startsOn" ? {
      ...current, startsOn: value,
      endsOn: value ? format(addDays(parseISO(value), warrantyDays(companyForm)), "yyyy-MM-dd") : ""
    } : { ...current, [key]: value });
  }

  async function generate(share: boolean) {
    if (!clients.some(client => client.id === form.clientId)) return notify("Selecione um cliente cadastrado.", true);
    if (!form.client.name?.trim()) return notify("Informe o nome do cliente.", true);
    if (!form.service.trim()) return notify("Descreva o serviço coberto pela garantia.", true);
    if (!form.issuedOn || !form.startsOn || !form.endsOn) return notify("Preencha as datas de emissão, início e término.", true);
    if (form.endsOn < form.startsOn) return notify("O término da garantia deve ser depois do início.", true);
    if (!form.coverage.trim()) return notify("Descreva a cobertura da garantia.", true);
    setBusy(true);
    try {
      const pdf = await createWarrantyPdf(form, companyForm);
      const filename = `garantia-${(form.client.name || "cliente").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${form.issuedOn}.pdf`;
      const file = new File([pdf.output("blob")], filename, { type: "application/pdf" });
      if (share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "Certificado de garantia" });
      } else {
        pdf.save(filename);
        notify(share ? "PDF baixado. Você pode enviá-lo ao cliente." : "Garantia gerada em PDF.");
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      notify(error instanceof Error ? error.message : "Falha ao gerar a garantia.", true);
    } finally { setBusy(false); }
  }

  return <>
    <div className="page-heading"><div><span className="eyebrow">DOCUMENTOS</span><h2>Garantias</h2><p>Preencha os dados e gere um certificado em PDF para o cliente.</p></div></div>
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
      </div>
      <div className="panel section-panel warranty-actions"><FileCheck2 size={31}/><div><h3>Certificado de garantia</h3><p>O PDF inclui os dados preenchidos, a empresa e espaços para assinatura.</p></div><div className="inline-actions"><button className="button primary" disabled={busy || !clients.length} onClick={() => generate(false)}><Download size={17}/> Gerar PDF</button><button className="button subtle" disabled={busy || !clients.length} onClick={() => generate(true)}><Share2 size={17}/> Compartilhar</button></div></div>
    </div>
  </>;
}
