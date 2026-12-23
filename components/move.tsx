"use client";
import { useState } from "react";
import type { FormState } from "@/lib/form";
import { dayLong, time } from "@/lib/format";
import { SlotPicker } from "./slot-picker";
import { ActionForm } from "./ui";
import { useT } from "./i18n";

export function MoveBooking({ refCode, service, zone, city, action, staff, current = "" }: { refCode: string; service: string; zone: string; city: string; staff?: { id: string; name: string }[]; current?: string; action: (p: FormState, fd: FormData) => Promise<FormState> }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [who, setWho] = useState(current);
  const [at, setAt] = useState<number | null>(null);
  if (!open) return <button type="button" className="btn" onClick={() => setOpen(true)}>{t("Move it")}</button>;
  return (
    <div className="mover">
      {staff && staff.length > 1 && <div className="people" role="group" aria-label={t("With")}>{staff.map((s) => <button key={s.id} type="button" className="chip" aria-pressed={who === s.id} onClick={() => { setWho(s.id); setAt(null); }}><bdi>{s.name}</bdi></button>)}</div>}
      <SlotPicker query={`service=${service}&move=${refCode}${staff ? `&desk=1&staff=${who}` : ""}`} zone={zone} city={city} value={at} onPick={setAt} />
      {at && <ActionForm action={action} submit={t("Move to {day}, {time}", { day: dayLong(at, zone, t.lang), time: time(at, zone) })}><input type="hidden" name="start" value={at} />{staff && <input type="hidden" name="staff" value={who} />}</ActionForm>}
      <button type="button" className="linkish" onClick={() => setOpen(false)}>{staff ? t("Leave it where it is") : t("Keep the time I have")}</button>
    </div>
  );
}
