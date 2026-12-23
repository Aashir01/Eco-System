"use client";
import { useRef, useState, useTransition } from "react";
import { addPhoto } from "@/app/actions/desk";
import type { FormState } from "@/lib/form";
import { Said } from "./ui";
import { useT } from "./i18n";

/** Phones take photos far bigger than a page needs. Shrinking them here saves the owner's data. */
async function shrink(file: File) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob | null>((done) => c.toBlob(done, "image/jpeg", 0.88));
  if (!blob) throw new Error("empty");
  return new File([blob], file.name, { type: "image/jpeg" });
}

export function PhotoUpload({ slug, room }: { slug: string; room: number }) {
  const t = useT();
  const [state, setState] = useState<FormState>(null);
  const [busy, go] = useTransition();
  const [left, setLeft] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const send = (files: File[]) => go(async () => {
    let last: FormState = null;
    for (const [i, f] of files.slice(0, room).entries()) {
      setLeft(Math.min(files.length, room) - i);
      const small = await shrink(f).catch(() => null);
      if (!small) { last = { error: t("We couldn't read {file}. Use a JPEG or PNG.", { file: f.name }) }; break; }
      const fd = new FormData();
      fd.set("photo", small);
      last = await addPhoto(slug, fd);
      if (last?.error) break;
    }
    if (!last?.error && files.length > room) last = { ok: t("Added {n}. That's all the space you have.", { n: room }) };
    setState(last);
    if (input.current) input.current.value = "";
  });
  return (
    <div className="form">
      <label className="field"><span>{t("Add photos")}</span><input ref={input} type="file" accept="image/*" multiple disabled={busy} onChange={(e) => send([...(e.target.files ?? [])])} /></label>
      {busy ? <p role="status">{t("Uploading, {n} to go…", { n: left })}</p> : <Said state={state} />}
    </div>
  );
}

/** The map position, typed in or taken from the phone while standing in the shop. */
export function PositionField({ lat, lng }: { lat: number | null; lng: number | null }) {
  const t = useT();
  const [at, setAt] = useState({ lat: lat === null ? "" : String(+lat.toFixed(5)), lng: lng === null ? "" : String(+lng.toFixed(5)) });
  const [said, setSaid] = useState<FormState>(null);
  const here = () => {
    setSaid({ ok: t("Asking your device…") });
    navigator.geolocation.getCurrentPosition(
      (p) => { setAt({ lat: p.coords.latitude.toFixed(5), lng: p.coords.longitude.toFixed(5) }); setSaid({ ok: t("Got it. Save to keep it.") }); },
      () => setSaid({ error: t("Your device didn't share its position. Type the two numbers instead.") }), { timeout: 15_000 });
  };
  return (
    <fieldset>
      <legend>{t("Position on the map (lets people nearby find you)")}</legend>
      <div className="trio">
        <label className="field"><span>{t("Latitude")}</span><input name="lat" inputMode="decimal" value={at.lat} onChange={(e) => setAt({ ...at, lat: e.target.value })} /></label>
        <label className="field"><span>{t("Longitude")}</span><input name="lng" inputMode="decimal" value={at.lng} onChange={(e) => setAt({ ...at, lng: e.target.value })} /></label>
        <p className="field"><button type="button" className="btn btn-quiet" onClick={here}>{t("I'm there now")}</button></p>
      </div>
      <Said state={said} />
    </fieldset>
  );
}
