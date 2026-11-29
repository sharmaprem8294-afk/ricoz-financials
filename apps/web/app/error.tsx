'use client';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="boot-screen">
      <h1>Something went wrong.</h1>
      <p>Your financial data has not been changed by this screen.</p>
      <button className="button button-primary" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
