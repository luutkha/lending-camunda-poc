'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle, XCircle, Clock, AlertCircle, Loader2 } from 'lucide-react';
import { getProcess, ProcessInfo, TaskInfo, getUserTasks } from '@/lib/zeebe';
import { getCurrentUser, SessionUser } from '@/lib/auth-client';

function formatCurrency(value: unknown): string {
  if (typeof value === 'number') {
    return `$${value.toLocaleString()}`;
  }

  if (typeof value === 'string' && value.trim() !== '' && !Number.isNaN(Number(value))) {
    return `$${Number(value).toLocaleString()}`;
  }

  return 'N/A';
}

function formatValue(value: unknown): string {
  if (value == null) {
    return 'N/A';
  }

  if (typeof value === 'string') {
    return value.trim() ? value : 'N/A';
  }

  return String(value);
}

function hasDatabaseFindings(variables: Record<string, unknown>): boolean {
  return [
    'customerFound',
    'customerStatus',
    'blacklistFlag',
    'existingLoanCount',
    'outstandingExposure',
    'dbRiskTier',
    'dbCheckMessage',
  ].some((key) => variables[key] != null);
}

function SubmittedApplicationData({ variables }: { variables: Record<string, unknown> }) {
  const email = variables.email ?? variables.applicantEmail;

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h3 className="text-lg font-semibold text-slate-900">Submitted Application Data</h3>
      <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
        <div>
          <p className="text-gray-500">Customer ID</p>
          <p className="font-medium">{formatValue(variables.customerId)}</p>
        </div>
        <div>
          <p className="text-gray-500">Customer Name</p>
          <p className="font-medium">{formatValue(variables.customerName)}</p>
        </div>
        <div>
          <p className="text-gray-500">Email</p>
          <p className="font-medium">{formatValue(email)}</p>
        </div>
        <div>
          <p className="text-gray-500">Phone</p>
          <p className="font-medium">{formatValue(variables.phone)}</p>
        </div>
        <div>
          <p className="text-gray-500">Annual Income</p>
          <p className="font-medium">{formatCurrency(variables.annualIncome)}</p>
        </div>
        <div>
          <p className="text-gray-500">Credit Score</p>
          <p className="font-medium">{formatValue(variables.creditScore)}</p>
        </div>
        <div>
          <p className="text-gray-500">Employment Status</p>
          <p className="font-medium">{formatValue(variables.employmentStatus)}</p>
        </div>
        <div>
          <p className="text-gray-500">Loan Amount</p>
          <p className="font-medium">{formatCurrency(variables.loanAmount)}</p>
        </div>
      </div>
    </div>
  );
}

function DatabaseFindings({ variables, syncing }: { variables: Record<string, unknown>; syncing?: boolean }) {
  const customerFound = variables.customerFound;
  const blacklistFlag = variables.blacklistFlag;

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h3 className="text-lg font-semibold text-slate-900">Database Findings</h3>
      <p className="mt-2 text-sm text-slate-600">
        This process copied external PostgreSQL customer data into Camunda variables during validation.
      </p>
      <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
        <div>
          <p className="text-gray-500">Customer Found</p>
          <p className="font-medium">{customerFound === true ? 'Yes' : 'No'}</p>
        </div>
        <div>
          <p className="text-gray-500">Customer Status</p>
          <p className="font-medium">{formatValue(variables.customerStatus)}</p>
        </div>
        <div>
          <p className="text-gray-500">Blacklist Flag</p>
          <p
            className={`font-medium ${
              blacklistFlag === true
                ? 'text-red-600'
                : blacklistFlag === false
                  ? 'text-green-600'
                  : 'text-slate-700'
            }`}
          >
            {blacklistFlag === true ? 'Blacklisted' : blacklistFlag === false ? 'Clear' : 'Pending'}
          </p>
        </div>
        <div>
          <p className="text-gray-500">DB Risk Tier</p>
          <p className="font-medium">{formatValue(variables.dbRiskTier)}</p>
        </div>
        <div>
          <p className="text-gray-500">Existing Loans</p>
          <p className="font-medium">{formatValue(variables.existingLoanCount)}</p>
        </div>
        <div>
          <p className="text-gray-500">Outstanding Exposure</p>
          <p className="font-medium">
            {formatCurrency(variables.outstandingExposure)}
            {variables.exposureLimit != null ? ` / ${formatCurrency(variables.exposureLimit)}` : ''}
          </p>
        </div>
      </div>
      <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
        <p className="text-sm font-medium text-slate-700">DB Check Message</p>
        <p className="mt-1 text-sm text-slate-600">
          {syncing
            ? 'Database findings are still syncing into this application. Refresh is happening automatically.'
            : formatValue(variables.dbCheckMessage)}
        </p>
      </div>
    </div>
  );
}

