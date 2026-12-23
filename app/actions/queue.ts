"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { clientIp, currentUser, requireBusiness, tooMany } from "@/lib/auth";
import { one, q } from "@/lib/db";
import { FormError, isUuid, pickedStaff, text, type FormState } from "@/lib/form";
import { guard } from "@/lib/guard";
import { mark, msg, type Msg } from "@/lib/i18n/core";
import { callNext, finish, setPaused, setToken, takeToken, tokenById } from "@/lib/queue";
import type { Business } from "@/lib/types";

const done = (slug: string, ok: string | Msg) => {
  revalidatePath(`/desk/${slug}`, "layout");
  return { ok };
};

/** From someone's own phone, with or without an account. */
export async function joinQueue(bizId: string, _: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const biz = isUuid(bizId) && (await one<Business>("select * from businesses where id = $1", [bizId]));
    if (!biz) throw new FormError("They don't take walk-ins.");
    const name = text(fd, "name", "Your name", { max: 80 });
    const phone = text(fd, "phone", "Phone number", { max: 40 });
    if (phone.replace(/\D/g, "").length < 7) throw new FormError("That phone number looks too short.");
    // One phone network can put many people behind one address, so this only stops a flood.
    if (await tooMany(`token:${biz.id}:${await clientIp()}`, 15, 60)) throw new FormError("Too many tokens from this connection. Ask at the desk instead.");
    const token = await takeToken(biz, { serviceId: fd.get("service"), ...pickedStaff(fd), name, phone, customerId: (await currentUser())?.id ?? null, source: "online" });
    redirect(`/token/${token.id}`);
  });
}

/** Whoever has the link to a token holds it, so no sign-in here. */
export async function leaveQueue(id: string): Promise<FormState> {
  return guard(async () => {
    const token = await tokenById(id);
    if (!token || token.state !== "waiting") throw new FormError("The queue has moved on. Look again.");
    await setToken(token.business_id, id, "left");
    revalidatePath(`/token/${id}`);
    return { ok: mark("You've left the queue.") };
  });
}

export async function addWalkin(slug: string, _: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug);
    const token = await takeToken(biz, { serviceId: fd.get("service"), ...pickedStaff(fd), name: text(fd, "name", "Customer name", { max: 80 }), phone: text(fd, "phone", "Phone", { max: 40, required: false }), customerId: null, source: "desk" });
    return done(slug, msg("Token {n} is theirs.", { n: token.number }));
  });
}

export async function callToken(slug: string, staffId: string, tokenId?: string): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug);
    await callNext(biz, staffId, tokenId);
    return done(slug, mark("Called."));
  });
}

export async function finishToken(slug: string, id: string, andNext: boolean): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug);
    await finish(biz, id, andNext);
    return done(slug, mark("Done"));
  });
}

export async function moveToken(slug: string, id: string, to: "missed" | "waiting" | "left"): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug);
    if (!["missed", "waiting", "left"].includes(to)) throw new FormError("The queue has moved on. Look again.");
    await setToken(biz.id, id, to);
    return done(slug, mark("Saved##form"));
  });
}

export async function pauseQueue(slug: string, on: boolean): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug);
    await setPaused(biz, on === true);
    return done(slug, mark("Saved##form"));
  });
}

export async function startWalkins(slug: string): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug, "owner");
    await q("update businesses set walkins = true where id = $1", [biz.id]);
    return done(slug, mark("Saved##form"));
  });
}
