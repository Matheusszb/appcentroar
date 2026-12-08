"use client";

type Props = {
  company: Record<string, string>;
  onChange: (key: string, value: string) => void;
};

export default function WarrantySettings({ company, onChange }: Props) {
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
  </section>;
}
