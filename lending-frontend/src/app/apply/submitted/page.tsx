'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Home, Loader2 } from 'lucide-react';

import { getCurrentUser, type SessionUser } from '@/lib/auth-client';

export default function ApplicationSubmittedPage() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    const loadUser = async () => {
      try {
        const sessionUser = await getCurrentUser();
        if (!sessionUser) {
          router.replace('/login');
          return;
        }

        if (sessionUser.role !== 'USER') {
          router.replace('/process');
          return;
        }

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
  }, [router]);

  if (loading) {
    return (
      <main className="max-w-2xl mx-auto px-4 py-12 flex justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </main>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <main className="max-w-2xl mx-auto px-4 py-12">
      <div className="rounded-xl border border-green-200 bg-white p-8 shadow-sm text-center">
        <CheckCircle2 className="mx-auto h-14 w-14 text-green-600" />
        <h1 className="mt-5 text-3xl font-bold text-slate-900">Application Submitted</h1>
        <p className="mt-3 text-base text-slate-600">
          Your application has been submitted. The result will be sent to you via email.
        </p>
        <p className="mt-2 text-sm text-slate-500">
          Thanks, {user.displayName}. We&apos;ll continue processing your request in the background.
        </p>

        <div className="mt-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-sm font-medium text-white hover:bg-blue-700"
          >
            <Home className="h-4 w-4" />
            Back to Home
          </Link>
        </div>
      </div>
    </main>
  );
}
