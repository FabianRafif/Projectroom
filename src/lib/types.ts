export type RoleCode =
  | 'owner'
  | 'finance'
  | 'pm'
  | 'supervisor'
  | 'procurement'
  | 'staff';

export type Permission =
  | 'project:view_all'
  | 'project:create'
  | 'project:edit'
  | 'project:delete'
  | 'member:manage'
  | 'role:assign'
  | 'task:manage'
  | 'progress:update'
  | 'progress:view'
  | 'chat:access'
  | 'document:view'
  | 'document:upload'
  | 'document:manage_access'
  | 'finance:dashboard'
  | 'finance:income_manage'
  | 'finance:expense_manage'
  | 'finance:expense_verify'
  | 'finance:expense_approve'
  | 'finance:expense_request'
  | 'finance:invoice_manage'
  | 'finance:invoice_view'
  | 'finance:budget_manage'
  | 'finance:budget_view'
  | 'finance:payable_manage'
  | 'finance:cashflow_view'
  | 'finance:report_export'
  | 'finance:settings_manage'
  | 'owner:settings_manage'
  | 'audit:view';

export interface UserProfile {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  phone?: string;
  role: RoleCode;
  roleLabel: string;
  isActive: boolean;
  canAccessMobile: boolean;
  canAccessWebFinance: boolean;
  createdAt: string;
}

export type SafeUser = Omit<UserProfile, 'passwordHash'>;

