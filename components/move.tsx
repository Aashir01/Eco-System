"use client";
import { useState } from "react";
import type { FormState } from "@/lib/form";
import { dayLong, time } from "@/lib/format";
import { SlotPicker } from "./slot-picker";
import { ActionForm } from "./ui";

export function MoveBooking({ refCode, service, zone, city, action }: { refCode: string; service: string; zone: string; city: string; action: (p: FormState, fd: FormData) => Promise<FormState> }) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState<number | null>(null);
  if (!open) return <button type="button" className="btn" onClick={() => setOpen(true)}>Move it</button>;
  return (
    <div className="mover">
      <SlotPicker query={`service=${service}&move=${refCode}`} zone={zone} city={city} value={at} onPick={setAt} />
      {at && <ActionForm action={action} submit={`Move to ${dayLong(at, zone)}, ${time(at, zone)}`}><input type="hidden" name="start" value={at} /></ActionForm>}
      <button type="button" className="linkish" onClick={() => setOpen(false)}>Keep the time I have</button>
    </div>
  );
}
