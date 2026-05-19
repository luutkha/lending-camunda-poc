'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Activity, FileText, Loader2, LogIn, Users } from 'lucide-react';
import { getCurrentUser, SessionUser } from '@/lib/auth-client';

export default function HomePage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadUser = async () => {
      try {
        setUser(await getCurrentUser());
      } finally {
        setLoading(false);
      }
    };

    loadUser();
  }, []);

  if (loading) {
    return (
      <main className="max-w-6xl mx-auto px-4 py-12 flex justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="max-w-4xl mx-auto px-4 py-12">
        <div className="bg-white rounded-xl shadow p-8 text-center">
          <LogIn className="w-12 h-12 text-blue-600 mx-auto mb-4" />
          <h1 className="text-2xl font-bold mb-2">Welcome to the Lending Portal</h1>
          <p className="text-gray-600 mb-6">
            Please sign in to submit applications or review them.
          </p>
          <Link
            href="/login"
            className="inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            Go to Login
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-6xl mx-auto px-4 py-8">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {user.role === 'USER' && (
          <Link
            href="/apply"
            className="block p-6 bg-white rounded-lg shadow hover:shadow-md transition-shadow"
          >
            <FileText className="w-10 h-10 text-blue-600 mb-4" />
            <h2 className="text-lg font-semibold mb-2">New Loan Application</h2>
            <p className="text-gray-600 text-sm">
              Submit a new loan application under your account.
            </p>
          </Link>
        )}

        {user.role === 'APPROVER' && (
          <Link
            href="/tasks"
            className="block p-6 bg-white rounded-lg shadow hover:shadow-md transition-shadow"
          >
            <Users className="w-10 h-10 text-green-600 mb-4" />
            <h2 className="text-lg font-semibold mb-2">Review Tasks</h2>
            <p className="text-gray-600 text-sm">
              View all pending review tasks and approve or reject applications.
            </p>
          </Link>
        )}

        <Link
          href="/process"
          className="block p-6 bg-white rounded-lg shadow hover:shadow-md transition-shadow"
        >
          <Activity className="w-10 h-10 text-purple-600 mb-4" />
          <h2 className="text-lg font-semibold mb-2">
            {user.role === 'APPROVER' ? 'All Applications' : 'My Applications'}
          </h2>
          <p className="text-gray-600 text-sm">
            {user.role === 'APPROVER'
              ? 'Track every loan application across the process.'
              : 'Check the status of the applications you submitted.'}
          </p>
        </Link>
      </div>
    </main>
  );
}
