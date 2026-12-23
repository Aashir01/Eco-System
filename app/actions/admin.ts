"use server";
import { revalidatePath } from "next/cache";
import { isPlan } from "@/lib/apps";
import { requireAdmin } from "@/lib/auth";
import { one, q } from "@/lib/db";
import { isUuid } from "@/lib/form";
import { baseUrl, mail } from "@/lib/mail";

export async function setListing(id: string, status: "live" | "suspended") {
  await requireAdmin();
  if (!isUuid(id) || !["live", "suspended"].includes(status)) return;
  const row = await one<{ name: string; slug: string; email: string }>(
    "update businesses b set status = $2 from users u where b.id = $1 and u.id = b.owner_id and b.status <> $2 returning b.name, b.slug, u.email",
    [id, status],
  );
  if (row) {
    const live = status === "live";
    await mail(row.email, live ? `${row.name} is live on Kilter` : `${row.name} has been taken down`,
      live ? `People can find and book you now.\n\n${baseUrl()}/desk/${row.slug}` : "Your listing is hidden and can't take new bookings. Reply to this email if you think that's a mistake.");
  }
  revalidatePath("/admin");
}

export async function setPlan(id: string, fd: FormData) {
  await requireAdmin();
  const plan = fd.get("plan");
  if (isUuid(id) && isPlan(plan)) await q("update businesses set plan = $2 where id = $1", [id, plan]);
  revalidatePath("/admin");
}
