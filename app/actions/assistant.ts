"use server";
import { revalidatePath } from "next/cache";
import { extractText, getDocumentProxy } from "unpdf";
import { MAX_CHARS, MAX_DOCUMENTS, saveDocument } from "@/lib/assistant/passages";
import { requireBusiness } from "@/lib/auth";
import { db, q } from "@/lib/db";
import { FormError, isUuid, text, type FormState } from "@/lib/form";
import { mark } from "@/lib/i18n/core";
import { guard } from "@/lib/guard";

async function read(file: File) {
  if (file.size > 5_000_000) throw new FormError("That file is over 5 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (String.fromCharCode(...bytes.subarray(0, 5)) === "%PDF-") {
    try {
      const pdf = await getDocumentProxy(bytes);
      if (pdf.numPages > 200) throw new FormError("That PDF has more than 200 pages. Upload the part you need.");
      return (await extractText(pdf)).text.map((p) => p.trim()).join("\n\n");
    } catch (e) {
      if (e instanceof FormError) throw e;
      throw new FormError("We couldn't read that PDF. If it has a password, take it off first.");
    }
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new FormError("We can read PDFs and plain text files. For a Word document, save it as a PDF first.");
  }
}

export async function saveDocumentForm(slug: string, id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug, "owner");
    if (id && !isUuid(id)) throw new FormError("That document is gone.");
    const file = fd.get("file");
    const upload = file instanceof File && file.size > 0 ? file : null;
    // Postgres can't store a zero byte, and some PDFs contain them.
    const body = (upload ? await read(upload) : text(fd, "body", "Text", { max: MAX_CHARS })).replaceAll("\0", "").trim();
    if (body.length < 3) throw upload ? new FormError("There's no text in that file. If it's a scan, type out the parts you need.") : new FormError("{label} is missing.", { label: mark("Text") });
    if (body.length > MAX_CHARS) throw new FormError("That's a very long document. Split it into parts of about 100 pages.");
    const title = text(fd, "title", "Title", { max: 120, required: !upload }) || upload!.name.replace(/\.\w+$/, "").slice(0, 120);
    if (!(await saveDocument(await db(), { businessId: biz.id, id, title, body, open: fd.get("open") === "on" }))) {
      throw id ? new FormError("That document is gone.") : new FormError("You can keep {n} documents. Delete one to add another.", { n: MAX_DOCUMENTS });
    }
    revalidatePath(`/desk/${slug}`, "layout");
    return { ok: mark("Saved. The assistant can use it now.") };
  });
}

export async function deleteDocument(slug: string, id: string): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug, "owner");
    if (isUuid(id)) await q("delete from documents where id = $1 and business_id = $2", [id, biz.id]);
    revalidatePath(`/desk/${slug}`, "layout");
    return { ok: mark("Deleted") };
  });
}

export async function setAskPublic(slug: string, on: boolean): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug, "owner");
    await q("update businesses set ask_public = $2 where id = $1", [biz.id, on === true]);
    revalidatePath(`/desk/${slug}`, "layout");
    return { ok: mark("Saved##form") };
  });
}
