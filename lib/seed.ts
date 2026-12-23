import { mark } from "./i18n/core";
import { DateTime } from "luxon";
import { saveDocument } from "./assistant/passages";
import { APP_KEYS, type AppKey } from "./apps";
import type { Db, Query } from "./db";
import { hashPassword } from "./password";

/** Fictional businesses, people and reviews, so every screen has something on it. */
export const DEMO_PASSWORD = "kilter-demo";
export const DEMO_LOGINS = [
  { email: "customer@kilter.demo", label: mark("Customer"), next: "/account" },
  { email: "owner@kilter.demo", label: mark("Business owner"), next: "/desk" },
  { email: "admin@kilter.demo", label: mark("Platform admin"), next: "/admin" },
];

type Svc = [category: string, name: string, description: string, min: number, buffer: number, price: number, rhythm?: number];

const SERVICES: Record<AppKey, Svc[]> = {
  enamel: [
    ["checkup", "Check-up and X-rays", "A full look at teeth, gums and bite, with X-rays if you're due.", 30, 5, 65, 26],
    ["hygiene", "Clean and polish", "Scale, polish and advice on the bits you miss.", 40, 5, 80, 26],
    ["pain", "Toothache visit", "We find the cause and get you out of pain the same day.", 30, 10, 75],
    ["pain", "White filling", "Colour-matched filling, one visit.", 45, 10, 140],
    ["whitening", "Whitening in the chair", "One visit, usually several shades lighter.", 75, 10, 320, 104],
    ["braces", "Straightening consultation", "Scan, photos and a plan with a fixed price.", 40, 5, 50],
    ["implants", "Implant consultation", "3D scan and a frank talk about options.", 45, 5, 95],
    ["kids", "Child's check-up", "Gentle first visits, no rush.", 20, 5, 35, 26],
  ],
  rounds: [
    ["gp", "GP appointment", "Fifteen minutes with a doctor for anything new or ongoing.", 15, 5, 85],
    ["gp", "Full health check", "Bloods, blood pressure, heart trace and a written report.", 60, 10, 290, 52],
    ["skin", "Mole and skin check", "Head-to-toe check with a dermatoscope.", 30, 5, 190, 52],
    ["heart", "Heart consultation with ECG", "Consultation and heart trace, results on the day.", 45, 10, 260],
    ["bones", "Joint consultation", "Examination and imaging plan for a sore joint.", 30, 5, 210],
    ["ent", "Ear, nose and throat visit", "Hearing, sinus and throat problems.", 30, 5, 195],
    ["eyes", "Eye examination", "Sight test, eye pressure and retinal photo.", 30, 5, 70, 104],
    ["womens", "Women's health visit", "Time to talk through anything.", 30, 5, 180, 52],
    ["stomach", "Digestive health consultation", "For pain, reflux and changes that won't settle.", 30, 5, 215],
    ["child", "Paediatric appointment", "A children's doctor, and a waiting room with toys.", 20, 5, 120],
    ["nerves", "Headache clinic", "For migraines and headaches that keep coming back.", 45, 5, 240],
  ],
  mane: [
    ["cut", "Cut and finish", "Consultation, wash, cut and blow-dry.", 60, 5, 68, 8],
    ["cut", "Dry cut for curls", "Cut curl by curl, dry, then washed and set.", 90, 5, 95, 12],
    ["colour", "Root touch-up", "Matched to your existing colour.", 90, 10, 82, 6],
    ["colour", "Balayage", "Hand-painted lightness with toner and finish.", 180, 15, 210, 16],
    ["treatment", "Bond repair treatment", "For hair that's been through a lot of bleach.", 45, 5, 48, 8],
    ["styling", "Blow-dry", "Smooth, bouncy or straight.", 45, 5, 40],
    ["extensions", "Extensions consultation", "Colour match and a quote. No fitting on the day.", 30, 5, 0],
    ["nails", "Gel manicure", "Shape, cuticles and gel colour.", 50, 10, 42, 3],
    ["brows", "Brow shape and tint", "Mapped, threaded and tinted.", 30, 5, 28, 4],
    ["makeup", "Occasion make-up", "Weddings, parties and photographs.", 75, 10, 90],
  ],
  fade: [
    ["fade", "Skin fade", "Clippers to skin, scissors on top, line-up.", 45, 5, 32, 3],
    ["fade", "Fade and beard", "The skin fade plus a full beard shape.", 60, 5, 45, 3],
    ["scissor", "Scissor cut", "No clippers. Wash included.", 45, 5, 36, 5],
    ["beard", "Beard trim and line", "Trim, razor line, oil.", 25, 5, 20, 2],
    ["shave", "Hot towel shave", "Two towels, two passes, no hurry.", 40, 5, 34],
    ["kids", "Under 12s", "Booster seat and patience.", 30, 5, 20, 5],
  ],
  steep: [
    ["massage", "Deep tissue, 60 minutes", "Slow and firm, for stubborn knots.", 60, 15, 95, 6],
    ["massage", "Swedish, 90 minutes", "Long strokes, medium pressure, very quiet.", 90, 15, 125, 6],
    ["facial", "Reset facial", "Cleanse, steam, extraction and mask.", 60, 10, 88, 6],
    ["body", "Salt scrub and wrap", "Scrub, warm wrap, then oil.", 75, 15, 110],
    ["hammam", "Hammam ritual", "Steam, black soap and a proper scrub.", 60, 15, 90],
    ["couples", "Side by side, 60 minutes", "Two tables, two therapists, one room.", 60, 15, 190],
  ],
  limber: [
    ["back", "Back pain assessment", "Find the cause, start treatment, leave with a plan.", 45, 5, 78],
    ["neck", "Neck and posture session", "Hands-on treatment and desk advice.", 40, 5, 70],
    ["shoulder", "Shoulder assessment", "Range, strength and what to do next.", 45, 5, 78],
    ["hip", "Hip mobility session", "Assessment and hands-on work for stiff hips.", 45, 5, 78],
    ["knee", "Knee assessment", "Tests, taping if it helps, and a strength plan.", 45, 5, 78],
    ["ankle", "Foot and ankle session", "Sprains, plantar pain and Achilles trouble.", 40, 5, 72],
    ["sports", "Return-to-sport session", "Gym-based testing before you go back.", 60, 10, 92],
    ["postop", "After-surgery rehab", "Works to your surgeon's protocol.", 45, 5, 80, 1],
  ],
  unpack: [
    ["anxiety", "First session", "Fifty minutes to see whether we fit.", 50, 10, 80],
    ["anxiety", "Anxiety session", "Practical work on worry and panic.", 50, 10, 85, 1],
    ["mood", "Talking therapy", "Weekly or fortnightly, at your pace.", 50, 10, 85, 2],
    ["couples", "Couples session", "Both of you, one room, some ground rules.", 80, 10, 130, 2],
    ["grief", "Bereavement session", "No timetable for this one.", 50, 10, 85],
    ["work", "Burnout session", "For when the weekend no longer fixes it.", 50, 10, 90, 2],
    ["family", "Family session", "Up to five people.", 80, 10, 140],
    ["adhd", "ADHD coaching", "Systems that survive a bad week.", 50, 10, 88, 2],
  ],
  heel: [
    ["checkup", "Health check", "Nose to tail, weight and a chat about food.", 20, 5, 48, 52],
    ["vaccination", "Yearly boosters", "Vaccines plus a quick check.", 15, 5, 55, 52],
    ["unwell", "Not-well visit", "Off food, limping, scratching or just not right.", 25, 5, 58],
    ["teeth", "Dental check", "Look, score and a cleaning quote.", 20, 5, 42, 52],
    ["grooming", "Wash, dry and trim", "Nails and ears included.", 75, 10, 55, 8],
    ["exotic", "Small and scaly visit", "Rabbits, birds and reptiles, seen by someone who keeps them.", 30, 5, 65, 52],
  ],
};