export interface Project {
  id: string;
  code: string;
  name: string;
  initials: string;
  avatarColor: string;
  clientName: string;
  location: string;
  description: string;
  status: 'berjalan' | 'selesai' | 'ditunda' | 'dibatalkan';
  startDate: string;
  targetEndDate: string;
  totalBudget: number; // integer Rupiah
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectMember {
  id: string;
  projectId: string;
  userId: string;
  projectRole: string;
  canApproveExpense: boolean;
  joinedAt: string;
}

export interface TaskItem {
  id: string;
  projectId: string;
  title: string;
  description: string;
  stageName: string;
  weightPercent: number; // sum of weights in project = 100
  progressPercent: number; // 0..100
  status: 'pending' | 'in_progress' | 'completed' | 'blocked';
  assignedTo?: string;
  targetDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaskUpdate {
  id: string;
  projectId: string;
  taskId: string;
  reportedBy: string;
  reporterName: string;
  progressPercent: number;
  notes: string;
  beforePhotoUrl?: string;
  afterPhotoUrl?: string;
  reportDate: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  projectId: string;
  senderId: string;
  senderName: string;
  senderRole: RoleCode;
  messageType: 'text' | 'image' | 'document' | 'file' | 'system';
  content: string;
  attachmentUrl?: string;
  attachmentName?: string;
  replyToId?: string;
  isPinned: boolean;
  linkedEntityType?: 'expense_request' | 'expense' | 'invoice' | 'task_update' | 'document';
  linkedEntityId?: string;
  createdAt: string;
}

export type DocumentCategory =
  | 'Kontrak'
  | 'RAB'
  | 'Invoice'
  | 'Nota'
  | 'Desain'
  | 'Berita Acara'
  | 'Laporan'
  | 'Lainnya';

export interface DocumentVersion {
  version: number;
  fileUrl: string;
  fileName: string;
  changeNote: string;
  uploadedBy: string;
  uploaderName: string;
  createdAt: string;
}

export interface ProjectDocument {
  id: string;
  projectId: string;
  title: string;
  category: DocumentCategory;
  fileUrl: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  version: number;
  allowedRoles: RoleCode[];
  uploadedBy: string;
  uploaderName: string;
  versions: DocumentVersion[];
  createdAt: string;
  updatedAt: string;
}

export interface CashAccount {
  id: string;
  name: string;
  accountNumber: string;
  bankName: string;
  accountType: 'bank' | 'petty_cash' | 'ewallet';
  openingBalance: number;
  isActive: boolean;
}

export interface BudgetCategory {
  category: string;
  allocatedAmount: number;
}

export interface BudgetRevision {
  id: string;
  previousAmount: number;
  newAmount: number;
  reason: string;
  changedBy: string;
  changedByName: string;
  createdAt: string;
}

export interface ProjectBudget {
  id: string;
  projectId: string;
  totalAmount: number;
  warningThresholdPercent: number;
  categories: BudgetCategory[];
  revisions: BudgetRevision[];
  updatedAt: string;
}

export type InvoiceStatus =
  | 'draft'
  | 'menunggu_pembayaran'
  | 'dibayar_sebagian'
  | 'lunas'
  | 'terlambat'
  | 'dibatalkan';

export interface InvoiceItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  projectId: string;
  clientName: string;
  title: string;
  paymentTerm: string;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  paidAmount: number;
  issueDate: string;
  dueDate: string;
  status: InvoiceStatus;
  items: InvoiceItem[];
  notes?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Payment {
  id: string;
  transactionNumber: string;
  idempotencyKey?: string;
  projectId: string;
  invoiceId?: string;
  category: 'pembayaran_klien' | 'termin' | 'dp' | 'pelunasan' | 'pendapatan_tambahan' | 'lainnya';
  payerName: string;
  amount: number;
  paymentDate: string;
  paymentMethod: 'transfer' | 'tunai' | 'giro' | 'qris';
  cashAccountId: string;
  proofUrl?: string;
  notes?: string;
  verificationStatus: 'pending' | 'verified' | 'rejected' | 'voided';
  createdBy: string;
  verifiedBy?: string;
  createdAt: string;
}

export type ExpenseCategory =
  | 'Material'
  | 'Peralatan'
  | 'Transportasi'
  | 'Konsumsi'
  | 'Upah Tenaga Kerja'
  | 'Operasional'
  | 'Sewa'
  | 'Biaya Tambahan'
  | 'Lainnya';

export interface ExpenseLineItem {
  id: string;
  itemName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  totalPrice: number;
}

export interface ExpenseApprovalRecord {
  id: string;
  approverId: string;
  approverName: string;
  approverRole: RoleCode;
  decision: 'approved' | 'rejected' | 'escalated_to_owner';
  reason?: string;
  createdAt: string;
}

export interface ExpenseRequest {
  id: string;
  requestNumber: string;
  idempotencyKey?: string;
  projectId: string;
  requestedBy: string;
  requesterName: string;
  requesterRole: RoleCode;
  title: string;
  category: ExpenseCategory;
  supplierName?: string;
  estimatedAmount: number;
  neededDate: string;
  notes?: string;
  attachmentUrl?: string;
  items: ExpenseLineItem[];
  approvalStatus: 'menunggu_persetujuan' | 'menunggu_owner' | 'disetujui' | 'ditolak' | 'dibatalkan';
  paymentStatus: 'belum_dibayar' | 'sudah_dibayar';
  rejectionReason?: string;
  approvals: ExpenseApprovalRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface Expense {
  id: string;
  transactionNumber: string;
  idempotencyKey?: string;
  expenseRequestId?: string;
  projectId: string;
  title: string;
  category: ExpenseCategory;
  supplierName?: string;
  amount: number;
  expenseDate: string;
  buyerId: string;
  buyerName: string;
  cashAccountId: string;
  receiptUrl?: string;
  verificationStatus: 'pending' | 'verified' | 'voided';
  isPayable: boolean;
  paidAmount: number;
  dueDate?: string;
  notes?: string;
  createdBy: string;
  verifiedBy?: string;
  createdAt: string;
}

export interface CashTransaction {
  id: string;
  transactionNumber: string;
  idempotencyKey?: string;
  projectId?: string;
  cashAccountId: string;
  txType: 'income' | 'expense' | 'adjustment';
  referenceType: 'payment' | 'expense' | 'manual';
  referenceId?: string;
  category: string;
  amount: number;
  txDate: string;
  description: string;
  status: 'valid' | 'voided';
  createdBy: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  projectId?: string;
  type: string;
  title: string;
  message: string;
  linkUrl?: string;
  isRead: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: RoleCode;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  beforeData?: unknown;
  afterData?: unknown;
  createdAt: string;
}

export interface GoogleTokens {
  accessToken: string;
  refreshToken?: string;
  expiryDate: number;
  email?: string;
}

export interface FinanceSettings {
  ownerApprovalThreshold: number;
  budgetWarningPercent: number;
  googleCalendarIcalUrl?: string;
  googleTokens?: GoogleTokens;
  updatedAt: string;
}

export interface ProjectMeeting {
  id: string;
  externalUid?: string;
  googleEventId?: string;
  projectId: string;
  projectName: string;
  title: string;
  description?: string;
  meetingDate: string; // YYYY-MM-DD
  startTime: string;   // HH:mm
  endTime: string;     // HH:mm
  locationOrLink?: string;
  googleCalendarUrl: string;
  attendeeIds: string[];
  createdBy: string;
  createdByName: string;
  createdAt: string;
}

export interface ProjekRoomDB {
  users: UserProfile[];
  projects: Project[];
  projectMembers: ProjectMember[];
  tasks: TaskItem[];
  taskUpdates: TaskUpdate[];
  chatMessages: ChatMessage[];
  documents: ProjectDocument[];
  cashAccounts: CashAccount[];
  budgets: ProjectBudget[];
  invoices: Invoice[];
  payments: Payment[];
  expenseRequests: ExpenseRequest[];
  expenses: Expense[];
  cashTransactions: CashTransaction[];
  notifications: AppNotification[];
  auditLogs: AuditLog[];
  financeSettings: FinanceSettings;
  meetings: ProjectMeeting[];
  idempotencyKeys: string[];
}
