"use client";

import { useEffect, useState } from "react";
import { Camera, Copy, Download, ExternalLink, FileText, ImagePlus, Plus, Save, Share2, Trash2, X } from "lucide-react";
import type { Client, ClientFields, Equipment, Finance, Notes, Photo, Service, Settings, Status } from "@/lib/types";
import { DEFAULT_TYPES, PHOTO_CATEGORIES, STATUS, emptyClient, emptyService } from "@/lib/types";
import { brl, clientName, clientPhone, compressImage, dateBR, mapsUrl, remaining, shortId, total, whatsappUrl } from "@/lib/utils";
import { supabase } from "@/lib/supabase";
import { loadSignature } from "@/lib/signature";

type Props = {
  service?: Service | null; clients: Client[]; settings: Settings | null; photos: Photo[];
  initialDate?: string; onClose: () => void; onSaved: () => Promise<void>; onDelete: (s: Service) => Promise<void>;
  onDuplicate: (s: Service) => Promise<void>; notify: (message: string, error?: boolean) => void;
};

const clientFields: [keyof ClientFields, string, string?][] = [
  ["name", "Nome do cliente"], ["phone", "Telefone", "tel"], ["whatsapp", "WhatsApp", "tel"],
  ["address", "Endereço"], ["number", "Número"], ["neighborhood", "Bairro"], ["city", "Cidade"],
  ["complement", "Complemento"], ["reference", "Ponto de referência"]
];
const equipmentFields: [keyof Equipment, string, string?][] = [
  ["brand", "Marca"], ["model", "Modelo"], ["serial", "Número de série"], ["btus", "Capacidade em BTUs"],
  ["quantity", "Quantidade", "number"], ["type", "Tipo de equipamento"], ["technology", "Tecnologia"],
  ["location", "Local de instalação"], ["defect", "Defeito apresentado"], ["condition", "Estado do equipamento"],
  ["parts", "Peças substituídas"], ["materials", "Materiais utilizados"], ["performed", "Serviço realizado"],
  ["warranty", "Garantia do serviço"], ["warrantyUntil", "Garantia até", "date"], ["nextMaintenance", "Próxima manutenção", "date"]
];
const noteFields: [keyof Notes, string][] = [
  ["general", "Observações gerais"], ["request", "Solicitações do cliente"], ["technical", "Anotações técnicas"],
  ["problems", "Problemas encontrados"], ["advice", "Recomendações ao cliente"], ["pending", "Pendências do atendimento"]
];
const financeFields: [keyof Finance, string][] = [
  ["service", "Valor do serviço"], ["materials", "Valor dos materiais"], ["extra", "Custos adicionais"],
  ["discount", "Desconto"], ["received", "Valor recebido"]
];

