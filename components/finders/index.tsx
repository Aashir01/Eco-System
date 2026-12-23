import type { AppKey } from "@/lib/apps";
import { BodyFinder } from "./body";
import { FadeFinder } from "./fade";
import { HairFinder } from "./hair";
import { PetFinder } from "./pet";
import { ToothFinder } from "./tooth";
import { TopicFinder } from "./topics";

export function Finder({ app }: { app: AppKey }) {
  switch (app) {
    case "enamel": return <ToothFinder />;
    case "mane": return <HairFinder />;
    case "fade": return <FadeFinder />;
    case "unpack": return <TopicFinder />;
    case "heel": return <PetFinder />;
    default: return <BodyFinder app={app} />;
  }
}
