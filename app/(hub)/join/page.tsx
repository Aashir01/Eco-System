import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { join } from "@/app/actions/auth";
import { ActionForm } from "@/components/ui";
import { currentUser, safeNext } from "@/lib/auth";

export const metadata: Metadata = { title: "Create an account" };

export default async function Join({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (await currentUser()) redirect(next);
  return (
    <div className="wrap narrow">
      <h1>One account, every app</h1>
      <ActionForm action={join} submit="Create account">
        <input type="hidden" name="next" value={next} />
        <label className="field"><span>Name</span><input name="name" autoComplete="name" required maxLength={120} /></label>
        <label className="field"><span>Email</span><input name="email" type="email" autoComplete="email" required /></label>
        <label className="field"><span>Phone (optional)</span><input name="phone" type="tel" autoComplete="tel" maxLength={40} /></label>
        <label className="field"><span>Password, at least 8 characters</span><input name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
      </ActionForm>
      <p>Already have one? <Link href={`/signin?next=${encodeURIComponent(next)}`}>Sign in</Link></p>
    </div>
  );
}
