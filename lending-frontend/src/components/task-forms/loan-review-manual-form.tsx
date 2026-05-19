'use client';

import { AlertCircle, CheckCircle, Loader2, XCircle } from 'lucide-react';

export interface LoanReviewVariables {
  customerId?: string;
  customerName?: string;
  email?: string;
  phone?: string;
  annualIncome?: number;
  creditScore?: number;
  employmentStatus?: string;
  loanAmount?: number;
  riskLevel?: string;
  recommendedAction?: string;
  customerFound?: boolean;
  customerStatus?: string;
  blacklistFlag?: boolean;
  existingLoanCount?: number;
  outstandingExposure?: number;
  exposureLimit?: number;
  dbRiskTier?: string;
  dbCheckMessage?: string;
}

interface LoanReviewManualFormProps {
  variables: LoanReviewVariables;
  requiredRole: string;
  candidateGroups: string[];
  comment: string;
  error: string;
  isSubmitting: boolean;
  onCommentChange: (value: string) => void;
  onDecision: (decision: 'APPROVED' | 'REJECT') => void;
}

export function LoanReviewManualForm({
  variables,
  requiredRole,
  candidateGroups,
  comment,
  error,
  isSubmitting,
  onCommentChange,
  onDecision,
}: LoanReviewManualFormProps) {
  const formatCurrency = (value?: number) => {
    if (typeof value !== 'number') {
      return 'N/A';
    }

    return `$${value.toLocaleString()}`;
  };

  return (
    <>
      {error && (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4" />
            <span>{error}</span>
          </div>
        </div>
      )}

      <h2 className="text-lg font-semibold mb-4">Customer Information</h2>
      <div className="grid grid-cols-2 gap-4 mb-6">
        <div>
          <span className="text-gray-500 text-sm">Customer ID</span>
          <p className="font-medium">{variables.customerId}</p>
        </div>
        <div>
          <span className="text-gray-500 text-sm">Name</span>
          <p className="font-medium">{variables.customerName}</p>
        </div>
        <div>
          <span className="text-gray-500 text-sm">Email</span>
          <p className="font-medium">{variables.email}</p>
        </div>
        <div>
          <span className="text-gray-500 text-sm">Phone</span>
          <p className="font-medium">{variables.phone}</p>
        </div>
      </div>

      <h2 className="text-lg font-semibold mb-4">Loan Details</h2>
      <div className="grid grid-cols-2 gap-4 mb-6">
        <div>
          <span className="text-gray-500 text-sm">Loan Amount</span>
          <p className="text-2xl font-bold text-green-600">
            {formatCurrency(variables.loanAmount)}
          </p>
        </div>
        <div>
          <span className="text-gray-500 text-sm">Risk Level</span>
          <p
            className={`font-bold ${
              variables.riskLevel === 'LOW'
                ? 'text-green-600'
                : variables.riskLevel === 'MEDIUM'
                  ? 'text-yellow-600'
                  : 'text-red-600'
            }`}
          >
            {variables.riskLevel}
          </p>
        </div>
        <div>
          <span className="text-gray-500 text-sm">Annual Income</span>
          <p className="font-medium">{formatCurrency(variables.annualIncome)}</p>
        </div>
        <div>
          <span className="text-gray-500 text-sm">Credit Score</span>
          <p className="font-medium">{variables.creditScore}</p>
        </div>
        <div>
          <span className="text-gray-500 text-sm">Employment Status</span>
          <p className="font-medium">{variables.employmentStatus}</p>
        </div>
        <div>
          <span className="text-gray-500 text-sm">Required Role</span>
          <p className="font-medium">{requiredRole}</p>
        </div>
        <div>
          <span className="text-gray-500 text-sm">Candidate Groups</span>
          <p className="font-medium">{candidateGroups.length > 0 ? candidateGroups.join(', ') : 'N/A'}</p>
        </div>
      </div>

      <h2 className="text-lg font-semibold mb-4">Decision Guidance</h2>
      <div className="mb-6 rounded-lg border border-blue-100 bg-blue-50 p-4 text-blue-900">
        <p className="text-sm font-medium">Recommended Action</p>
        <p className="mt-1">{variables.recommendedAction || 'No recommendation available.'}</p>
      </div>

      <h2 className="text-lg font-semibold mb-4">Database Findings</h2>
      <div className="mb-6 rounded-lg border border-slate-200 bg-slate-50 p-4">
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-gray-500 text-sm">Customer Found</span>
            <p className="font-medium">
              {variables.customerFound === true ? 'Yes' : variables.customerFound === false ? 'No' : 'N/A'}
            </p>
          </div>
          <div>
            <span className="text-gray-500 text-sm">Customer Status</span>
            <p className="font-medium">{variables.customerStatus || 'N/A'}</p>
          </div>
          <div>
            <span className="text-gray-500 text-sm">Blacklist Flag</span>
            <p
              className={`font-medium ${
                variables.blacklistFlag === true
                  ? 'text-red-600'
                  : variables.blacklistFlag === false
                    ? 'text-green-600'
                    : 'text-slate-700'
              }`}
            >
              {variables.blacklistFlag === true ? 'Blacklisted' : variables.blacklistFlag === false ? 'Clear' : 'N/A'}
            </p>
          </div>
          <div>
            <span className="text-gray-500 text-sm">DB Risk Tier</span>
            <p className="font-medium">{variables.dbRiskTier || 'N/A'}</p>
          </div>
          <div>
            <span className="text-gray-500 text-sm">Existing Loans</span>
            <p className="font-medium">{variables.existingLoanCount ?? 'N/A'}</p>
          </div>
          <div>
            <span className="text-gray-500 text-sm">Outstanding Exposure</span>
            <p className="font-medium">
              {formatCurrency(variables.outstandingExposure)}
              {typeof variables.exposureLimit === 'number' ? ` / ${formatCurrency(variables.exposureLimit)}` : ''}
            </p>
          </div>
        </div>
        <div className="mt-4 rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-sm font-medium text-slate-700">DB Check Message</p>
          <p className="mt-1 text-sm text-slate-600">
            {variables.dbCheckMessage || 'No database findings were attached to this task.'}
          </p>
        </div>
      </div>

      <h2 className="text-lg font-semibold mb-4">Reviewer Comment</h2>
      <textarea
        value={comment}
        onChange={(e) => onCommentChange(e.target.value)}
        placeholder="Add any comments about this application..."
        className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none mb-6"
        rows={3}
      />

      <div className="flex gap-4">
        <button
          onClick={() => onDecision('APPROVED')}
          disabled={isSubmitting}
          className="flex-1 py-3 px-6 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 disabled:opacity-50 flex items-center justify-center"
        >
          {isSubmitting ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <>
              <CheckCircle className="w-5 h-5 mr-2" />
              Approve
            </>
          )}
        </button>
        <button
          onClick={() => onDecision('REJECT')}
          disabled={isSubmitting}
          className="flex-1 py-3 px-6 bg-red-600 text-white font-medium rounded-lg hover:bg-red-700 disabled:opacity-50 flex items-center justify-center"
        >
          {isSubmitting ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <>
              <XCircle className="w-5 h-5 mr-2" />
              Reject
            </>
          )}
        </button>
      </div>
    </>
  );
}
