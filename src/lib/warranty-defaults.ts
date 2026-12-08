export const WARRANTY_DEFAULTS = {
  name: "Centro Ar Climatização",
  cnpj: "69.700.331/0001-30",
  warrantyTechnician: "Gustavo Edison Fernandes Alves",
  warrantyContact: "(27) 99505-2191 | (27) 99863-5220",
  warrantyDays: "90",
  warrantyCoverage: "A garantia cobre falhas comprovadamente decorrentes da instalação realizada pela Centro Ar, incluindo fixação, conexão elétrica e interligação frigorígena. Após avaliação técnica, os reparos cobertos serão feitos sem cobrança de mão de obra e materiais.",
  warrantyTerms: "Não cobre defeitos do equipamento (garantia do fabricante), mau uso, falta de limpeza ou manutenção, problemas na rede elétrica, acidentes, eventos naturais, intervenção de terceiros, alterações não autorizadas ou falhas da infraestrutura preexistente do imóvel.\n\nPara solicitar atendimento, entre em contato com a Centro Ar e apresente este certificado. A cobertura será confirmada mediante avaliação técnica."
};

export function withWarrantyDefaults(company: Record<string, string> = {}): Record<string, string> {
  return { ...WARRANTY_DEFAULTS, ...company };
}