const PK = { country: "Pakistan", timezone: "Asia/Karachi", currency: "PKR", rate: 40, step: 50 };
const CITIES = [
  { ...PK, city: "Lahore", phone: "+92 42 0000 0", streets: ["MM Alam Road", "Main Boulevard, Gulberg", "Ghalib Road", "Y Block, DHA Phase 3", "Model Town Link Road"] },
  { ...PK, city: "Karachi", phone: "+92 21 0000 0", streets: ["Khayaban-e-Shahbaz", "Zamzama Boulevard", "Tariq Road", "Sindhi Muslim Society", "Block 5, Clifton"] },
  { ...PK, city: "Islamabad", phone: "+92 51 0000 0", streets: ["F-7 Markaz", "Jinnah Avenue", "F-10 Markaz", "Kohsar Market", "G-11 Markaz"] },
  { city: "Dubai", country: "United Arab Emirates", timezone: "Asia/Dubai", currency: "AED", rate: 4.2, step: 5, phone: "+971 4 555 0", streets: ["Al Wasl Road", "Jumeirah Beach Road", "Al Khail Road", "Marina Walk", "Al Quoz 1st Street"] },
  { city: "London", country: "United Kingdom", timezone: "Europe/London", currency: "GBP", rate: 0.85, step: 5, phone: "+44 20 7946 0", streets: ["Lamb's Conduit Street", "Exmouth Market", "Bellenden Road", "Church Street", "Columbia Road"] },
];
const AREAS: Record<string, [area: string, lat: number, lng: number][]> = { // one per street above; the positions are rough
  Lahore: [["Gulberg", 31.516, 74.351], ["Gulberg", 31.522, 74.345], ["Gulberg", 31.51, 74.34], ["DHA", 31.477, 74.378], ["Model Town", 31.484, 74.326]],
  Karachi: [["DHA", 24.803, 67.053], ["Clifton", 24.815, 67.037], ["PECHS", 24.872, 67.06], ["SMCHS", 24.861, 67.052], ["Clifton", 24.823, 67.03]],
  Islamabad: [["F-7", 33.721, 73.057], ["Blue Area", 33.711, 73.062], ["F-10", 33.695, 73.013], ["F-6", 33.729, 73.077], ["G-11", 33.668, 72.998]],
  Dubai: [["Al Wasl", 25.196, 55.255], ["Jumeirah", 25.205, 55.24], ["Al Quoz", 25.146, 55.24], ["Dubai Marina", 25.08, 55.14], ["Al Quoz", 25.139, 55.226]],
  London: [["Bloomsbury", 51.522, -0.118], ["Clerkenwell", 51.526, -0.109], ["Peckham", 51.465, -0.073], ["Stoke Newington", 51.561, -0.079], ["Bethnal Green", 51.529, -0.069]],
};
const AUDIENCES: Record<string, string> = { "Maison Noor": "women", "Saffron Salon": "women", "Hammam Zayt": "women", "Slow Hands": "women", "North & Nape": "men", "Third Man Barbers": "men" };
const WALKINS: Record<string, number> = { "olive-and-oak-hair": 4, "half-past-barbers": 5, "fernhill-clinic": 3, "corner-chair": 2, "still-water-rooms": 0 }; // how many are waiting
const CITY_OF = [0, 0, 1, 2, 3, 4]; // each app's six places: two in Lahore, then one in each other city

