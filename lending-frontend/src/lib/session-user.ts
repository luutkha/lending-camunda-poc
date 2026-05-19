export interface SessionUser {
  userId: string;
  username: string;
  displayName: string;
  email: string;
  customerId: string;
  role: 'USER' | 'APPROVER';
}
