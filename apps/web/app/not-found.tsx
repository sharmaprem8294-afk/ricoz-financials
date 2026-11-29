import Link from 'next/link';
export default function NotFound() {
  return (
    <main className="boot-screen">
      <h1>Page not found.</h1>
      <Link className="button button-primary" href="/">
        Back to the workspace
      </Link>
    </main>
  );
}
