"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, ChevronDown, ChevronRight, X } from "lucide-react";
import type { Delivery, Service } from "@/lib/types";

export type NotificationItem = {
  id: string;
  category: string;
  title: string;
  summary: string;
  details: string[];
  date: string;
  service?: Service;
  delivery?: Delivery;
};

type Props = {
  items: NotificationItem[];
  onOpenService: (service: Service) => void;
  onOpenDelivery: (delivery: Delivery) => void;
};

export default function Notifications({ items, onOpenService, onOpenDelivery }: Props) {
  const [open, setOpen] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  function openRecord(item: NotificationItem) {
    setOpen(false);
    if (item.service) onOpenService(item.service);
    if (item.delivery) onOpenDelivery(item.delivery);
  }

  return <div className="notification-anchor" ref={container}>
    <button type="button" className="icon-button notification-button" aria-label={`Notificações${items.length ? `: ${items.length}` : ""}`} aria-expanded={open} aria-controls="notifications-panel" onClick={() => { setOpen(value => !value); setExpandedId(null); }}>
      <Bell size={20}/>{items.length > 0 && <i aria-hidden="true"/>}
    </button>
    {open && <div className="notification-panel panel" id="notifications-panel" role="dialog" aria-label="Notificações">
      <div className="notification-panel-head"><div><strong>Notificações</strong><small>{items.length ? `${items.length} ${items.length === 1 ? "aviso" : "avisos"}` : "Tudo em dia"}</small></div><button type="button" className="icon-button" aria-label="Fechar notificações" onClick={() => setOpen(false)}><X size={18}/></button></div>
      <div className="notification-list">
        {!items.length && <div className="notification-empty"><Bell size={24}/><span>Nenhuma notificação no momento.</span></div>}
        {items.map(item => <div className={`notification-item ${expandedId === item.id ? "expanded" : ""}`} key={item.id}>
          <button type="button" className="notification-summary" aria-expanded={expandedId === item.id} onClick={() => setExpandedId(current => current === item.id ? null : item.id)}>
            <span className="notification-dot" aria-hidden="true"/>
            <span className="notification-text"><small>{item.category}</small><strong>{item.title}</strong><span>{item.summary}</span></span>
            {expandedId === item.id ? <ChevronDown size={17}/> : <ChevronRight size={17}/>}
          </button>
          {expandedId === item.id && <div className="notification-detail">
            {item.details.filter(Boolean).map((detail, index) => <p key={index}>{detail}</p>)}
            <button type="button" className="link-button" onClick={() => openRecord(item)}>{item.service ? "Abrir atendimento" : "Abrir entrega"}</button>
          </div>}
        </div>)}
      </div>
    </div>}
  </div>;
}
