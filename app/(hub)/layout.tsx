import { Footer, Header, Theme } from "@/components/shell";

export default function Hub({ children }: { children: React.ReactNode }) {
  return <Theme><Header /><main id="main">{children}</main><Footer /></Theme>;
}