export default function ProcessDetailPage() {
  const router = useRouter();
  const params = useParams();
  const key = params.key as string;
  const [instance, setInstance] = useState<ProcessInfo | null>(null);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [reviewTask, setReviewTask] = useState<TaskInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const shouldShowSubmittedNotice = user?.role === 'USER' && instance?.state === 'ACTIVE';
  const shouldShowDatabaseFindings = Boolean(instance && hasDatabaseFindings(instance.variables || {}));

  useEffect(() => {
    if (!key) return;

    let cancelled = false;
    let retryTimer: number | null = null;

    const fetchProcess = async (showLoadingSpinner: boolean) => {
      if (showLoadingSpinner) {
        setLoading(true);
      }

      try {
        const user = await getCurrentUser();
        if (!user) {
          router.replace('/login');
          return;
        }

        const [data, tasks] = await Promise.all([
          getProcess(key),
          user.role === 'APPROVER' ? getUserTasks() : Promise.resolve([] as TaskInfo[]),
        ]);

        const matchingTask = tasks.find((task) => task.processInstanceKey === key) || null;
        if (cancelled) {
          return;
        }

        setUser(user);
        setInstance(data);
        setReviewTask(matchingTask);
        setError('');

        if (data.syncing) {
          retryTimer = window.setTimeout(() => {
            void fetchProcess(false);
          }, 1000);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to fetch process');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void fetchProcess(true);

    return () => {
      cancelled = true;
      if (retryTimer) {
        window.clearTimeout(retryTimer);
      }
    };
  }, [key, router]);

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'ACTIVE': return <Clock className="w-6 h-6 text-blue-500" />;
      case 'COMPLETED': return <CheckCircle className="w-6 h-6 text-green-500" />;
      case 'CANCELED': return <XCircle className="w-6 h-6 text-gray-500" />;
      default: return <AlertCircle className="w-6 h-6 text-orange-500" />;
    }
  };

  const getResultDisplay = () => {
    if (!instance) return null;
    const status = instance.state;
    const result = instance.result;
    const decisionResult = instance.variables?.decisionResult as string | undefined;
    const reviewDecision = instance.variables?.reviewDecision as string | undefined;
    const reviewerComment = (instance.variables?.reviewerComment as string | undefined)?.trim();
    const recommendedAction = instance.variables?.recommendedAction as string | undefined;
    const approvalReference = instance.variables?.approvalReference as string | undefined;
    const wentThroughManualReview = decisionResult === 'REVIEW' || Boolean(reviewDecision);
    const showReviewerComment = status !== 'ACTIVE' && wentThroughManualReview && Boolean(reviewerComment);

    const reviewerCommentBlock = showReviewerComment ? (
      <div className="mt-4 rounded-lg border border-slate-200 bg-white/70 p-4 text-left">
        <h4 className="text-sm font-semibold uppercase tracking-wide text-slate-600">Reviewer Comment</h4>
        <p className="mt-2 text-sm leading-6 text-slate-700">{reviewerComment}</p>
      </div>
    ) : null;

    if (status === 'ACTIVE') {
      return null;
    }
    if (status === 'COMPLETED' && result === 'APPROVED') {
      return (
        <div className="bg-green-50 border border-green-200 rounded-lg p-6 text-center">
          <CheckCircle className="w-12 h-12 text-green-500 mx-auto mb-3" />
          <h3 className="text-lg font-semibold text-green-700">Loan Approved!</h3>
          <p className="text-green-600 mt-1">Congratulations! Your application has been approved.</p>
          {approvalReference && (
            <p className="text-sm text-green-700 mt-2">Reference: {approvalReference}</p>
          )}
          {reviewerCommentBlock}
          <Link
            href="/"
            className="inline-block mt-4 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
          >
            Back to Home
          </Link>
        </div>
      );
    }
    if (status === 'COMPLETED' && result === 'REJECTED') {
      return (
        <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
          <XCircle className="w-12 h-12 text-red-500 mx-auto mb-3" />
          <h3 className="text-lg font-semibold text-red-700">Loan Rejected</h3>
          <p className="text-red-600 mt-1">
            {recommendedAction || 'Your application did not meet the current approval criteria.'}
          </p>
          {reviewerCommentBlock}
          <Link
            href="/apply"
            className="inline-block mt-4 text-blue-600 hover:text-blue-800"
          >
            Submit New Application
          </Link>
        </div>
      );
    }

    return (
      <div className="bg-gray-50 border border-gray-200 rounded-lg p-6 text-center">
        <XCircle className="w-12 h-12 text-gray-500 mx-auto mb-3" />
        <h3 className="text-lg font-semibold text-gray-700">Process Ended</h3>
        <p className="text-gray-600 mt-1">Status: {status}</p>
        <Link
          href="/apply"
          className="inline-block mt-4 text-blue-600 hover:text-blue-800"
        >
          Submit New Application
        </Link>
      </div>
    );
  };

  return (
    <main className="max-w-2xl mx-auto px-4 py-8">
      <Link
        href="/"
        className="text-blue-600 hover:text-blue-800 flex items-center mb-6"
      >
        <ArrowLeft className="w-4 h-4 mr-1" /> Back to Home
      </Link>

      <h1 className="text-2xl font-bold mb-6">Application Details</h1>

      {loading && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">
          {error}
        </div>
      )}

      {instance && !loading && (
        <div className="space-y-6">
          {shouldShowSubmittedNotice && (
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-5">
              <h2 className="text-lg font-semibold text-blue-900">Application Submitted</h2>
              <p className="mt-2 text-sm text-blue-800">
                Your application is submitted. The result will be sent to you via email.
              </p>
            </div>
          )}

          {instance.syncing && (
            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <div className="flex items-center gap-3">
                <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Syncing application details</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    We&apos;re still loading the latest database findings, but your submitted application data is already available below.
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center gap-3 mb-4">
              {getStatusIcon(instance.state)}
              <h2 className="text-xl font-semibold">{instance.state === 'ACTIVE' ? 'Processing' : instance.state === 'COMPLETED' ? 'Completed' : 'Ended'}</h2>
            </div>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-gray-500">Instance Key</p>
                <p className="font-mono font-medium">{instance.key}</p>
              </div>
              <div>
                <p className="text-gray-500">Process</p>
                <p className="font-mono font-medium">{instance.bpmnProcessId}</p>
              </div>
              <div>
                <p className="text-gray-500">Started</p>
                <p>{new Date(instance.startDate).toLocaleString()}</p>
              </div>
              <div>
                <p className="text-gray-500">Decision</p>
                <p>{instance.result || 'PENDING'}</p>
              </div>
            </div>
          </div>

          <SubmittedApplicationData variables={instance.variables || {}} />

          {shouldShowDatabaseFindings && (
            <DatabaseFindings variables={instance.variables || {}} syncing={instance.syncing} />
          )}

          {getResultDisplay()}

          {user?.role === 'APPROVER' && reviewTask && instance?.state === 'ACTIVE' && (
            <div className="bg-white rounded-lg shadow p-6">
              <h3 className="text-lg font-semibold text-slate-900">Manual Review Task</h3>
              <p className="mt-2 text-sm text-slate-600">
                This application is waiting for an approver decision.
              </p>
              <Link
                href={`/tasks/${reviewTask.taskId}`}
                className="inline-block mt-4 rounded-lg bg-green-600 px-4 py-2 text-white hover:bg-green-700"
              >
                Open Review Task
              </Link>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
