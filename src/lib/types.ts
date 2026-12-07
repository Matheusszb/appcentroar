export type Status = "agendado" | "pendente" | "em andamento" | "concluído" | "cancelado";
export type Client = {
  id: string; name: string | null; phone: string | null; whatsapp: string | null;
  address: string | null; number: string | null; neighborhood: string | null;
  city: string | null; complement: string | null; reference: string | null;
  created_at: string; updated_at: string;
};
export type ClientFields = Omit<Client, "id" | "created_at" | "updated_at">;
export type Delivery = {
  id: string; client_id: string; brand: string | null; model: string;
  quantity: number; expected_date: string | null; received_date: string | null;
  status: "pendente" | "recebido" | "cancelado"; notes: string | null;
  created_at: string; updated_at: string;
};
export type DeliveryFields = Pick<Delivery, "client_id" | "brand" | "model" | "quantity" | "expected_date" | "received_date" | "status" | "notes">;
export const emptyDelivery = (clientId = ""): DeliveryFields => ({
  client_id: clientId, brand: null, model: "", quantity: 1,
  expected_date: null, received_date: null, status: "pendente", notes: null
});
export type Equipment = {
  brand?: string; model?: string; serial?: string; btus?: string; quantity?: string;
  type?: string; technology?: string; location?: string; defect?: string; condition?: string;
  parts?: string; materials?: string; performed?: string; warranty?: string; warrantyUntil?: string; nextMaintenance?: string;
};
export type Notes = { general?: string; request?: string; technical?: string; problems?: string; advice?: string; pending?: string };
export type Finance = {
  service?: number; materials?: number; extra?: number; discount?: number; received?: number;
  method?: string; paymentStatus?: string;
};
export type Service = {
  id: string; client_id: string | null; client_snapshot: Partial<ClientFields>;
  scheduled_date: string | null; start_time: string | null; end_time: string | null;
  technician: string | null; description: string | null; priority: string | null;
  status: Status; service_types: string[]; equipment: Equipment[];
  notes: Notes; finance: Finance; created_at: string; updated_at: string;
};
export type Photo = { id: string; service_id: string; category: string; path: string; created_at: string };
export type Settings = { id: number; company: Record<string, string>; service_types: string[]; technicians: string[]; reminders: Record<string, number>; updated_at: string };

export const DEFAULT_TYPES = ["Instalação", "Limpeza", "Higienização", "Manutenção preventiva", "Manutenção corretiva", "Troca de aparelho", "Retirada de aparelho", "Reinstalação", "Diagnóstico técnico", "Recarga de gás refrigerante", "Visita técnica", "Orçamento", "Outros"];
export const STATUS: Status[] = ["agendado", "pendente", "em andamento", "concluído", "cancelado"];
export const PHOTO_CATEGORIES = ["Antes", "Depois", "Equipamento", "Instalação", "Defeito", "Adicional"];
export const emptyClient = (): ClientFields => ({ name: null, phone: null, whatsapp: null, address: null, number: null, neighborhood: null, city: null, complement: null, reference: null });
export const emptyService = (): Partial<Service> => ({ client_id: null, client_snapshot: emptyClient(), scheduled_date: null, start_time: null, end_time: null, technician: null, description: null, priority: null, status: "agendado", service_types: [], equipment: [], notes: {}, finance: {} });
