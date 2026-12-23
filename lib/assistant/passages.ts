import type { Db } from "../db";

export const MAX_DOCUMENTS = 40;
export const MAX_CHARS = 200_000;

/** Splits a document into passages of a few hundred characters, keeping paragraphs whole and each heading with what follows it. */
export function split(body: string, size = 900): string[] {
  const parts = body.replace(/\r\n?/g, "\n").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
    .flatMap((p) => (p.length <= size ? [p] : pieces(p, size)));
  const out: string[] = [];
  let cur = "";
  let heading = "";
  for (const p of parts) {
    const isHeading = p.length < 80 && !p.includes("\n") && !/[.!?۔:,;]$/.test(p);
    if (cur && (isHeading || cur.length + p.length > size)) {
      if (cur !== heading) out.push(cur);
      cur = isHeading ? "" : heading;
    }
    if (isHeading) heading = p;
    cur = cur ? `${cur}\n${p}` : p;
  }
  if (cur) out.push(cur);
  return out;
}

function pieces(p: string, size: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const s of p.match(/[^.!?۔\n]+[.!?۔\n]*\s*/g) ?? [p]) {
    for (let rest = s; rest; rest = rest.slice(size)) {
      const bit = rest.slice(0, size);
      if (cur && cur.length + bit.length > size) { out.push(cur.trim()); cur = ""; }
      cur += bit;
    }
  }
  return [...out, cur.trim()].filter(Boolean);
}

export async function saveDocument(db: Db, o: { businessId: string; id?: string | null; title: string; body: string; open: boolean }): Promise<string | null> {
  return db.tx(async (t) => {
    const [doc] = o.id
      ? await t<{ id: string }>("update documents set title = $3, body = $4, public = $5, updated_at = now() where id = $1 and business_id = $2 returning id", [o.id, o.businessId, o.title, o.body, o.open])
      : await t<{ id: string }>(`insert into documents (business_id, title, body, public) select $1, $2, $3, $4 where (select count(*) from documents where business_id = $1) < ${MAX_DOCUMENTS} returning id`, [o.businessId, o.title, o.body, o.open]);
    if (!doc) return null;
    await t("delete from passages where document_id = $1", [doc.id]);
    await t(
      `insert into passages (document_id, business_id, n, text, words)
       select $1, $2, n, text, to_tsvector('english', $3 || ' ' || text) from jsonb_array_elements_text($4::text::jsonb) with ordinality as p(text, n)`,
      [doc.id, o.businessId, o.title, JSON.stringify(split(o.body))]);
    return doc.id;
  });
}

export type Found = { document_id: string; title: string; text: string };

/**
 * The passages that best match, for one business only. Two signals are added up: Postgres full-text rank, which knows
 * that "refunds" and "refund" are the same word, and how closely each word matches letter by letter, which copes with typos
 * and with Urdu. The model picks the words and searches again when the first try misses.
 */
export async function searchPassages(db: Db, businessId: string, query: string, onlyPublic: boolean, limit = 6): Promise<Found[]> {
  const terms = [...new Set(query.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter((t) => t.length > 2))].slice(0, 12);
  if (!terms.length) return [];
  return db.query<Found>(
    `with ask as (select replace(plainto_tsquery('english', $2)::text, '&', '|')::tsquery as words),
     hits as (
       select p.document_id, d.title, p.text, p.n, 4 * ts_rank_cd(p.words, ask.words) + (
         select sum(case when strpos(lower(d.title || ' ' || p.text), t) > 0 then 1
                         when word_similarity(t, d.title || ' ' || p.text) >= 0.5 then word_similarity(t, d.title || ' ' || p.text) else 0 end)
         from unnest($3::text[]) t) / cardinality($3::text[]) as score
       from passages p join documents d on d.id = p.document_id cross join ask
       where p.business_id = $1 and (not $4::boolean or d.public))
     select document_id, title, text from hits where score > 0.15 order by score desc, title, n limit $5`,
    [businessId, terms.join(" "), terms, onlyPublic, limit]);
}
