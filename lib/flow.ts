import "server-only";
import type { FlowService } from "@/components/booking-flow";
import { q } from "./db";
import type { Service } from "./types";

/** Services someone can actually be booked for: active, with at least one active person offering them. */
export async function flowServices(bizId: string, services: Service[]): Promise<FlowService[]> {
  const links = await q<{ service_id: string; staff_id: string }>(
    "select x.service_id, x.staff_id from staff_services x join staff s on s.id = x.staff_id where s.business_id = $1 and s.active",
    [bizId],
  );
  return services
    .filter((s) => s.active)
    .map(({ id, name, description, category, duration_min, price_cents }) => ({
      id, name, description, category, duration_min, price_cents, staff: links.filter((l) => l.service_id === id).map((l) => l.staff_id),
    }))
    .filter((s) => s.staff.length);
}
