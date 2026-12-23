import type { Metadata } from "next";
import { forgot } from "@/app/actions/auth";
import { ActionForm } from "@/components/ui";

export const metadata: Metadata = { title: "Forgot password" };

export default function Forgot() {
  return (
    <div className="wrap narrow">
      <h1>Forgot your password?</h1>
      <ActionForm action={forgot} submit="Email me a link"><label className="field"><span>Email</span><input name="email" type="email" autoComplete="email" required /></label></ActionForm>
    </div>
  );
}
