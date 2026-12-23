import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signin } from "@/app/actions/auth";
import { ActionForm, Prefill } from "@/components/ui";
import { currentUser, safeNext } from "@/lib/auth";
import { one } from "@/lib/db";
import { DEMO_LOGINS, DEMO_PASSWORD } from "@/lib/seed";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignIn({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (await currentUser()) redirect(next);
  const demo = !process.env.DATABASE_URL && !!(await one("select 1 from users where email = $1", [DEMO_LOGINS[0].email]));
  return (
    <div className="wrap narrow">
      <h1>Sign in</h1>
      {demo && <div className="demo-box"><p>This copy runs on demo data. Fill in a login:</p><p className="row">{DEMO_LOGINS.map((d) => <Prefill key={d.email} email={d.email} password={DEMO_PASSWORD} label={d.label} />)}</p></div>}
      <ActionForm action={signin} submit="Sign in">
        <input type="hidden" name="next" value={next} />
        <label className="field"><span>Email</span><input id="email" name="email" type="email" autoComplete="email" required /></label>
        <label className="field"><span>Password</span><input id="password" name="password" type="password" autoComplete="current-password" required /></label>
      </ActionForm>
      <p>New here? <Link href={`/join?next=${encodeURIComponent(next)}`}>Create an account</Link>. <Link href="/forgot">Forgot your password?</Link></p>
    </div>
  );
}
