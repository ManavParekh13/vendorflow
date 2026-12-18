import { useEffect, useState } from 'react';

// Placeholder until Phase 7: proves the client builds and can reach the API.
export default function App() {
  const [health, setHealth] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetch(`${import.meta.env.VITE_API_URL}/api/v1/health`)
      .then((res) => res.json())
      .then((body) => setHealth(body.data))
      .catch(() => setError('API unreachable'));
  }, []);

  return (
    <main className="min-h-screen bg-background font-sans text-navy">
      <div className="mx-auto max-w-xl px-6 py-24">
        <h1 className="text-3xl font-semibold">VendorFlow</h1>
        <p className="mt-2 text-slate-600">Vendor, procurement and inventory management.</p>
        <p className="mt-8 text-sm" role="status">
          API:{' '}
          {error ? (
            <span className="text-error">{error}</span>
          ) : health ? (
            <span className={health.db === 'up' ? 'text-success' : 'text-warning'}>
              {health.status} (database {health.db})
            </span>
          ) : (
            'checking…'
          )}
        </p>
      </div>
    </main>
  );
}
