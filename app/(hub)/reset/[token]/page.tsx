import type { Metadata } from "next";
import { reset } from "@/app/actions/auth";
import { ActionForm } from "@/components/ui";

export const metadata: Metadata = { title: "New password", referrer: "no-referrer", robots: { index: false } };

export default async function Reset({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <div className="wrap narrow">
      <h1>Choose a new password</h1>
      <p>This signs you out everywhere else.</p>
      <ActionForm action={reset.bind(null, token)} submit="Save password"><label className="field"><span>New password, at least 8 characters</span><input name="password" type="password" autoComplete="new-password" minLength={8} required /></label></ActionForm>
    </div>
  );
}
