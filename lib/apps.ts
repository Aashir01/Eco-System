import type { T } from "./i18n/core";

/**
 * Every app on the platform is one entry here. Adding a trade means adding an entry
 * (and, if it deserves one, its own finder in components/finders).
 */
export type AppKey = "enamel" | "rounds" | "mane" | "fade" | "steep" | "limber" | "unpack" | "heel";

export type Palette = {
  bg: string; surface: string; ink: string; soft: string; line: string;
  accent: string; onAccent: string; field: string; onField: string; spark: string;
};

export type AppConfig = {
  key: AppKey;
  name: string;
  trade: string; // "Dentists"
  pro: string; // one professional
  place: string; // one business
  places: string;
  headline: string;
  lede: string;
  forPros: string;
  categories: { key: string; label: string }[];
  licence: string | null; // label of the licence field; null when the trade needs none
  urgent?: string;
  noteLabel: string;
  font: string;
  dark?: boolean;
  colors: Palette;
};

const cat = (o: Record<string, string>) => Object.entries(o).map(([key, label]) => ({ key, label }));

export const APPS: Record<AppKey, AppConfig> = {
  enamel: {
    key: "enamel", name: "Enamel", trade: "Dentists", pro: "dentist", place: "practice", places: "dental practices",
    headline: "Point at the tooth. We'll find the dentist.",
    lede: "Tap where it bothers you. Your dentist sees the same chart before you sit down.",
    forPros: "Patients arrive with the tooth already marked on the chart.",
    categories: cat({ checkup: "Check-up", hygiene: "Clean and polish", pain: "Pain and repair", whitening: "Whitening", braces: "Straightening", implants: "Implants", kids: "Children" }),
    licence: "Dental licence number",
    urgent: "Swelling that makes it hard to breathe or swallow, or bleeding that won't stop, needs an emergency department now.",
    noteLabel: "Anything the dentist should know",
    font: "'Gabarito Variable'",
    colors: { bg: "#ffffff", surface: "#eff3fc", ink: "#0b1b4d", soft: "#4a5680", line: "#d0d8ee", accent: "#1238b5", onAccent: "#ffffff", field: "#1238b5", onField: "#ffffff", spark: "#ff5a45" },
  },
  rounds: {
    key: "rounds", name: "Rounds", trade: "Doctors and specialists", pro: "doctor", place: "clinic", places: "clinics",
    headline: "Not sure which doctor? Start with the body.",
    lede: "Pick the area and see the specialists who look after it, with times you can book now.",
    forPros: "Referrals arrive sorted by specialty, with the patient's own words attached.",
    categories: cat({ gp: "General practice", skin: "Skin", heart: "Heart", bones: "Bones and joints", ent: "Ear, nose and throat", eyes: "Eyes", womens: "Women's health", stomach: "Digestion", child: "Children", nerves: "Brain and nerves" }),
    licence: "Medical licence number",
    urgent: "Chest pain, trouble breathing, or sudden weakness or numbness on one side: call your local emergency number, don't book.",
    noteLabel: "What you'd like to talk about",
    font: "'Literata Variable'",
    colors: { bg: "#f8fbf7", surface: "#e5f0e8", ink: "#0e2a20", soft: "#466054", line: "#cbdcd1", accent: "#14614a", onAccent: "#ffffff", field: "#b6dcc8", onField: "#0e2a20", spark: "#d8432b" },
  },
  mane: {
    key: "mane", name: "Mane", trade: "Hair and beauty salons", pro: "stylist", place: "salon", places: "salons",
    headline: "Book the hair you have in mind",
    lede: "Set the length and the shade. Your stylist gets the picture before you walk in.",
    forPros: "Clients show you length and shade up front, so you block the right amount of time.",
    categories: cat({ cut: "Cut", colour: "Colour", treatment: "Treatment", styling: "Blow-dry and styling", extensions: "Extensions", nails: "Nails", brows: "Brows and lashes", makeup: "Make-up" }),
    licence: null,
    noteLabel: "Notes for your stylist (allergies, last colour, photos you like)",
    font: "'Bodoni Moda Variable'",
    colors: { bg: "#fffafb", surface: "#f9e6eb", ink: "#2b0b16", soft: "#775060", line: "#ecd0d8", accent: "#7a1431", onAccent: "#ffffff", field: "#7a1431", onField: "#ffeaef", spark: "#f49fb3" },
  },
  fade: {
    key: "fade", name: "Fade", trade: "Barbers", pro: "barber", place: "shop", places: "barbershops",
    headline: "Low, mid or high?",
    lede: "Set the fade and the guard once. Any barber on here can read it.",
    forPros: "The fade and the guard are on the ticket before they're in the chair.",
    categories: cat({ fade: "Skin fade", scissor: "Scissor cut", beard: "Beard", shave: "Hot towel shave", kids: "Kids" }),
    licence: null,
    noteLabel: "Notes for your barber",
    font: "'Big Shoulders Variable'",
    dark: true,
    colors: { bg: "#1b1f23", surface: "#262b31", ink: "#f1f4f5", soft: "#a9b3ba", line: "#3d464e", accent: "#5cc8e6", onAccent: "#06222b", field: "#5cc8e6", onField: "#06222b", spark: "#e5484d" },
  },
  steep: {
    key: "steep", name: "Steep", trade: "Spas and massage", pro: "therapist", place: "spa", places: "spas",
    headline: "An hour where nobody needs you",
    lede: "Say where you hold the tension and how firm you like it, then pick a time to disappear.",
    forPros: "Pressure and focus areas come with the booking, so the hour starts on the table.",
    categories: cat({ massage: "Massage", facial: "Facial", body: "Body treatment", hammam: "Hammam", couples: "For two" }),
    licence: null,
    noteLabel: "Injuries, allergies or pregnancy we should plan around",
    font: "'Marcellus'",
    colors: { bg: "#f7f8ef", surface: "#e8ecd6", ink: "#232b17", soft: "#58623f", line: "#d2d8b9", accent: "#4f6016", onAccent: "#ffffff", field: "#c9d69a", onField: "#232b17", spark: "#b5701a" },
  },
  limber: {
    key: "limber", name: "Limber", trade: "Physiotherapists", pro: "physio", place: "clinic", places: "physio clinics",
    headline: "Bend like you used to",
    lede: "Mark the joint that's giving you trouble and see who treats it, and how soon.",
    forPros: "Fill the gaps between long treatment plans with people who need you this week.",
    categories: cat({ back: "Back", neck: "Neck", shoulder: "Shoulder", hip: "Hip", knee: "Knee", ankle: "Foot and ankle", sports: "Sports injury", postop: "After surgery" }),
    licence: "Physiotherapy licence number",
    urgent: "Back pain with numbness between the legs, or new trouble passing urine, needs an emergency department now.",
    noteLabel: "How it started, and what makes it worse",
    font: "'Anybody Variable'",
    colors: { bg: "#ffffff", surface: "#fff0e6", ink: "#2a1206", soft: "#785542", line: "#f3d6c4", accent: "#b83c06", onAccent: "#ffffff", field: "#ff7a2f", onField: "#2a1206", spark: "#0f6a78" },
  },
  unpack: {
    key: "unpack", name: "Unpack", trade: "Therapists and counsellors", pro: "therapist", place: "practice", places: "therapy practices",
    headline: "Say it to someone trained to listen",
    lede: "Pick up whatever feels heaviest. Only the therapist you book will see it.",
    forPros: "A quiet diary, private notes and first sessions from people who chose you.",
    categories: cat({ anxiety: "Anxiety", mood: "Low mood", couples: "Couples", grief: "Grief", work: "Work and burnout", family: "Family", adhd: "ADHD" }),
    licence: "Registration or licence number",
    urgent: "If you might hurt yourself or someone else, call your local emergency number now. Booking can wait.",
    noteLabel: "Anything you'd like them to know first (optional)",
    font: "'Young Serif'",
    colors: { bg: "#fbfaff", surface: "#ece8fa", ink: "#231b42", soft: "#5d5580", line: "#d8d1f0", accent: "#5540ae", onAccent: "#ffffff", field: "#d3c9f8", onField: "#231b42", spark: "#e8743b" },
  },
  heel: {
    key: "heel", name: "Heel", trade: "Vets and groomers", pro: "vet", place: "clinic", places: "vets and groomers",
    headline: "Good vets for good animals",
    lede: "Tell us who's coming in. We'll show the people who see that kind of animal.",
    forPros: "Name, species and reason are on the booking, so you prep the right room.",
    categories: cat({ checkup: "Check-up", vaccination: "Vaccination", unwell: "Not well", teeth: "Teeth", grooming: "Grooming", exotic: "Birds, rabbits and reptiles" }),
    licence: "Veterinary licence number",
    urgent: "Collapse, trouble breathing, or something poisonous eaten: phone the nearest emergency vet instead of booking.",
    noteLabel: "What's going on",
    font: "'Bagel Fat One'",
    colors: { bg: "#fffdf5", surface: "#fff2c2", ink: "#2b2107", soft: "#6b5c2c", line: "#efdf9f", accent: "#2b2107", onAccent: "#ffdf5c", field: "#ffcb1f", onField: "#2b2107", spark: "#2f8f4e" },
  },
};

