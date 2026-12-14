'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/layout/Navbar';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import { apiFetch } from '@/lib/api';
import { hasAnyRole } from '@/lib/auth';
import { useAuth } from '@/lib/useAuth';

type NeonStatus = {
  provider: string;
  state: string;
  connected: boolean;
  total_connections: number;
  idle_connections: number;
  waiting_requests: number;
  last_connected_at?: string | null;
  last_disconnected_at?: string | null;
  last_error?: string | null;
  checked_at?: string;
};

export default function ManagementNeonPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [status, setStatus] = useState<NeonStatus | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isRoot = hasAnyRole(user, ['root']);

  async function loadStatus() {
    try {
      const result = await apiFetch<{ success: boolean; data: NeonStatus }>('/management/neon/status');
      setStatus(result.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat status Neon');
    }
  }

  async function runAction(action: 'check' | 'connect' | 'disconnect') {
    if (action === 'disconnect' && !window.confirm('Putuskan pool koneksi Neon dari backend? Akses database akan gagal sampai Connect dijalankan kembali.')) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const method = action === 'check' ? 'GET' : 'POST';
      const result = await apiFetch<{ success: boolean; data: NeonStatus; message?: string }>(`/management/neon/${action}`, { method });
      setStatus(result.data);
      setMessage(result.message || 'Status Neon diperbarui.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Aksi Neon gagal');
      await loadStatus();
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [loading, user, router]);

  useEffect(() => {
    if (user && isRoot) void loadStatus();
  }, [user, isRoot]);

  if (loading || !user) return <main className="min-h-screen" />;

  if (!isRoot) {
    return <main className="min-h-screen pb-10"><Navbar /><div className="mx-auto mt-6 max-w-4xl px-4"><Card title="Tidak Ada Akses"><p className="text-sm text-[var(--text-muted)]">Modul Neon hanya dapat diakses root.</p></Card></div></main>;
  }

  return (
    <main className="min-h-screen pb-10">
      <Navbar />
      <div className="mx-auto mt-6 w-full max-w-4xl space-y-5 px-4 md:px-6">
        <Card title="Database Neon" subtitle="Kontrol pool koneksi PostgreSQL backend. Ini tidak menghapus atau mematikan project Neon.">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[var(--line)] p-4">
              <p className="text-xs text-[var(--text-muted)]">Status</p>
              <p className={`mt-1 text-lg font-bold ${status?.connected ? 'text-emerald-600' : 'text-red-600'}`}>
                {status?.connected ? 'Connected' : status?.state || 'Unknown'}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--line)] p-4">
              <p className="text-xs text-[var(--text-muted)]">Pool koneksi</p>
              <p className="mt-1 text-sm text-[var(--text-primary)]">Total {status?.total_connections ?? '-'} · Idle {status?.idle_connections ?? '-'} · Menunggu {status?.waiting_requests ?? '-'}</p>
            </div>
          </div>
          {status?.last_error ? <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">Error terakhir: {status.last_error}</p> : null}
          {message ? <p className="mt-3 text-sm text-emerald-600">{message}</p> : null}
          {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}
          <div className="mt-5 flex flex-wrap gap-2">
            <Button variant="ghost" onClick={() => runAction('check')} disabled={busy}>Cek koneksi</Button>
            <Button onClick={() => runAction('connect')} disabled={busy || status?.connected === true}>Connect</Button>
            <Button variant="danger" onClick={() => runAction('disconnect')} disabled={busy || status?.connected !== true}>Disconnect</Button>
          </div>
          <p className="mt-4 text-xs text-[var(--text-muted)]">Disconnect hanya menutup pool aplikasi. Gunakan Connect untuk memulihkan akses database tanpa redeploy.</p>
        </Card>
      </div>
    </main>
  );
}
