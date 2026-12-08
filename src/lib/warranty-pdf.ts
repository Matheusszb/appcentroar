import type { ClientFields } from "./types";
import { dateBR } from "./utils";
import { supabase } from "./supabase";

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
  includeSignature?: boolean;
};

async function loadSignature(path: string): Promise<string> {
  const { data: blob, error } = await supabase().storage.from("service-photos").download(path);
  if (error || !blob) throw new Error("Não foi possível carregar a assinatura privada para a garantia.");
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Não foi possível abrir a assinatura."));
    reader.readAsDataURL(blob);
  });
}

async function loadLogo(): Promise<string> {
  const response = await fetch("/logo-ui.webp");
  if (!response.ok) throw new Error("Não foi possível carregar a logo para a garantia.");
  const url = URL.createObjectURL(await response.blob());
  const logo = new Image();
  try {
    await new Promise<void>((resolve, reject) => {
      logo.onload = () => resolve();
      logo.onerror = () => reject(new Error("Não foi possível abrir a logo."));
      logo.src = url;
    });
    const source = document.createElement("canvas");
    source.width = logo.naturalWidth;
    source.height = logo.naturalHeight;
    const context = source.getContext("2d");
    if (!context) throw new Error("Não foi possível preparar a logo.");
    context.drawImage(logo, 0, 0);
    const pixels = context.getImageData(0, 0, source.width, source.height).data;
    let minX = source.width, minY = source.height, maxX = 0, maxY = 0;
    for (let y = 0; y < source.height; y++) {
      for (let x = 0; x < source.width; x++) {
        if (pixels[(y * source.width + x) * 4 + 3] < 12) continue;
        minX = Math.min(minX, x); minY = Math.min(minY, y);
        maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
      }
    }
    if (minX > maxX || minY > maxY) throw new Error("A imagem da logo está vazia.");
    const cropped = document.createElement("canvas");
    cropped.width = maxX - minX + 1;
    cropped.height = maxY - minY + 1;
    const croppedContext = cropped.getContext("2d");
    if (!croppedContext) throw new Error("Não foi possível preparar a logo.");
    croppedContext.drawImage(source, minX, minY, cropped.width, cropped.height, 0, 0, cropped.width, cropped.height);
    return cropped.toDataURL("image/png");
  } finally { URL.revokeObjectURL(url); }
}

async function loadFont(path: string): Promise<string> {
  const response = await fetch(path);
  if (!response.ok) throw new Error("Não foi possível carregar a fonte da garantia.");
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = "";
  for (let index = 0; index < bytes.length; index += 8192) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
  }
  return binary;
}

export type WarrantyPdfAssets = { logo: string; regular: string; bold: string; signature?: string };

