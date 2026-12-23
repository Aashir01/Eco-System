"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { AppKey } from "@/lib/apps";
import type { View } from "@/lib/currency";
import { dayLong, duration, money, time } from "@/lib/format";
import type { FormState } from "@/lib/form";
import { intakeKey } from "./finders/shared";
import { Level } from "./level";
import { Charge, Price } from "./price";
import { SlotPicker } from "./slot-picker";
import { ActionForm } from "./ui";

export type FlowService = { id: string; name: string; description: string; category: string; duration_min: number; price_cents: number; staff: string[] };
type Props = {
  app: AppKey; view: View; biz: { slug: string; name: string; timezone: string; city: string; currency: string; auto_confirm: boolean; cancel_hours: number };
  services: FlowService[]; staff: { id: string; name: string; title: string; gender: string | null }[];
  start: { service?: string; staff?: string; at?: number; category?: string; date?: string };
  noteLabel: string; action: (prev: FormState, fd: FormData) => Promise<FormState>;
  me?: { name: string; phone: string } | null; desk?: boolean;
};

export function BookingFlow({ app, view, biz, services, staff, start, noteLabel, action, me, desk }: Props) {
  const inCategory = services.filter((s) => s.category === start.category);
  const [service, setService] = useState(services.find((s) => s.id === start.service)?.id ?? (inCategory.length === 1 ? inCategory[0].id : null));
  const [person, setPerson] = useState(start.staff === "women" || staff.some((s) => s.id === start.staff) ? start.staff! : "");
  const [at, setAt] = useState<number | null>(start.at || null);
  const [note, setNote] = useState("");

  useEffect(() => { if (!desk) setNote(sessionStorage.getItem(intakeKey(app)) ?? ""); }, [app, desk]);

  // Keep the choices in the address, so signing in halfway or refreshing loses nothing.
  const params = new URLSearchParams(Object.entries({ service: service ?? "", staff: person, at: at ? String(at) : "" }).filter(([, v]) => v));
  const here = desk ? `/desk/${biz.slug}/new` : `/${app}/${biz.slug}/book`;
  const back = `${here}?${params}`;
  useEffect(() => { window.history.replaceState(null, "", back); }, [back]);

  const sv = services.find((s) => s.id === service);
  const who = staff.find((s) => s.id === person);
  const women = (ids: string[]) => ids.filter((id) => staff.find((s) => s.id === id)?.gender === "woman").length;
  const team = sv ? staff.filter((s) => sv.staff.includes(s.id)) : [];
  const stepsDone = (sv ? 1 : 0) + (at ? 1 : 0);
  const sorted = start.category ? [...inCategory, ...services.filter((s) => s.category !== start.category)] : services;

  return (
    <div className="flow">
      <div className="flow-main">
        <section className="flow-step">
          <h2>What for?</h2>
          <div className="options">
            {sorted.map((s) => (
              <button key={s.id} type="button" className="option" aria-pressed={s.id === service} onClick={() => { setService(s.id); setAt(null); if (person && !(person === "women" ? women(s.staff) : s.staff.includes(person))) setPerson(""); }}>
                <span><b>{s.name}</b><small>{s.description}</small></span>
                <span className="option-end"><b><Price cents={s.price_cents} currency={biz.currency} view={view} /></b><small>{view.code !== biz.currency && s.price_cents > 0 && `${money(s.price_cents, biz.currency)}, `}{duration(s.duration_min)}</small></span>
              </button>
            ))}
          </div>
        </section>
        {sv && (
          <section className="flow-step">
            <h2>Who and when?</h2>
            <div className="people">
              <button type="button" className="chip" aria-pressed={!person} onClick={() => { setPerson(""); setAt(null); }}>Anyone</button>
              {women(sv.staff) > 0 && women(sv.staff) < team.length && <button type="button" className="chip" aria-pressed={person === "women"} onClick={() => { setPerson("women"); setAt(null); }}>Any woman</button>}
              {team.map((s) => <button key={s.id} type="button" className="chip" aria-pressed={person === s.id} onClick={() => { setPerson(s.id); setAt(null); }}>{s.name}</button>)}
            </div>
            <SlotPicker query={`service=${sv.id}${person === "women" ? "&women=1" : person ? `&staff=${person}` : ""}${desk ? "&desk=1" : ""}`} zone={biz.timezone} city={biz.city} value={at} onPick={setAt} startDate={start.date} />
          </section>
        )}
        {sv && at && (
          <section className="flow-step">
            <h2>{desk ? "Who's it for?" : "Last bit"}</h2>
            {!desk && !me ? (
              <div className="gate">
                <p>Sign in or make an account to hold this time. Your choices will still be here.</p>
                <p className="row"><Link className="btn" href={`/join?next=${encodeURIComponent(back)}`}>Create an account</Link><Link className="btn btn-quiet" href={`/signin?next=${encodeURIComponent(back)}`}>Sign in</Link></p>
              </div>
            ) : (
              <ActionForm action={action} submit={desk || biz.auto_confirm ? "Book it" : "Send request"}>
                <input type="hidden" name="service" value={sv.id} /><input type="hidden" name="staff" value={person} /><input type="hidden" name="start" value={at} /><input type="hidden" name="back" value={back} />
                {desk && <label className="field"><span>Customer name</span><input name="name" required maxLength={120} /></label>}
                <label className="field"><span>Phone{desk ? " (optional)" : ", in case they're running late"}</span><input name="phone" type="tel" autoComplete="tel" defaultValue={me?.phone} required={!desk} maxLength={40} /></label>
                <label className="field"><span>{noteLabel}</span><textarea name="note" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
              </ActionForm>
            )}
          </section>
        )}
      </div>
      <aside className="ticket" aria-live="polite">
        <Level value={[-0.95, -0.45, 0][stepsDone]} size="lg" />
        <h3>{biz.name}</h3>
        <dl>
          <div><dt>For</dt><dd>{sv?.name ?? "Pick a service"}</dd></div>
          <div><dt>With</dt><dd>{who?.name ?? (person === "women" ? "Any woman free" : "Anyone free")}</dd></div>
          <div><dt>When</dt><dd>{at ? <>{dayLong(at, biz.timezone)}<br />{time(at, biz.timezone)}</> : "Pick a time"}</dd></div>
          {sv && <div><dt>Pay there</dt><dd><Charge cents={sv.price_cents} currency={biz.currency} view={view} /></dd></div>}
        </dl>
        {!desk && <p className="soft small">{biz.auto_confirm ? "Confirmed straight away." : "They'll confirm by email."} {biz.cancel_hours ? `Free to change until ${biz.cancel_hours} hours before.` : "Free to change until it starts."}</p>}
      </aside>
    </div>
  );
}