export default function ServiceEditor({ service, clients, settings, photos, initialDate, onClose, onSaved, onDelete, onDuplicate, notify }: Props) {
  const [form, setForm] = useState<Partial<Service>>(() => service ? structuredClone(service) : { ...emptyService(), scheduled_date: initialDate || null });
  const [section, setSection] = useState("Rápido");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [photoCategory, setPhotoCategory] = useState("Antes");
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<string[]>([]);
  const servicePhotos = photos.filter(p => p.service_id === service?.id);
  const client = { ...emptyClient(), ...(form.client_snapshot || {}) };
  const finance = form.finance || {};
  const types = settings?.service_types?.length ? settings.service_types : DEFAULT_TYPES;

  useEffect(() => {
    let alive = true;
    Promise.all(servicePhotos.map(async p => {
      const { data } = await supabase().storage.from("service-photos").createSignedUrl(p.path, 3600);
      return [p.id, data?.signedUrl || ""] as const;
    })).then(items => { if (alive) setPhotoUrls(Object.fromEntries(items)); });
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [service?.id, photos.length]);

  function set<K extends keyof Service>(key: K, value: Service[K]) { setForm(f => ({ ...f, [key]: value })); }
  function setClient(key: keyof ClientFields, value: string) { setForm(f => ({ ...f, client_snapshot: { ...f.client_snapshot, [key]: value || null } })); }
  function setFinance(key: keyof Finance, value: string | number) { setForm(f => ({ ...f, finance: { ...f.finance, [key]: value } })); }
  function setQuickClientName(name: string) {
    const match = name.trim() ? clients.find(c => c.name?.trim().toLocaleLowerCase("pt-BR") === name.trim().toLocaleLowerCase("pt-BR")) : undefined;
    setForm(f => ({
      ...f,
      client_id: match?.id || null,
      client_snapshot: match
        ? Object.fromEntries(clientFields.map(([key]) => [key, match[key]]))
        : f.client_id ? { name: name || null } : { ...f.client_snapshot, name: name || null }
    }));
  }

  async function save() {
    setSaving(true);
    try {
      const payload = {
        client_id: form.client_id || null, client_snapshot: form.client_snapshot || {},
        scheduled_date: form.scheduled_date || null, start_time: form.start_time || null, end_time: form.end_time || null,
        technician: form.technician || null, description: form.description || null, priority: form.priority || null,
        status: form.status || "agendado", service_types: form.service_types || [], equipment: form.equipment || [],
        notes: form.notes || {}, finance: form.finance || {}
      };
      if (payload.scheduled_date && payload.start_time) {
        const { data } = await supabase().from("services").select("id,start_time,end_time,technician").eq("scheduled_date", payload.scheduled_date).neq("status", "cancelado");
        const minutes = (value: string) => { const [h, m] = value.split(":").map(Number); return h * 60 + m; };
        const start = minutes(payload.start_time); const end = payload.end_time ? minutes(payload.end_time) : start + 60;
        const conflict = (data || []).some(other => {
          if (other.id === service?.id || !other.start_time || (payload.technician && other.technician && other.technician !== payload.technician)) return false;
          const otherStart = minutes(other.start_time); const otherEnd = other.end_time ? minutes(other.end_time) : otherStart + 60;
          return start < otherEnd && end > otherStart;
        });
        if (conflict && !window.confirm("Há um possível conflito de horário para esse técnico. Salvar mesmo assim?")) return;
      }
      const query = service ? supabase().from("services").update(payload).eq("id", service.id) : supabase().from("services").insert(payload);
      const { error } = await query.select("id").single();
      if (error) throw error;
      notify(service ? "Atendimento atualizado." : "Atendimento criado.");
      await onSaved(); onClose();
    } catch (e) { notify(e instanceof Error ? e.message : "Não foi possível salvar.", true); }
    finally { setSaving(false); }
  }

  async function upload(files: FileList | null) {
    if (!service || !files?.length) { if (!service) notify("Salve o atendimento antes de adicionar fotos.", true); return; }
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const blob = await compressImage(file);
        const path = `${service.id}/${crypto.randomUUID()}.jpg`;
        const { error: uploadError } = await supabase().storage.from("service-photos").upload(path, blob, { contentType: "image/jpeg", upsert: false });
        if (uploadError) throw uploadError;
        const { error } = await supabase().from("service_photos").insert({ service_id: service.id, category: photoCategory, path });
        if (error) { await supabase().storage.from("service-photos").remove([path]); throw error; }
      }
      notify("Fotos adicionadas."); await onSaved();
    } catch (e) { notify(e instanceof Error ? e.message : "Falha no envio.", true); }
    finally { setUploading(false); }
  }

  async function removePhoto(p: Photo) {
    if (!window.confirm("Excluir esta foto?")) return;
    const { error } = await supabase().storage.from("service-photos").remove([p.path]);
    if (error) return notify(error.message, true);
    const result = await supabase().from("service_photos").delete().eq("id", p.id);
    if (result.error) return notify(result.error.message, true);
    notify("Foto excluída."); await onSaved();
  }

  async function downloadPhoto(p: Photo) {
    const { data, error } = await supabase().storage.from("service-photos").download(p.path);
    if (error || !data) return notify(error?.message || "Falha no download.", true);
    const url = URL.createObjectURL(data); const a = document.createElement("a"); a.href = url; a.download = `centro-ar-${p.category.toLowerCase()}-${p.id.slice(0, 8)}.jpg`; a.click(); URL.revokeObjectURL(url);
  }

  async function makePDF(share = false) {
    if (!service) return;
    try {
      const signaturePath = settings?.company?.warrantySignaturePath;
      if (!signaturePath) throw new Error("Cadastre a assinatura em Configurações antes de gerar a OS.");
      const [{ jsPDF }, signature] = await Promise.all([import("jspdf"), loadSignature(signaturePath)]);
      const pdf = new jsPDF(); let y = 20;
      const line = (label: string, value?: string | null) => { if (!value) return; if (y > 268) { pdf.addPage(); y = 20; } pdf.setFont("helvetica", "bold"); pdf.text(`${label}:`, 16, y); pdf.setFont("helvetica", "normal"); const lines = pdf.splitTextToSize(value, 135); pdf.text(lines, 60, y); y += Math.max(8, lines.length * 6); };
      pdf.setFillColor(7, 27, 54); pdf.rect(0, 0, 210, 35, "F");
      pdf.setTextColor(255); pdf.setFontSize(17); pdf.text("CENTRO AR CLIMATIZAÇÃO", 16, 16);
      pdf.setFontSize(10); pdf.text(`ORDEM DE SERVIÇO  #${shortId(service.id)}`, 16, 26);
      try {
        const logo = await fetch("/logo.png").then(r => r.blob());
        const logoUrl = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(logo); });
        pdf.addImage(logoUrl, "PNG", 178, 2, 30, 30);
      } catch { /* PDF remains usable if the logo cannot be loaded offline. */ }
      pdf.setTextColor(20, 40, 65); pdf.setFontSize(10); y = 46;
      line("Cliente", client.name); line("Telefone", client.phone); line("WhatsApp", client.whatsapp);
      line("Endereço", [client.address, client.number, client.neighborhood, client.city].filter(Boolean).join(", "));
      line("Data", form.scheduled_date ? dateBR(form.scheduled_date) : "Sem agendamento");
      line("Horário", form.start_time ? `${form.start_time.slice(0, 5)}${form.end_time ? ` às ${form.end_time.slice(0, 5)}` : ""}` : "A definir");
      line("Técnico", form.technician); line("Serviços", form.service_types?.join(", ")); line("Descrição", form.description);
      (form.equipment || []).forEach((eq, i) => { y += 4; line(`Aparelho ${i + 1}`, [eq.brand, eq.model, eq.btus && `${eq.btus} BTUs`, eq.serial && `S/N ${eq.serial}`].filter(Boolean).join(" · ")); line("Serviço", eq.performed); line("Garantia", eq.warranty); });
      for (const [key, label] of noteFields) line(label, form.notes?.[key]);
      y += 4; line("Valor total", brl(total(finance))); line("Recebido", brl(Number(finance.received || 0))); line("Restante", brl(remaining(finance))); line("Pagamento", finance.method);
      for (const photo of servicePhotos.filter(p => selectedPhotoIds.includes(p.id))) {
        const { data } = await supabase().storage.from("service-photos").download(photo.path);
        if (!data) continue;
        const dataUrl = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(data); });
        if (y > 205) { pdf.addPage(); y = 20; }
        pdf.setFont("helvetica", "bold"); pdf.text(`Foto: ${photo.category}`, 16, y); y += 5;
        pdf.addImage(dataUrl, "JPEG", 16, y, 85, 64); y += 72;
      }
      if (y > 240) { pdf.addPage(); y = 25; }
      y += 20;
      const { width, height } = pdf.getImageProperties(signature);
      const scale = Math.min(70 / width, 19 / height);
      const signatureWidth = width * scale;
      const signatureHeight = height * scale;
      pdf.addImage(signature, "PNG", 118 + (76 - signatureWidth) / 2, y - signatureHeight, signatureWidth, signatureHeight);
      pdf.line(16, y, 92, y); pdf.line(118, y, 194, y); y += 6; pdf.text("Assinatura do cliente", 16, y); pdf.text("Responsável técnico", 118, y);
      const filename = `ordem-de-servico-${shortId(service.id)}.pdf`;
      const file = new File([pdf.output("blob")], filename, { type: "application/pdf" });
      if (share && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: `Ordem de serviço ${shortId(service.id)}` });
      else { pdf.save(filename); if (share) notify("PDF baixado. Você pode enviá-lo pelo WhatsApp."); }
    } catch (e) { notify(e instanceof Error ? e.message : "Falha ao gerar PDF.", true); }
  }

  const phone = clientPhone({ ...form, client_snapshot: client } as Service);
  const message = `Olá${client.name ? `, ${client.name}` : ""}! Aqui é da Centro Ar Climatização. ${form.scheduled_date ? `Seu atendimento está previsto para ${dateBR(form.scheduled_date)}${form.start_time ? ` às ${form.start_time.slice(0, 5)}` : " (horário a definir)"}.` : "Entramos em contato sobre o seu atendimento."} ${form.service_types?.length ? `Serviço: ${form.service_types.join(", ")}.` : ""}`;
  const reminderMessage = `Olá${client.name ? `, ${client.name}` : ""}! Lembrete da Centro Ar Climatização: ${form.scheduled_date ? `seu atendimento está marcado para ${dateBR(form.scheduled_date)}${form.start_time ? ` às ${form.start_time.slice(0, 5)}` : ", com horário a definir"}` : "temos um atendimento a combinar"}. ${form.service_types?.length ? `Serviço: ${form.service_types.join(", ")}.` : ""}`;
  const summaryMessage = `Olá${client.name ? `, ${client.name}` : ""}! Resumo do atendimento Centro Ar${service ? ` #${shortId(service.id)}` : ""}: ${form.service_types?.join(", ") || form.description || "serviço registrado"}. Status: ${form.status || "agendado"}.${total(finance) ? ` Valor total: ${brl(total(finance))}.` : ""}`;

  return <div className="overlay" role="dialog" aria-modal="true" aria-label={service ? "Editar atendimento" : "Novo atendimento"}>
    <div className="editor panel">
      <header className="editor-head"><div><span className="eyebrow">{service ? `OS #${shortId(service.id)}` : "NOVO ATENDIMENTO"}</span><h2>{service ? clientName(service) : "Novo serviço"}</h2><p>Preencha apenas o que você já sabe.</p></div><button className="icon-button" onClick={onClose} aria-label="Fechar"><X size={22}/></button></header>
      {section !== "Rápido" && <nav className="editor-tabs">{["Rápido", "Atendimento", "Cliente", "Aparelhos", "Fotos", "Observações", "Financeiro"].map(tab => <button key={tab} className={section === tab ? "active" : ""} onClick={() => setSection(tab)}>{tab === "Rápido" ? "Resumo" : tab}</button>)}</nav>}
      <div className="editor-body">
        {section === "Rápido" && <div className="quick-form">
          <div className="quick-intro"><span className="eyebrow">CADASTRO RÁPIDO</span><h3>O essencial para começar</h3><p>Você pode completar os detalhes depois.</p></div>
          <label className="field">Cliente<input list="quick-clients" value={client.name || ""} onChange={e => setQuickClientName(e.target.value)} placeholder="Nome do cliente"/><datalist id="quick-clients">{clients.filter(c => c.name).map(c => <option key={c.id} value={c.name || ""}/>)}</datalist></label>
          <label className="field">Telefone<input type="tel" value={client.phone || ""} onChange={e => setClient("phone", e.target.value)} placeholder="Telefone ou WhatsApp"/></label>
          <div className="quick-datetime"><label className="field">Data<input type="date" value={form.scheduled_date || ""} onChange={e => set("scheduled_date", e.target.value || null)}/></label><label className="field">Horário<input type="time" value={form.start_time?.slice(0, 5) || ""} onChange={e => set("start_time", e.target.value || null)}/></label></div>
          <div className="quick-datetime"><label className="field">Serviço<select value={form.service_types?.length === 1 ? form.service_types[0] : ""} onChange={e => set("service_types", e.target.value ? [e.target.value] : [])}><option value="">A definir</option>{types.map(t => <option key={t} value={t}>{t}</option>)}</select></label><label className="field">Status<select value={form.status || "agendado"} onChange={e => set("status", e.target.value as Status)}>{STATUS.map(s => <option key={s}>{s}</option>)}</select></label></div>
          <label className="field">Observação rápida<textarea rows={2} value={form.description || ""} onChange={e => set("description", e.target.value || null)} placeholder="Ex.: limpeza de split na sala"/></label>
          <button className="button subtle quick-more" onClick={() => setSection("Atendimento")}>Mais detalhes do atendimento</button>
        </div>}
        {section === "Atendimento" && <div className="form-grid">
          <label className="field wide">Cliente cadastrado<select value={form.client_id || ""} onChange={e => { const c = clients.find(c => c.id === e.target.value); setForm(f => ({ ...f, client_id: c?.id || null, client_snapshot: c ? Object.fromEntries(clientFields.map(([k]) => [k, c[k]])) : f.client_snapshot })); }}><option value="">Nenhum / preenchimento manual</option>{clients.map(c => <option key={c.id} value={c.id}>{c.name || "Sem nome"} {c.phone ? `· ${c.phone}` : ""}</option>)}</select></label>
          <label className="field">Data do serviço<input type="date" value={form.scheduled_date || ""} onChange={e => set("scheduled_date", e.target.value || null)}/></label>
          <label className="field">Início<input type="time" value={form.start_time?.slice(0, 5) || ""} onChange={e => set("start_time", e.target.value || null)}/></label>
          <label className="field">Término previsto<input type="time" value={form.end_time?.slice(0, 5) || ""} onChange={e => set("end_time", e.target.value || null)}/></label>
          <label className="field">Técnico responsável<input list="technicians" value={form.technician || ""} onChange={e => set("technician", e.target.value || null)}/><datalist id="technicians">{settings?.technicians?.map(t => <option key={t} value={t}/>)}</datalist></label>
          <label className="field">Prioridade<select value={form.priority || ""} onChange={e => set("priority", e.target.value || null)}><option value="">Não definida</option><option>Baixa</option><option>Normal</option><option>Alta</option><option>Urgente</option></select></label>
          <label className="field">Status<select value={form.status || "agendado"} onChange={e => set("status", e.target.value as Status)}>{STATUS.map(s => <option key={s}>{s}</option>)}</select></label>
          <div className="field wide"><span>Tipos de serviço</span><div className="chips">{types.map(t => <button key={t} type="button" className={`chip ${form.service_types?.includes(t) ? "selected" : ""}`} onClick={() => set("service_types", form.service_types?.includes(t) ? (form.service_types || []).filter(x => x !== t) : [...form.service_types || [], t])}>{t}</button>)}</div></div>
          <label className="field wide">Descrição do serviço<textarea rows={4} value={form.description || ""} onChange={e => set("description", e.target.value || null)} placeholder="O que será feito?"/></label>
        </div>}
        {section === "Cliente" && <div className="form-grid">{clientFields.map(([key, label, type]) => <label className={`field ${key === "address" || key === "reference" ? "wide" : ""}`} key={key}>{label}<input type={type || "text"} value={client[key] || ""} onChange={e => setClient(key, e.target.value)}/></label>)}<div className="wide inline-actions">{phone && <><a className="button subtle" href={whatsappUrl(phone, message)} target="_blank" rel="noreferrer"><ExternalLink size={17}/> Confirmação</a><a className="button subtle" href={whatsappUrl(phone, reminderMessage)} target="_blank" rel="noreferrer"><ExternalLink size={17}/> Lembrete</a><a className="button subtle" href={whatsappUrl(phone, summaryMessage)} target="_blank" rel="noreferrer"><ExternalLink size={17}/> Resumo</a></>}{client.address && <a className="button subtle" href={mapsUrl(client)} target="_blank" rel="noreferrer"><ExternalLink size={17}/> Abrir no Maps</a>}</div></div>}
        {section === "Aparelhos" && <div className="stack">{(form.equipment || []).map((eq, index) => <div className="subcard" key={index}><div className="subcard-head"><h3>Aparelho {index + 1}</h3><button className="text-danger" onClick={() => set("equipment", (form.equipment || []).filter((_, i) => i !== index))}><Trash2 size={16}/> Remover</button></div><div className="form-grid">{equipmentFields.map(([key, label, type]) => <label className="field" key={key}>{label}<input type={type || "text"} value={eq[key] || ""} onChange={e => set("equipment", (form.equipment || []).map((item, i) => i === index ? { ...item, [key]: e.target.value } : item))}/></label>)}</div></div>)}<button className="button subtle" onClick={() => set("equipment", [...form.equipment || [], {}])}><Plus size={17}/> Adicionar aparelho</button></div>}
        {section === "Fotos" && <div className="stack"><p className="muted">As imagens são comprimidas e guardadas em armazenamento privado. Salve o atendimento antes de anexar. Marque as fotos que devem aparecer na ordem de serviço.</p><div className="inline-actions"><label className="field">Categoria<select value={photoCategory} onChange={e => setPhotoCategory(e.target.value)}>{PHOTO_CATEGORIES.map(c => <option key={c}>{c}</option>)}</select></label><label className="button primary upload-button"><ImagePlus size={17}/>{uploading ? "Enviando..." : "Adicionar fotos"}<input type="file" accept="image/*" multiple disabled={!service || uploading} onChange={e => upload(e.target.files)}/></label><label className="button subtle upload-button"><Camera size={17}/> Câmera<input type="file" accept="image/*" capture="environment" disabled={!service || uploading} onChange={e => upload(e.target.files)}/></label></div><div className="photo-grid">{servicePhotos.map(p => <div className="photo-card" key={p.id}>{photoUrls[p.id] && <a href={photoUrls[p.id]} target="_blank" rel="noreferrer"><img src={photoUrls[p.id]} alt={`Foto ${p.category}`}/></a>}<div><label><input type="checkbox" checked={selectedPhotoIds.includes(p.id)} onChange={e => setSelectedPhotoIds(ids => e.target.checked ? [...ids, p.id] : ids.filter(id => id !== p.id))}/> {p.category}</label><button onClick={() => downloadPhoto(p)} aria-label="Baixar foto"><Download size={16}/></button><button onClick={() => removePhoto(p)} aria-label="Excluir foto"><Trash2 size={16}/></button></div></div>)}</div>{!servicePhotos.length && <div className="empty-inline">Nenhuma foto anexada.</div>}</div>}
        {section === "Observações" && <div className="form-grid">{noteFields.map(([key, label]) => <label className="field wide" key={key}>{label}<textarea rows={3} value={form.notes?.[key] || ""} onChange={e => set("notes", { ...form.notes, [key]: e.target.value })}/></label>)}</div>}
        {section === "Financeiro" && <div className="stack"><div className="form-grid">{financeFields.map(([key, label]) => <label className="field" key={key}>{label}<input type="number" min="0" step="0.01" value={finance[key] ?? ""} onChange={e => setFinance(key, e.target.value === "" ? "" : Number(e.target.value))}/></label>)}<label className="field">Forma de pagamento<select value={finance.method || ""} onChange={e => setFinance("method", e.target.value)}><option value="">Não definida</option>{["Pix", "Dinheiro", "Cartão de crédito", "Cartão de débito", "Transferência", "Outros"].map(m => <option key={m}>{m}</option>)}</select></label><label className="field">Status do pagamento<select value={finance.paymentStatus || ""} onChange={e => setFinance("paymentStatus", e.target.value)}><option value="">Não definido</option><option>Pago</option><option>Parcialmente pago</option><option>Pendente</option></select></label></div><div className="finance-summary"><span>Total <strong>{brl(total(finance))}</strong></span><span>Restante <strong>{brl(remaining(finance))}</strong></span></div></div>}
      </div>
      <footer className={`editor-footer ${section === "Rápido" ? "quick-footer" : ""}`}><div className="inline-actions">{service && <><button className="button subtle" onClick={() => makePDF()}><FileText size={17}/> Gerar OS</button><button className="button subtle" onClick={() => makePDF(true)}><Share2 size={17}/> Compartilhar OS</button><button className="button subtle" onClick={() => onDuplicate(service)}><Copy size={17}/> Duplicar</button><button className="button danger-ghost" onClick={() => onDelete(service)}><Trash2 size={17}/> Excluir</button></>}</div><div className="inline-actions"><button className="button subtle" onClick={onClose}>Cancelar</button><button className="button primary" disabled={saving} onClick={save}><Save size={17}/>{saving ? "Salvando..." : "Salvar atendimento"}</button></div></footer>
    </div>
  </div>;
}
