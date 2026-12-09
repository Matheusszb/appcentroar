"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Props = {
  company: Record<string, string>;
  onChange: (key: string, value: string) => void;
  onSignatureUpload: (file: File) => Promise<void>;
};

export default function WarrantySettings({ company, onChange, onSignatureUpload }: Props) {
  const [preview, setPreview] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  useEffect(() => {
    let active = true;
    let objectUrl = "";
    const path = company.warrantySignaturePath;
    setPreview("");
    if (!path) return;
    supabase().storage.from("service-photos").download(path).then(({ data, error }) => {
      if (error || !data) throw error || new Error("Assinatura não encontrada.");
      objectUrl = URL.createObjectURL(data);
      if (active) setPreview(objectUrl);
      else URL.revokeObjectURL(objectUrl);
    }).catch(() => { if (active) setPreview(""); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [company.warrantySignaturePath]);

  async function selectSignature(file?: File) {
    if (!file) return;
    setUploadError(""); setUploading(true);
    try { await onSignatureUpload(file); }
    catch (error) { setUploadError(error instanceof Error ? error.message : "Não foi possível salvar a assinatura."); }
    finally { setUploading(false); }
  }

  return <section className="panel section-panel warranty-settings">
    <div className="section-head"><div><span className="eyebrow">CERTIFICADO DE GARANTIA</span><h3>Padrões da garantia</h3></div></div>
    <p className="muted">Estes dados entram automaticamente nas próximas garantias. Edite aqui e use “Salvar alterações” no topo da página.</p>
    <div className="form-grid">
      <label className="field">CNPJ da empresa<input value={company.cnpj || ""} onChange={event => onChange("cnpj", event.target.value)}/></label>
      <label className="field">Técnico responsável<input value={company.warrantyTechnician || ""} onChange={event => onChange("warrantyTechnician", event.target.value)}/></label>
      <label className="field">Contato para garantia<input value={company.warrantyContact || ""} onChange={event => onChange("warrantyContact", event.target.value)}/></label>
      <label className="field">Prazo padrão (dias)<input type="number" min="1" max="3650" value={company.warrantyDays || ""} onChange={event => onChange("warrantyDays", event.target.value)}/></label>
      <label className="field wide">Cobertura padrão<textarea rows={5} value={company.warrantyCoverage || ""} onChange={event => onChange("warrantyCoverage", event.target.value)}/></label>
      <label className="field wide">Condições padrão<textarea rows={7} value={company.warrantyTerms || ""} onChange={event => onChange("warrantyTerms", event.target.value)}/></label>
    </div>
    <div className="warranty-signature-settings"><h4>Assinatura do responsável técnico</h4><p className="muted">Envie sua assinatura em PNG com fundo transparente. Ela ficará em armazenamento privado e entrará automaticamente nas ordens de serviço. Nas garantias, você escolhe quando incluí-la.</p><label className="field">{company.warrantySignaturePath ? "Trocar assinatura" : "Cadastrar assinatura"}<input type="file" accept="image/png" disabled={uploading} onChange={event => { const file = event.target.files?.[0]; event.target.value = ""; void selectSignature(file); }}/></label>{uploading && <p className="muted">Salvando assinatura...</p>}{preview && <img src={preview} alt="Assinatura cadastrada"/>}{company.warrantySignaturePath && !preview && !uploading && <p className="muted">A assinatura está cadastrada, mas a prévia não pôde ser carregada.</p>}{uploadError && <p className="warranty-error" role="alert">{uploadError}</p>}</div>
  </section>;
}