export async function createWarrantyPdf(data: WarrantyData, company: Record<string, string>, suppliedAssets?: WarrantyPdfAssets) {
  const [{ jsPDF }, assets, signature] = await Promise.all([
    import("jspdf"),
    suppliedAssets ? Promise.resolve(suppliedAssets) : Promise.all([
      loadLogo(), loadFont("/fonts/lato/Lato-Regular.ttf"), loadFont("/fonts/lato/Lato-Bold.ttf")
    ]).then(([logo, regular, bold]) => ({ logo, regular, bold })),
    data.includeSignature ? (suppliedAssets?.signature ? Promise.resolve(suppliedAssets.signature) : company.warrantySignaturePath ? loadSignature(company.warrantySignaturePath) : Promise.reject(new Error("Cadastre a assinatura em Configurações antes de incluí-la."))) : Promise.resolve(undefined)
  ]);
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  pdf.addFileToVFS("Lato-Regular.ttf", assets.regular);
  pdf.addFont("Lato-Regular.ttf", "Lato", "normal");
  pdf.addFileToVFS("Lato-Bold.ttf", assets.bold);
  pdf.addFont("Lato-Bold.ttf", "Lato", "bold");
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const left = 17;
  const right = pageWidth - 17;
  const inner = right - left;
  const bottom = pageHeight - 23;
  let y = 67;

  const header = () => {
    pdf.setFillColor(7, 27, 54);
    pdf.rect(0, 0, pageWidth, 55, "F");
    pdf.setFillColor(12, 160, 198);
    pdf.rect(0, 54, pageWidth, 1.4, "F");
    pdf.addImage(assets.logo, "PNG", left, 7, 59, 40);
    pdf.setFont("Lato", "bold");
    pdf.setTextColor(255, 255, 255);
    pdf.setFontSize(18);
    pdf.text("CERTIFICADO", 83, 22);
    pdf.text("DE GARANTIA", 83, 31);
    pdf.setFont("Lato", "normal");
    pdf.setFontSize(9);
    pdf.setTextColor(129, 221, 240);
    pdf.text("CENTRO AR CLIMATIZAÇÃO", 83, 41);
    if (company.cnpj?.trim()) {
      pdf.setFontSize(8);
      pdf.text(`CNPJ: ${company.cnpj.trim()}`, 83, 48);
    }
    pdf.setTextColor(22, 43, 68);
  };
  const newPage = () => { pdf.addPage(); header(); y = 67; };
  const ensure = (height: number) => { if (y + height > bottom) newPage(); };
  const section = (number: string, title: string) => {
    ensure(38);
    y += 3;
    pdf.setFillColor(14, 143, 185);
    pdf.roundedRect(left, y, 9, 9, 2, 2, "F");
    pdf.setFont("Lato", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(255, 255, 255);
    pdf.text(number, left + 4.5, y + 6, { align: "center" });
    pdf.setFontSize(11);
    pdf.setTextColor(15, 59, 91);
    pdf.text(title.toUpperCase(), left + 14, y + 6.5);
    pdf.setDrawColor(214, 228, 238);
    pdf.line(left + 14, y + 10, right, y + 10);
    y += 12;
  };
  const row = (items: { label: string; value?: string | null }[]) => {
    const shown = items.filter(item => item.value?.trim());
    if (!shown.length) return;
    const gap = 4;
    const columnWidth = (inner - gap * (shown.length - 1)) / shown.length;
    pdf.setFont("Lato", "normal");
    pdf.setFontSize(10);
    const wrapped = shown.map(item => pdf.splitTextToSize(item.value!.trim(), columnWidth - 10) as string[]);
    const boxHeight = Math.max(17, 10 + Math.max(...wrapped.map(lines => lines.length)) * 5);
    if (boxHeight > 68) {
      shown.forEach(item => block(item.label, item.value));
      return;
    }
    ensure(boxHeight + 4);
    shown.forEach((item, index) => {
      const x = left + index * (columnWidth + gap);
      pdf.setFillColor(246, 249, 252);
      pdf.setDrawColor(228, 236, 243);
      pdf.roundedRect(x, y, columnWidth, boxHeight, 2.5, 2.5, "FD");
      pdf.setFont("Lato", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(96, 119, 139);
      pdf.text(item.label.toUpperCase(), x + 5, y + 5);
      pdf.setFont("Lato", "normal");
      pdf.setFontSize(10);
      pdf.setTextColor(22, 43, 68);
      pdf.text(wrapped[index], x + 5, y + 11);
    });
    y += boxHeight + 4;
  };
  const block = (label: string, value?: string | null) => {
    if (!value?.trim()) return;
    pdf.setFont("Lato", "normal");
    pdf.setFontSize(10);
    const lines = pdf.splitTextToSize(value.trim(), inner - 12) as string[];
    let index = 0;
    while (index < lines.length) {
      ensure(22);
      const capacity = Math.max(1, Math.floor((bottom - y - 13) / 5));
      const chunk = lines.slice(index, index + capacity);
      const boxHeight = 10 + chunk.length * 5;
      pdf.setFillColor(246, 249, 252);
      pdf.setDrawColor(228, 236, 243);
      pdf.roundedRect(left, y, inner, boxHeight, 2.5, 2.5, "FD");
      pdf.setFillColor(14, 143, 185);
      pdf.roundedRect(left, y + 2, 1.3, boxHeight - 4, .5, .5, "F");
      pdf.setFont("Lato", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(96, 119, 139);
      pdf.text(`${label.toUpperCase()}${index ? " (CONTINUAÇÃO)" : ""}`, left + 6, y + 5);
      pdf.setFont("Lato", "normal");
      pdf.setFontSize(10);
      pdf.setTextColor(22, 43, 68);
      pdf.text(chunk, left + 6, y + 11);
      y += boxHeight + 4;
      index += chunk.length;
    }
  };

  header();
  section("01", "Identificação do cliente");
  row([{ label: "Nome", value: data.client.name }]);
  row([{ label: "Telefone", value: data.client.phone }, { label: "WhatsApp", value: data.client.whatsapp }]);
  block("Endereço", [data.client.address, data.client.number, data.client.complement, data.client.neighborhood, data.client.city].filter(Boolean).join(", "));
  row([{ label: "Ponto de referência", value: data.client.reference }]);

  section("02", "Serviço e equipamento");
  block("Serviço realizado", data.service);
  row([{ label: "Equipamento", value: data.equipment }, { label: "Marca", value: data.brand }]);
  row([{ label: "Modelo", value: data.model }, { label: "Número de série", value: data.serial }]);

  section("03", "Prazo da garantia");
  row([
    { label: "Emissão", value: dateBR(data.issuedOn) },
    { label: "Início", value: dateBR(data.startsOn) },
    { label: "Término", value: dateBR(data.endsOn) }
  ]);

  section("04", "Cobertura e condições");
  block("Cobertura", data.coverage);
  block("Condições", data.terms);
  block("Observações", data.notes);

  section("05", "Responsável pelo serviço");
  row([{ label: "Técnico", value: data.technician }, { label: "Empresa", value: company.name || "Centro Ar Climatização" }]);
  row([{ label: "CNPJ", value: company.cnpj }, { label: "Contato", value: company.warrantyContact || company.phone }]);
  block("Endereço da empresa", company.address);
  ensure(signature ? 50 : 33);
  y += signature ? 40 : 17;
  if (signature) pdf.addImage(signature, "PNG", left - 13, y - 35, 105, 35.8);
  pdf.setDrawColor(130, 151, 167);
  pdf.line(left, y, left + 77, y);
  pdf.line(right - 77, y, right, y);
  pdf.setFont("Lato", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(96, 119, 139);
  pdf.text("Assinatura do responsável técnico", left, y + 5);
  pdf.text("Cliente", right - 77, y + 5);

  const totalPages = pdf.getNumberOfPages();
  for (let page = 1; page <= totalPages; page++) {
    pdf.setPage(page);
    pdf.setDrawColor(221, 232, 239);
    pdf.line(left, pageHeight - 17, right, pageHeight - 17);
    pdf.setFont("Lato", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(112, 132, 150);
    pdf.text(`Emitido em ${dateBR(data.issuedOn)}`, left, pageHeight - 11);
    pdf.text(`${page} / ${totalPages}`, right, pageHeight - 11, { align: "right" });
  }
  return pdf;
}
