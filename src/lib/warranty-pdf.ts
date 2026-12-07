import type { ClientFields } from "./types";
import { dateBR } from "./utils";

export type WarrantyData = {
  clientId: string;
  client: ClientFields;
  issuedOn: string;
  startsOn: string;
  endsOn: string;
  service: string;
  equipment: string;
  brand: string;
  model: string;
  serial: string;
  coverage: string;
  terms: string;
  notes: string;
  technician: string;
};

export async function createWarrantyPdf(data: WarrantyData, company: Record<string, string>) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const width = pdf.internal.pageSize.getWidth();
  const height = pdf.internal.pageSize.getHeight();
  const left = 18;
  const right = width - 18;
  const contentWidth = right - left;
  const bottom = height - 24;
  let y = 52;

  const header = () => {
    pdf.setFillColor(7, 27, 54);
    pdf.rect(0, 0, width, 39, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(17);
    pdf.text((company.name || "Centro Ar Climatização").trim(), left, 17, { maxWidth: contentWidth });
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.text("CERTIFICADO DE GARANTIA", left, 27);
    pdf.setTextColor(22, 43, 68);
  };
  const nextPage = () => { pdf.addPage(); header(); y = 52; };
  const space = (amount: number) => { if (y + amount > bottom) nextPage(); };
  const section = (title: string) => {
    space(18);
    y += 5;
    pdf.setDrawColor(207, 226, 238);
    pdf.line(left, y, right, y);
    y += 8;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.setTextColor(14, 91, 142);
    pdf.text(title, left, y);
    pdf.setTextColor(22, 43, 68);
    y += 8;
  };
  const field = (label: string, value?: string | null) => {
    if (!value?.trim()) return;
    space(12);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9);
    pdf.setTextColor(91, 111, 130);
    pdf.text(label.toUpperCase(), left, y);
    y += 5;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.setTextColor(22, 43, 68);
    for (const line of pdf.splitTextToSize(value.trim(), contentWidth) as string[]) {
      space(6);
      pdf.text(line, left, y);
      y += 5;
    }
    y += 3;
  };

  header();
  field("Emitido em", dateBR(data.issuedOn));
  section("Cliente");
  field("Nome", data.client.name);
  field("Telefone", data.client.phone);
  field("WhatsApp", data.client.whatsapp);
  field("Endereço", [data.client.address, data.client.number, data.client.complement, data.client.neighborhood, data.client.city].filter(Boolean).join(", "));
  field("Ponto de referência", data.client.reference);
  section("Serviço e equipamento");
  field("Serviço realizado", data.service);
  field("Equipamento", data.equipment);
  field("Marca e modelo", [data.brand, data.model].filter(Boolean).join(" / "));
  field("Número de série", data.serial);
  field("Responsável técnico", data.technician);
  section("Período de garantia");
  field("Início", dateBR(data.startsOn));
  field("Término", dateBR(data.endsOn));
  section("Cobertura e condições");
  field("O que esta garantia cobre", data.coverage);
  field("Condições", data.terms);
  field("Observações", data.notes);
  section("Dados da empresa");
  field("Empresa", company.name || "Centro Ar Climatização");
  field("Telefone", company.phone);
  field("Endereço", company.address);
  space(24);
  y += 14;
  pdf.setDrawColor(124, 143, 160);
  pdf.line(left, y, left + 75, y);
  pdf.line(right - 75, y, right, y);
  y += 6;
  pdf.setFontSize(8);
  pdf.setTextColor(91, 111, 130);
  pdf.text("Responsável pela empresa", left, y);
  pdf.text("Cliente", right - 75, y);

  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    pdf.setDrawColor(225, 234, 241);
    pdf.line(left, height - 17, right, height - 17);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(117, 135, 150);
    pdf.text(`Garantia emitida em ${dateBR(data.issuedOn)}`, left, height - 11);
    pdf.text(`${page} / ${pages}`, right, height - 11, { align: "right" });
  }
  return pdf;
}