const PLACES: Record<AppKey, [name: string, tagline: string][]> = {
  enamel: [["Bright Street Dental", "Straight talk, gentle hands"], ["Quarry & Pearl", "Cosmetic work that nobody can spot"], ["Molar Bear", "Family dentistry with a sense of humour"], ["Late Shift Dental", "Open late, because toothache is"], ["Mina Dental House", "Four chairs and good coffee"], ["Tin Sign Dentistry", "Implants and straightening"]],
  rounds: [["Fernhill Clinic", "Same-day GPs and visiting specialists"], ["The Hartley Rooms", "Heart, skin and digestive specialists"], ["Harbourline Medical", "Doctors who read your notes first"], ["Parkline Health", "General practice and women's health"], ["Creekside Medical", "Family doctors, seven days a week"], ["Second Opinion", "Bones, eyes, ears and nerves"]],
  mane: [["Olive & Oak Hair", "Lived-in colour, easy cuts"], ["Curl Department", "Curls, coils and nothing else"], ["Studio Halden", "Precision cutting, honest advice"], ["The Long Room", "Colour, extensions, big mirrors"], ["Saffron Salon", "Hair, nails and brows under one roof"], ["Maison Noor", "Bridal hair and make-up"]],
  fade: [["Half Past Barbers", "Four chairs, no attitude"], ["North & Nape", "Fades done slowly"], ["Corner Chair", "Walk out better"], ["Third Man Barbers", "Cuts, beards, cricket on the screen"], ["Kasr Barbers", "Hot towels, sharp lines"], ["The Early Chair", "Cuts before work"]],
  steep: [["Still Water Rooms", "Six rooms at the back of the garden"], ["Fold", "Massage without the whale music"], ["Tenth Floor Bathhouse", "Heat, salt, quiet"], ["Slow Hands", "Deep tissue specialists"], ["Hammam Zayt", "Black soap and marble"], ["Low Tide Spa", "Treatments by the river"]],
  limber: [["Range Physio", "Backs, necks and desk workers"], ["The Joint Clinic", "Knees and hips, before and after surgery"], ["Full Extension", "Sports rehab with a proper gym"], ["One to One Physio", "Hands-on treatment, one patient at a time"], ["Motion House", "Physio for runners and climbers"], ["Second Wind Physio", "After-surgery rehab"]],
  unpack: [["The Green Door", "Anxiety, grief and big changes"], ["Two Chairs Practice", "Couples and family work"], ["Quiet Hours", "Evening sessions in Urdu and English"], ["Lantern Counselling", "Low mood, burnout, ADHD"], ["Harbour Therapy", "English, Arabic and Urdu"], ["Open Window", "Therapy for people who move a lot"]],
  heel: [["Paw & Order", "Vets who sit on the floor"], ["Little Beasts", "Rabbits, birds and reptiles welcome"], ["Good Boy Veterinary", "Cats too, despite the name"], ["Tail End Grooming", "Washes, trims and nail clips"], ["Oasis Vets", "Open early to beat the heat"], ["The Pet Room", "Vaccines, teeth and travel papers"]],
};

