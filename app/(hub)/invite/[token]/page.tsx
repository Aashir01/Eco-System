import type { Metadata } from "next";
import { acceptInvite } from "@/app/actions/desk";
import { EmptyNote } from "@/components/cards";
import { ActionForm } from "@/components/ui";
import { requireUser, sha } from "@/lib/auth";
import { one } from "@/lib/db";
import { titled, getT } from "@/lib/i18n/server";

export const generateMetadata = titled("Invitation", { referrer: "no-referrer", robots: { index: false } });

export default async function Invite({ params }: { params: Promise<{ token: string }> }) {
  const t = await getT();
  const { token } = await params;
  const user = await requireUser(`/invite/${token}`);
  const inv = await one<{ name: string }>(
    "select b.name from invites i join businesses b on b.id = i.business_id where i.token_hash = $1 and i.expires_at > now() and i.email = lower($2)", [sha(token), user.email]);
  return (
    <div className="wrap narrow">
      {inv ? (
        <><h1>{t("Join the desk at {name}", { name: inv.name })}</h1><p>{t("You'll see the diary and take, move and cancel bookings. Prices, reports and settings stay with the owner.")}</p>
          <ActionForm action={acceptInvite.bind(null, token)} submit={t("Join")} /></>
      ) : <EmptyNote title={t("This invitation doesn't work")}><p>{t("It may have run out, or it was sent to a different address. You're signed in as {email}. Ask them to send a new one.", { email: user.email })}</p></EmptyNote>}
    </div>
  );
}
