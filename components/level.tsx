/**
 * The spirit level. value 0 is centred (all good); -1 and 1 are the ends of the vial.
 * It marks progress while booking, and how overdue you are on the account page.
 */
export function Level({ value, label, size = "md" }: { value: number; label?: string; size?: "sm" | "md" | "lg" }) {
  const v = Math.max(-1, Math.min(1, value));
  return (
    <span className={`level level-${size}`} data-level={Math.abs(v) < 0.08 || undefined} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <span className="level-bubble" style={{ left: `${(50 + v * 36).toFixed(1)}%` }} />
    </span>
  );
}