const TITLES: Record<AppKey, string[]> = {
  enamel: ["Principal dentist", "Dentist", "Orthodontist"],
  rounds: ["Consultant", "General practitioner", "Specialist"],
  mane: ["Creative director", "Senior stylist", "Colourist"],
  fade: ["Owner and barber", "Senior barber", "Barber"],
  steep: ["Lead therapist", "Massage therapist", "Facialist"],
  limber: ["Lead physiotherapist", "Physiotherapist", "Sports physiotherapist"],
  unpack: ["Psychotherapist", "Counsellor", "Clinical psychologist"],
  heel: ["Head vet", "Vet", "Groomer"],
};

const PEOPLE = "Ayesha Rahman,Bilal Qureshi,Leila Haddad,Usman Sheikh,Maryam Javed,Sofia Marchetti,Danish Iqbal,Hina Baig,Daniel Reyes,Nadia Farouk,Kamran Aziz,Sadia Mirza,Omar Siddiqui,Grace Lin,Rabia Anwar,Yusuf Demir,Chloe Bennett,Asad Mehmood,Zainab Bello,Imran Butt,Anum Tariq,Fahad Nawaz,Mehwish Raza,Tom Whitlock".split(",");
const WOMEN = new Set("Ayesha Rahman,Leila Haddad,Maryam Javed,Sofia Marchetti,Hina Baig,Nadia Farouk,Sadia Mirza,Grace Lin,Rabia Anwar,Chloe Bennett,Zainab Bello,Anum Tariq,Mehwish Raza".split(","));
const CUSTOMERS = "Saad M.,Ben T.,Aisha K.,Hassan D.,Mei W.,Noor P.,Hannah S.,Tariq A.,Iqra B.,Waqas R.,Dina F.,Zoya L.".split(",");

const REVIEWS: Record<AppKey, string[]> = {
  enamel: ["Explained every step before doing it. First filling I haven't dreaded.", "I'd marked the sore tooth when I booked and they went straight to it.", "On time, clear price, no upselling.", "My six-year-old asked when we're going back.", "Good work, though the waiting room was busy."],
  rounds: ["Listened for ten minutes before saying a word. Rare.", "Had my results the same afternoon with a note in plain English.", "Booked at 8am, seen by 11.", "Careful and thorough. Ran about ten minutes late.", "Finally someone who read my history first."],
  mane: ["Showed the length I wanted when booking and got exactly that.", "The colour still looks good eight weeks on.", "She talked me out of a fringe and she was right.", "Lovely cut. The blow-dry was a little rushed.", "First person who knew what to do with my curls."],
  fade: ["Cleanest line-up I've had in years.", "In and out in 40 minutes. Sharp.", "He remembered my guard from last time.", "Good fade, music a bit loud.", "The hot towel alone is worth it."],
  steep: ["I fell asleep twice.", "Asked for firm and got firm. My shoulders work again.", "No small talk, which I'd asked for.", "Beautiful rooms. The showers could be warmer.", "Went back the week after."],
  limber: ["Two sessions and I'm running again.", "Gave me three exercises, not fifteen, so I actually did them.", "Found the real problem was my hip, not my knee.", "Thorough. Parking is tricky.", "Explained what my surgeon hadn't."],
  unpack: ["I felt heard in the first ten minutes.", "Practical, kind and never in a hurry.", "We argue better now. That's a compliment.", "Took two sessions to settle in, glad I stayed.", "A calm room and a calm person."],
  heel: ["She got down on the floor with our nervous greyhound.", "Told us what he didn't need as well as what he did.", "Our rabbit was seen by someone who actually knows rabbits.", "Quick, gentle and honest about the cost.", "The trim came out a bit shorter than I'd asked, but he looks happy."],
};

