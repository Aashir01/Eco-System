import Link from "next/link";
import { Header, Theme } from "@/components/shell";
import { Level } from "@/components/level";

export default function NotFound() {
  return (
    <Theme>
      <Header />
      <main id="main" className="wrap narrow lost"><Level value={-1} size="lg" /><h1>Off kilter</h1><p>That page isn't here, or it isn't yours to see.</p><p><Link className="btn" href="/">Back to all the apps</Link></p></main>
    </Theme>
  );
}