export const KILTER: Palette = {
  bg: "#f2f3f0", surface: "#ffffff", ink: "#15181a", soft: "#596064", line: "#d6d9d3",
  accent: "#15181a", onAccent: "#ffffff", field: "#c9e24a", onField: "#15181a", spark: "#c9e24a",
};

/** The same app with its words in the reader's language. The name stays as it is. */
export function localApp(app: AppKey, t: T): AppConfig {
  const a = APPS[app];
  return {
    ...a, trade: t(a.trade), pro: t(a.pro), place: t(a.place), places: t(a.places), headline: t(a.headline), lede: t(a.lede), forPros: t(a.forPros), noteLabel: t(a.noteLabel),
    licence: a.licence && t(a.licence), urgent: a.urgent && t(a.urgent), categories: a.categories.map((c) => ({ ...c, label: t(c.label) })),
  };
}

export const APP_KEYS = Object.keys(APPS) as AppKey[];
export const isApp = (k: unknown): k is AppKey => typeof k === "string" && Object.hasOwn(APPS, k);
export const categoryLabel = (app: AppKey, key: string) =>
  APPS[app].categories.find((c) => c.key === key)?.label ?? key;

export function cssVars(p: Palette, font?: string) {
  return {
    "--bg": p.bg, "--surface": p.surface, "--ink": p.ink, "--soft": p.soft, "--line": p.line,
    "--accent": p.accent, "--on-accent": p.onAccent, "--field": p.field, "--on-field": p.onField, "--spark": p.spark,
    ...(font ? { "--display": font } : {}),
  } as React.CSSProperties;
}

/**
 * Monthly prices are examples in whole rupees and dollars. Change them before you sell. Other currencies are converted
 * from the dollar price; add a currency here to set its own. `seats` is enforced when a team grows.
 * `asks` is how many assistant questions a month the plan pays for. Each one costs you real money, so check it against the price.
 */
export const PLANS = {
  solo: { name: "Solo", prices: { PKR: 0, USD: 0 }, seats: 1, asks: 10, blurb: "One person, one calendar" },
  team: { name: "Team", prices: { PKR: 4500, USD: 29 }, seats: 8, asks: 200, blurb: "Up to eight calendars" },
  house: { name: "House", prices: { PKR: 12000, USD: 79 }, seats: 100, asks: 600, blurb: "Bigger teams, up to 100" },
} as const;
export type PlanKey = keyof typeof PLANS;
export const isPlan = (k: unknown): k is PlanKey => typeof k === "string" && Object.hasOwn(PLANS, k);