const DOCUMENTS: { on: string; title: string; open: boolean; body: string }[] = [
  { on: "bright-street-dental", title: "Late and missed visits", open: true, body: `Running late
Call us if you'll be late. We can hold your chair for 15 minutes. After that we may have to shorten the visit or find you another time.

Missed visits
The first missed visit is free. After two missed visits in a year we ask for a PKR 1,000 deposit before booking the next one. The deposit comes off your bill when you arrive.` },
  { on: "bright-street-dental", title: "Common questions", open: true, body: `Parking
There is free parking in the lane behind the building. The guard will wave you in.

Payment
We take cash, debit and credit cards, Easypaisa and JazzCash. We can split any treatment over PKR 30,000 into three monthly payments.

Children
We see children from age three. A parent has to stay in the room.` },
  { on: "bright-street-dental", title: "بچوں کے لیے ہدایات", open: true, body: `بچے کو آنے سے پہلے ہلکا کھانا کھلائیں۔ پہلی ملاقات میں ہم صرف دانت دیکھتے ہیں اور کوئی علاج نہیں کرتے۔ والدین میں سے ایک کا ساتھ ہونا ضروری ہے۔` },
  { on: "bright-street-dental", title: "Front desk notes", open: false, body: `Lab work
Crowns go to the lab on Tuesday and Friday and take six working days to come back. Don't book the fitting sooner than eight days after the first visit.

Discounts
Only the owner can give a discount. The usual family discount is 10% when three or more people come in the same month.` },
  { on: "olive-and-oak-hair", title: "Colour rules", open: true, body: `Patch test
Everyone having colour for the first time needs a patch test at least 48 hours before. It takes five minutes and is free.

Fixing a colour
If the colour isn't right, tell us within seven days and we'll adjust it for free.` },
];

function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 48271) % 2147483647) - 1) / 2147483646;
}

const slugify = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function insert(q: Query, table: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const cols = Object.keys(rows[0]).join(", ");
  await q(`insert into ${table} (${cols}) select ${cols} from jsonb_populate_recordset(null::${table}, $1::text::jsonb)`, [JSON.stringify(rows)]);
}

