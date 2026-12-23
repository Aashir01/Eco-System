import { deskBook } from "@/app/actions/desk";
import { BookingFlow } from "@/components/booking-flow";
import { EmptyNote } from "@/components/cards";
import { requireBusiness } from "@/lib/auth";
import { q } from "@/lib/db";
import { flowServices } from "@/lib/flow";
import type { Service, Staff } from "@/lib/types";

export default async function NewBooking({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const { biz } = await requireBusiness(slug);
  const [services, staff] = await Promise.all([
    q<Service>("select * from services where business_id = $1 and active order by sort, name", [biz.id]).then((s) => flowServices(biz.id, s)),
    q<Staff>("select id, name, title, gender from staff where business_id = $1 and active order by sort, name", [biz.id]),
  ]);
  if (!services.length) return <EmptyNote title="Add a service first"><p>Bookings need a service and someone who offers it.</p></EmptyNote>;
  const at = Number(sp.at);
  return <BookingFlow desk app={biz.app} view={{ code: biz.currency, rates: {}, asOf: "" }} biz={{ slug, name: biz.name, timezone: biz.timezone, city: biz.city, currency: biz.currency, auto_confirm: true, cancel_hours: 0 }} services={services} staff={staff.map(({ id, name, title, gender }) => ({ id, name, title, gender }))}
    noteLabel="Note (optional)" action={deskBook.bind(null, slug)} start={{ service: sp.service, staff: sp.staff, at: at > Date.now() ? at : undefined }} />;
}
