'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { getCurrentUser, logout, SessionUser } from '@/lib/auth-client';

export function AppHeader() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    let mounted = true;

    const loadUser = async () => {
      try {
        const sessionUser = await getCurrentUser();
        if (mounted) {
          setUser(sessionUser);
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    loadUser();
    return () => {
      mounted = false;
    };
  }, [pathname]);

  const handleLogout = async () => {
    await logout();
    setUser(null);
    router.push('/login');
    router.refresh();
  };

  return (
    <header className="bg-white shadow-sm border-b">
      <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between gap-4">
        <div>
          <Link href="/" className="text-xl font-bold text-gray-900">
            Lending Process
          </Link>
          <p className="text-sm text-gray-500">
            {loading
              ? 'Checking session...'
              : user
                ? `${user.displayName} · ${user.role}`
                : 'Please sign in'}
          </p>
        </div>

        <nav className="flex items-center gap-3 text-sm">
          {user ? (
            <>
              {user.role === 'USER' && (
                <Link href="/apply" className="text-blue-600 hover:text-blue-800">
                  New Application
                </Link>
              )}
              <Link href="/process" className="text-blue-600 hover:text-blue-800">
                {user.role === 'APPROVER' ? 'All Applications' : 'My Applications'}
              </Link>
              {user.role === 'APPROVER' && (
                <Link href="/tasks" className="text-blue-600 hover:text-blue-800">
                  Review Tasks
                </Link>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="px-3 py-1.5 rounded border border-gray-300 text-gray-700 hover:bg-gray-50"
              >
                Logout
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="px-3 py-1.5 rounded bg-blue-600 text-white hover:bg-blue-700"
            >
              Login
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
