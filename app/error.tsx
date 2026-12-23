"use client";
export default function Oops({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="wrap narrow lost">
      <h1>Something broke on our side</h1>
      <p>Nothing you did. If you were booking, check My bookings before trying again.</p>
      <p className="row"><button className="btn" onClick={reset}>Try again</button><a className="btn btn-quiet" href="/account">My bookings</a></p>
    </main>
  );
}
