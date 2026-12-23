import { addTimeOff, inviteMember, removeMember, removeTimeOff, saveStaff } from "@/app/actions/desk";
import { ActButton, ActionForm } from "@/components/ui";
import { isPlan, PLANS } from "@/lib/apps";
import { requireBusiness } from "@/lib/auth";
import { q } from "@/lib/db";
import { clock, dayShort, plural, WEEKDAYS } from "@/lib/format";
import type { Staff } from "@/lib/types";

type Hour = { staff_id: string; weekday: number; start_min: number; end_min: number };

function Fields({ s, hours }: { s?: Staff; hours: Hour[] }) {
  return (
    <>
      <div className="pair"><label className="field"><span>Name</span><input name="name" defaultValue={s?.name} required maxLength={80} /></label><label className="field"><span>Job title</span><input name="title" defaultValue={s?.title} maxLength={60} /></label></div>
      <label className="field"><span>Short bio</span><input name="bio" defaultValue={s?.bio} maxLength={280} /></label>
      <label className="field"><span>Shown to customers who ask for a woman (optional)</span><select name="gender" defaultValue={s?.gender ?? ""}><option value="">Not said</option><option value="woman">Woman</option><option value="man">Man</option></select></label>
      <fieldset className="week-hours"><legend>Hours</legend><p className="soft small">Write 09:00-17:00, or 09:00-13:00, 14:00-17:30 with a break. Leave a day empty when they're off.</p>
        {WEEKDAYS.map((d, i) => <label key={d}><span>{d}</span><input name={`day${i + 1}`} defaultValue={s ? hours.filter((h) => h.weekday === i + 1).map((h) => `${clock(h.start_min)}-${clock(h.end_min)}`).join(", ") : i < 5 ? "09:00-17:00" : ""} /></label>)}
      </fieldset>
    </>
  );
}

export default async function Team({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { biz } = await requireBusiness(slug, "owner");
  const [team, hours, off, logins] = await Promise.all([
    q<Staff>("select * from staff where business_id = $1 order by active desc, sort, name", [biz.id]),
    q<Hour>("select h.* from staff_hours h join staff s on s.id = h.staff_id where s.business_id = $1 order by h.start_min", [biz.id]),
    q<{ id: string; staff_id: string; starts_at: Date; ends_at: Date; reason: string }>("select t.* from time_off t join staff s on s.id = t.staff_id where s.business_id = $1 and t.ends_at > now() order by t.starts_at", [biz.id]),
    q<{ id: string; name: string; email: string }>("select u.id, u.name, u.email from members m join users u on u.id = m.user_id where m.business_id = $1 order by u.name", [biz.id]),
  ]);
  const plan = PLANS[isPlan(biz.plan) ? biz.plan : "solo"];
  const used = team.filter((t) => t.active).length;
  return (
    <section className="editor">
      <p className="soft">{plan.name} plan: {used} of {plural(plan.seats, "calendar")} in use.</p>
      <details className="edit edit-new"><summary>Add someone</summary><ActionForm key={team.length} action={saveStaff.bind(null, slug, null)} submit="Add to team"><Fields hours={[]} /></ActionForm></details>
      {team.map((s) => {
        const mine = hours.filter((h) => h.staff_id === s.id);
        const away = off.filter((o) => o.staff_id === s.id);
        return (
          <details key={s.id} className="edit"><summary><b>{s.name}</b><span className="soft">{s.active ? `${s.title ? `${s.title}, ` : ""}${plural(new Set(mine.map((h) => h.weekday)).size, "day")} a week` : "Not taking bookings"}</span></summary>
            <ActionForm action={saveStaff.bind(null, slug, s.id)} submit="Save"><Fields s={s} hours={mine} /><label className="check"><input type="checkbox" name="active" defaultChecked={s.active} /> Taking bookings</label></ActionForm>
            <h3>Time off</h3>
            {away.length > 0 && <ul className="off-list">{away.map((o) => <li key={o.id}>{dayShort(o.starts_at, biz.timezone)} to {dayShort(+o.ends_at - 1, biz.timezone)}{o.reason && `, ${o.reason}`} <form action={removeTimeOff.bind(null, slug, o.id)}><button className="linkish">Remove</button></form></li>)}</ul>}
            <ActionForm action={addTimeOff.bind(null, slug, s.id)} submit="Block out" tone="btn btn-quiet"><div className="trio"><label className="field"><span>First day</span><input name="from" type="date" required /></label><label className="field"><span>Last day</span><input name="to" type="date" required /></label><label className="field"><span>Reason (only you see it)</span><input name="reason" maxLength={80} /></label></div></ActionForm>
          </details>
        );
      })}
      <h2>Desk logins</h2>
      <p>Give your receptionist their own login, so you never share your password. They can see the diary, take, move and cancel bookings, and answer reviews. They can't see reports or change prices, hours or settings.</p>
      {logins.length > 0 && <ul className="off-list">{logins.map((m) => <li key={m.id} className="row"><b>{m.name}</b><span className="soft">{m.email}</span><ActButton act={removeMember.bind(null, slug, m.id)} label="Remove" sure="Take away their login?" /></li>)}</ul>}
      <ActionForm action={inviteMember.bind(null, slug)} submit="Send invitation" tone="btn btn-quiet"><label className="field"><span>Their email</span><input name="email" type="email" required maxLength={200} /></label></ActionForm>
    </section>
  );
}