export async function seed(db: Db): Promise<boolean> {
  if ((await db.query("select 1 from users limit 1")).length) return false;
  const password_hash = await hashPassword(DEMO_PASSWORD);
  const rand = rng(20261);
  const id = () => crypto.randomUUID();
  const pick = <T>(a: T[]) => a[Math.floor(rand() * a.length)];
  let refs = 0;
  const ref = () => "K" + (100000 + refs++ * 7).toString(36).toUpperCase().padStart(5, "0");

  const mkUser = (email: string, name: string, role = "member") => ({ id: id(), email, name, phone: "+92 300 0000000", password_hash, role });
  const customer = mkUser("customer@kilter.demo", "Sana Malik");
  const owner = mkUser("owner@kilter.demo", PEOPLE[0]);
  const admin = mkUser("admin@kilter.demo", "Platform admin", "admin");
  const others = { ...mkUser("listings@kilter.demo", "Demo listings"), password_hash: await hashPassword(crypto.randomUUID()) };

  type R = Record<string, unknown>;
  const t: Record<"businesses" | "staff" | "services" | "staff_services" | "staff_hours" | "bookings" | "reviews" | "favourites" | "time_off", R[]> =
    { businesses: [], staff: [], services: [], staff_services: [], staff_hours: [], bookings: [], reviews: [], favourites: [], time_off: [] };

  const history: Partial<Record<AppKey, number>> = { enamel: 20, mane: 5, fade: 2, steep: 9, heel: 40, rounds: 30 };

  APP_KEYS.forEach((app, a) => {
    PLACES[app].forEach(([name, tagline], i) => {
      const c = CITIES[CITY_OF[i]];
      const [area, lat, lng] = AREAS[c.city][(a + i) % 5];
      const mine = i === 0; // the demo owner runs the first Lahore business in two of the apps
      const biz = {
        id: id(), app, slug: slugify(name), name, tagline,
        owner_id: mine && (app === "enamel" || app === "mane") ? owner.id : others.id,
        about: `${tagline}. We're on ${c.streets[(a + i) % 5]}, with parking outside, and we keep a few same-day times free for people who can't wait.`,
        city: c.city, country: c.country, address: `${12 + ((a * 17 + i * 31) % 180)} ${c.streets[(a + i) % 5]}`,
        timezone: c.timezone, currency: c.currency, phone: c.phone + String(100 + a * 10 + i),
        licence: "DEMO-" + (1000 + a * 100 + i), status: "live", plan: "team", auto_confirm: i % 3 !== 2,
        cancel_hours: [24, 12, 48][i % 3], lead_minutes: 60, is_demo: true,
        area, lat: lat + a * 0.002, lng: lng - a * 0.002, audience: AUDIENCES[name] ?? "everyone",
      };
      t.businesses.push(biz);

      const skip = mine ? -1 : Math.floor(rand() * SERVICES[app].length);
      const services = SERVICES[app].filter((_, n) => n !== skip).map(([category, sname, description, min, buffer, price, rhythm], n) => ({
        id: id(), business_id: biz.id, category, name: sname, description, duration_min: min, buffer_min: buffer,
        price_cents: Math.round((price * c.rate * (0.9 + rand() * 0.3)) / c.step) * c.step * 100, rhythm_weeks: rhythm ?? null, sort: n,
      }));
      t.services.push(...services);

      const team = [0, 1, 2].slice(0, mine ? 3 : 2 + (i % 2)).map((n) => ({
        id: id(), business_id: biz.id, name: PEOPLE[(a * 5 + i * 3 + n) % PEOPLE.length], title: TITLES[app][n],
        bio: ["Runs the place, still sees people every day.", "Known for being on time.", "Joined last year from a bigger team."][n], sort: n,
      })).map((s) => ({ ...s, gender: WOMEN.has(s.name) ? "woman" : "man" }));
      t.staff.push(...team);

      team.forEach((s, n) => {
        services.forEach((sv, k) => {
          if (n === 0 || (k + n) % 3 !== 0) t.staff_services.push({ staff_id: s.id, service_id: sv.id });
        });
        const start = [540, 600, 660][n];
        for (let d = 1; d <= 6; d++) {
          if (d === 6 && n === 2) continue;
          if ((d + n) % 7 === 3 && n) continue; // one day off
          if (d === 6) t.staff_hours.push({ id: id(), staff_id: s.id, weekday: d, start_min: 600, end_min: 900 });
          else t.staff_hours.push(
            { id: id(), staff_id: s.id, weekday: d, start_min: start, end_min: 780 },
            { id: id(), staff_id: s.id, weekday: d, start_min: 840, end_min: start + 540 },
          );
        }
      });

      const canDo = (staffId: string) => services.filter((s) => t.staff_services.some((x) => x.staff_id === staffId && x.service_id === s.id));
      const today = DateTime.now().setZone(c.timezone).startOf("day");
      const book = (staff: R, sv: (typeof services)[number], at: DateTime, status: string, who?: R, note = "") => {
        const b = {
          id: id(), ref: ref(), business_id: biz.id, service_id: sv.id, staff_id: staff.id, customer_id: who?.id ?? null,
          customer_name: who?.name ?? pick(CUSTOMERS), customer_email: who?.email ?? "", customer_phone: who?.phone ?? "",
          service_name: sv.name, starts_at: at.toISO(), ends_at: at.plus({ minutes: sv.duration_min }).toISO(),
          busy_until: at.plus({ minutes: sv.duration_min + sv.buffer_min }).toISO(), price_cents: sv.price_cents, currency: biz.currency,
          status, source: who ? "online" : "desk", note, created_at: DateTime.min(at.minus({ days: 6 }), DateTime.now()).toISO(),
        };
        t.bookings.push(b);
        return b;
      };

      // Reviewed visits, one per day per person, so nothing overlaps.
      const visits = 5 + Math.floor(rand() * 6);
      for (let v = 0; v < visits; v++) {
        const s = team[v % team.length];
        const b = book(s, pick(canDo(s.id)), today.minus({ days: 9 + v * 6 }).set({ hour: 11 }), "completed");
        t.reviews.push({
          id: id(), booking_id: b.id, business_id: biz.id, author: b.customer_name, rating: v % 5 === 3 ? 4 : v === 7 ? 3 : 5,
          body: REVIEWS[app][(v + i) % 5], reply: v === 1 ? "Thank you. See you next time." : "", created_at: b.ends_at,
        });
      }

      // The diaries: a full one for the demo owner, a few taken times everywhere else.
      for (const s of team) {
        for (let d = -1; d < (mine ? 6 : 4); d++) {
          const day = today.plus({ days: d });
          const hours = t.staff_hours.filter((h) => h.staff_id === s.id && h.weekday === day.weekday) as { start_min: number; end_min: number }[];
          for (const h of hours) {
            let min = h.start_min;
            for (;;) {
              const sv = pick(canDo(s.id));
              min += Math.floor(rand() * (mine ? 3 : 7)) * 15;
              if (min + sv.duration_min > h.end_min) break;
              const at = day.set({ hour: Math.floor(min / 60), minute: min % 60 });
              const past = at.plus({ minutes: sv.duration_min }) < DateTime.now();
              book(s, sv, at, past ? (rand() < 0.06 ? "no_show" : "completed") : mine && rand() < 0.15 ? "pending" : "confirmed");
              min = Math.ceil((min + sv.duration_min + sv.buffer_min) / 15) * 15;
            }
          }
        }
      }

      // The demo customer's own history, which is what the levels on the account page read.
      if (mine && history[app]) {
        const sv = services.find((s) => s.rhythm_weeks) ?? services[0];
        book(team[0], sv, today.minus({ weeks: history[app], days: 1 }).set({ hour: 19 }), "completed", customer);
        t.favourites.push({ user_id: customer.id, business_id: biz.id, created_at: new Date().toISOString() });
      }
      if (mine && (app === "enamel" || app === "limber")) {
        const at = today.plus({ days: app === "enamel" ? 8 : 10 }).set({ hour: 10 });
        const weekdayAt = at.weekday === 7 ? at.plus({ days: 1 }) : at;
        book(team[0], services[0], weekdayAt, "confirmed", customer, app === "enamel" ? "Tooth 26 (upper left): sensitive to cold" : "Lower back, worse after sitting");
      }
    });
  });

  // Something for the admin to approve.
  t.businesses.push({
    ...t.businesses[1], id: id(), slug: "new-leaf-dental", name: "New Leaf Dental", tagline: "New practice, waiting for approval",
    status: "pending", licence: "DEMO-9001", about: "Two dentists setting up on their own after ten years together.",
  });

  for (const b of t.businesses) { b.ask_public = DOCUMENTS.some((d) => d.on === b.slug); b.walkins = String(b.slug) in WALKINS; }
  // People already waiting when the demo opens. Nobody is being seen yet, so the desk has someone to call.
  const tokens = Object.entries(WALKINS).flatMap(([slug, n]) => {
    const b = t.businesses.find((x) => x.slug === slug)!;
    const services = t.services.filter((s) => s.business_id === b.id);
    return CUSTOMERS.slice(0, n).map((name, i) => ({
      id: id(), business_id: b.id, day: DateTime.now().setZone(b.timezone as string).toISODate(), number: i + 1, service_id: services[i % 3].id, women: false,
      name, phone: "", source: i % 2 ? "online" : "desk", state: "waiting", created_at: DateTime.now().minus({ minutes: (n - i) * 7 }).toISO(),
    }));
  });

  await db.tx(async (q) => {
    await insert(q, "users", [customer, owner, admin, others]);
    for (const [table, rows] of Object.entries(t)) await insert(q, table, rows);
    await insert(q, "tokens", tokens);
  });
  for (const d of DOCUMENTS) await saveDocument(db, { businessId: t.businesses.find((b) => b.slug === d.on)!.id as string, title: d.title, body: d.body, open: d.open });
  return true;
}
