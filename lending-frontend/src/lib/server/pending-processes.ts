import 'server-only';

export interface PendingProcess {
  userId: string;
  role: 'USER' | 'APPROVER';
  customerId: string;
  customerName: string;
  email?: string;
  phone?: string;
  annualIncome?: number;
  creditScore?: number;
  employmentStatus?: string;
  loanAmount: number;
  startDate: string;
}

const pendingProcesses = new Map<string, PendingProcess>();

export function setPendingProcess(instanceKey: string, pending: PendingProcess): void {
  pendingProcesses.set(instanceKey, pending);
}

export function getPendingProcess(instanceKey: string): PendingProcess | undefined {
  return pendingProcesses.get(instanceKey);
}

export function deletePendingProcess(instanceKey: string): void {
  pendingProcesses.delete(instanceKey);
}
