import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import type { Finance, Service, ClientFields } from "./types";

export const brl = (n: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(n || 0);
export const dateBR = (value?: string | null) => value ? format(parseISO(value), "dd/MM/yyyy") : "Sem data";
export const today = () => {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const get = (part: string) => parts.find(p => p.type === part)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")}`;
};
export const monthLabel = (date: Date) => format(date, "MMMM 'de' yyyy", { locale: ptBR });
export const numberValue = (v: unknown) => Number(v || 0) || 0;
export const total = (f: Finance = {}) => numberValue(f.service) + numberValue(f.materials) + numberValue(f.extra) - numberValue(f.discount);
export const remaining = (f: Finance = {}) => Math.max(0, total(f) - numberValue(f.received));
export const clientName = (s: Service) => s.client_snapshot?.name?.trim() || "Cliente não informado";
export const clientPhone = (s: Service) => s.client_snapshot?.whatsapp || s.client_snapshot?.phone || "";
export const digits = (value?: string | null) => (value || "").replace(/\D/g, "");
export const whatsappUrl = (phone: string, text: string) => `https://wa.me/${digits(phone).replace(/^0/, "").replace(/^(?!55)/, "55")}?text=${encodeURIComponent(text)}`;
export function mapsUrl(c: Partial<ClientFields>) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([c.address, c.number, c.neighborhood, c.city].filter(Boolean).join(", "))}`;
}
export const shortId = (id: string) => id.slice(0, 8).toUpperCase();
export const serviceTime = (s: Service) => s.start_time ? s.start_time.slice(0, 5) : "Horário a definir";
export const statusClass = (status: string) => `status status-${status.replace(" ", "-").replace("í", "i")}`;

export async function compressImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return await new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error("Falha ao comprimir imagem")), "image/jpeg", .78));
}
