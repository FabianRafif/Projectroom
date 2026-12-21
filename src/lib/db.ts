import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { getAdminFirestore } from './firebase-admin';
import { getSupabaseAdmin, isSupabaseConfigured } from './supabase';
import {
  AppNotification,
  AuditLog,
  ProjekRoomDB,
  RoleCode,
  UserProfile,
} from './types';

const DATA_DIR = process.env.VERCEL
  ? path.join('/tmp', 'projekroom-data')
  : path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'projekroom.json');
const FIRESTORE_COLLECTION = 'projekroom_db';

const globalForDb = globalThis as unknown as {
  __projekroomWriteQueue?: Promise<void>;
  __projekroomCache?: ProjekRoomDB;
  __projekroomInitPromise?: Promise<void>;
};

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function buildInitialSeed(): ProjekRoomDB {
  const passwordHash = bcrypt.hashSync('projekroom123', 10);
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const currentMonthPrefix = todayStr.slice(0, 7);

  const users: UserProfile[] = [
    {
      id: 'usr-owner-1',
      email: 'adi@projekroom.id',
      passwordHash,
      fullName: 'Adi Pratama',
      phone: '0811000001',
      role: 'owner',
      roleLabel: 'Owner / Super Admin',
      isActive: true,
      canAccessMobile: true,
      canAccessWebFinance: true,
      createdAt: '2026-01-01T08:00:00.000Z',
    },
    {
      id: 'usr-finance-1',
      email: 'siti@projekroom.id',
      passwordHash,
      fullName: 'Siti Rahma',
      phone: '0811000002',
      role: 'finance',
      roleLabel: 'Finance',
      isActive: true,
      canAccessMobile: false, // Finance uses Web App by default
      canAccessWebFinance: true,
      createdAt: '2026-01-01T08:00:00.000Z',
    },
    {
      id: 'usr-pm-1',
      email: 'rizky@projekroom.id',
      passwordHash,
      fullName: 'Rizky Maulana',
      phone: '0811000003',
      role: 'pm',
      roleLabel: 'Project Manager',
      isActive: true,
      canAccessMobile: true,
      canAccessWebFinance: false,
      createdAt: '2026-01-01T08:00:00.000Z',
    },
    {
      id: 'usr-sup-1',
      email: 'andi@projekroom.id',
      passwordHash,
      fullName: 'Andi Wijaya',
      phone: '0811000004',
      role: 'supervisor',
      roleLabel: 'Supervisor / Mandor',
      isActive: true,
      canAccessMobile: true,
      canAccessWebFinance: false,
      createdAt: '2026-01-01T08:00:00.000Z',
    },
    {
      id: 'usr-proc-1',
      email: 'budi@projekroom.id',
      passwordHash,
      fullName: 'Budi Santoso',
      phone: '0811000005',
      role: 'procurement',
      roleLabel: 'Procurement / Logistik',
      isActive: true,
      canAccessMobile: true,
      canAccessWebFinance: false,
      createdAt: '2026-01-01T08:00:00.000Z',
    },
    {
      id: 'usr-staff-1',
      email: 'deni@projekroom.id',
      passwordHash,
      fullName: 'Deni Kurniawan',
      phone: '0811000006',
      role: 'staff',
      roleLabel: 'Staff / Worker',
      isActive: true,
      canAccessMobile: true,
      canAccessWebFinance: false,
      createdAt: '2026-01-01T08:00:00.000Z',
    },
  ];

  const projects = [
    {
      id: 'prj-1',
      code: 'PRJ-001',
      name: 'Landscape Villa Puncak',
      initials: 'LV',
      avatarColor: '#047857',
      clientName: 'Bpk. Gunawan',
      location: 'Cisarua, Bogor',
      description: 'Penataan taman, kolam koi, dan jalur batu alam Villa Puncak.',
      status: 'berjalan' as const,
      startDate: `${currentMonthPrefix}-01`,
      targetEndDate: '2027-02-28',
      totalBudget: 65000000,
      createdBy: 'usr-owner-1',
      createdAt: `${currentMonthPrefix}-01T08:00:00.000Z`,
      updatedAt: `${todayStr}T19:02:00.000Z`,
    },
    {
      id: 'prj-2',
      code: 'PRJ-002',
      name: 'Renovasi Ruko Pak Hendra',
      initials: 'RR',
      avatarColor: '#1D4ED8',
      clientName: 'Pak Hendra',
      location: 'BSD City, Tangerang',
      description: 'Renovasi interior lantai 1-2, pemasangan keramik, dan partisi kaca.',
      status: 'berjalan' as const,
      startDate: `${currentMonthPrefix}-03`,
      targetEndDate: '2027-03-15',
      totalBudget: 85000000,
      createdBy: 'usr-owner-1',
      createdAt: `${currentMonthPrefix}-03T08:00:00.000Z`,
      updatedAt: `${todayStr}T17:40:00.000Z`,
    },
    {
      id: 'prj-3',
      code: 'PRJ-003',
      name: 'Instalasi CCTV Gudang Sentosa',
      initials: 'IC',
      avatarColor: '#7C3AED',
      clientName: 'PT Sentosa Logistik',
      location: 'Bekasi Timur',
      description: 'Pemasangan 24 titik kamera IP, NVR, dan penarikan kabel FO.',
      status: 'berjalan' as const,
      startDate: `${currentMonthPrefix}-02`,
      targetEndDate: '2027-01-20',
      totalBudget: 35000000,
      createdBy: 'usr-owner-1',
      createdAt: `${currentMonthPrefix}-02T08:00:00.000Z`,
      updatedAt: new Date(now.getTime() - 86400000).toISOString(),
    },
    {
      id: 'prj-4',
      code: 'PRJ-004',
      name: 'Taman Lobby Kantor Pusat',
      initials: 'TL',
      avatarColor: '#B45309',
      clientName: 'PT Graha Nusantara',
      location: 'Jakarta Selatan',
      description: 'Vertical garden indoor dan sistem irigasi tetes otomatis.',
      status: 'berjalan' as const,
      startDate: `${currentMonthPrefix}-05`,
      targetEndDate: '2027-02-10',
      totalBudget: 40000000,
      createdBy: 'usr-owner-1',
      createdAt: `${currentMonthPrefix}-05T08:00:00.000Z`,
      updatedAt: `${currentMonthPrefix}-10T10:00:00.000Z`,
    },
  ];

  const projectMembers = [
    // PRJ-1 (6 anggota)
    { id: 'pm-1', projectId: 'prj-1', userId: 'usr-owner-1', projectRole: 'owner', canApproveExpense: true, joinedAt: `${currentMonthPrefix}-01T08:00:00.000Z` },
    { id: 'pm-2', projectId: 'prj-1', userId: 'usr-pm-1', projectRole: 'pm', canApproveExpense: true, joinedAt: `${currentMonthPrefix}-01T08:00:00.000Z` },
    { id: 'pm-3', projectId: 'prj-1', userId: 'usr-sup-1', projectRole: 'supervisor', canApproveExpense: false, joinedAt: `${currentMonthPrefix}-01T08:00:00.000Z` },
    { id: 'pm-4', projectId: 'prj-1', userId: 'usr-proc-1', projectRole: 'procurement', canApproveExpense: false, joinedAt: `${currentMonthPrefix}-01T08:00:00.000Z` },
    { id: 'pm-5', projectId: 'prj-1', userId: 'usr-staff-1', projectRole: 'staff', canApproveExpense: false, joinedAt: `${currentMonthPrefix}-01T08:00:00.000Z` },
    { id: 'pm-6', projectId: 'prj-1', userId: 'usr-finance-1', projectRole: 'finance', canApproveExpense: true, joinedAt: `${currentMonthPrefix}-01T08:00:00.000Z` },
    // PRJ-2 (5 anggota)
    { id: 'pm-7', projectId: 'prj-2', userId: 'usr-owner-1', projectRole: 'owner', canApproveExpense: true, joinedAt: `${currentMonthPrefix}-03T08:00:00.000Z` },
    { id: 'pm-8', projectId: 'prj-2', userId: 'usr-pm-1', projectRole: 'pm', canApproveExpense: false, joinedAt: `${currentMonthPrefix}-03T08:00:00.000Z` },
    { id: 'pm-9', projectId: 'prj-2', userId: 'usr-sup-1', projectRole: 'supervisor', canApproveExpense: false, joinedAt: `${currentMonthPrefix}-03T08:00:00.000Z` },
    { id: 'pm-10', projectId: 'prj-2', userId: 'usr-proc-1', projectRole: 'procurement', canApproveExpense: false, joinedAt: `${currentMonthPrefix}-03T08:00:00.000Z` },
    { id: 'pm-11', projectId: 'prj-2', userId: 'usr-staff-1', projectRole: 'staff', canApproveExpense: false, joinedAt: `${currentMonthPrefix}-03T08:00:00.000Z` },
    // PRJ-3 (4 anggota)
    { id: 'pm-12', projectId: 'prj-3', userId: 'usr-owner-1', projectRole: 'owner', canApproveExpense: true, joinedAt: `${currentMonthPrefix}-02T08:00:00.000Z` },
    { id: 'pm-13', projectId: 'prj-3', userId: 'usr-pm-1', projectRole: 'pm', canApproveExpense: true, joinedAt: `${currentMonthPrefix}-02T08:00:00.000Z` },
    { id: 'pm-14', projectId: 'prj-3', userId: 'usr-sup-1', projectRole: 'supervisor', canApproveExpense: false, joinedAt: `${currentMonthPrefix}-02T08:00:00.000Z` },
    { id: 'pm-15', projectId: 'prj-3', userId: 'usr-staff-1', projectRole: 'staff', canApproveExpense: false, joinedAt: `${currentMonthPrefix}-02T08:00:00.000Z` },
    // PRJ-4 (4 anggota)
    { id: 'pm-16', projectId: 'prj-4', userId: 'usr-owner-1', projectRole: 'owner', canApproveExpense: true, joinedAt: `${currentMonthPrefix}-05T08:00:00.000Z` },
    { id: 'pm-17', projectId: 'prj-4', userId: 'usr-pm-1', projectRole: 'pm', canApproveExpense: false, joinedAt: `${currentMonthPrefix}-05T08:00:00.000Z` },
    { id: 'pm-18', projectId: 'prj-4', userId: 'usr-proc-1', projectRole: 'procurement', canApproveExpense: false, joinedAt: `${currentMonthPrefix}-05T08:00:00.000Z` },
    { id: 'pm-19', projectId: 'prj-4', userId: 'usr-staff-1', projectRole: 'staff', canApproveExpense: false, joinedAt: `${currentMonthPrefix}-05T08:00:00.000Z` },
  ];

  // Weighted tasks matching mockup: 68%, 42%, 85%, 30%
  const tasks = [
    {
      id: 'tsk-1', projectId: 'prj-1', title: 'Persiapan Lahan & Drainase', description: 'Perataan tanah dan pipa resapan',
      stageName: 'Tahap 1: Persiapan', weightPercent: 30, progressPercent: 100, status: 'completed' as const,
      assignedTo: 'usr-sup-1', targetDate: `${currentMonthPrefix}-08`, createdAt: `${currentMonthPrefix}-01T08:00:00.000Z`, updatedAt: `${currentMonthPrefix}-08T15:00:00.000Z`,
    },
    {
      id: 'tsk-2', projectId: 'prj-1', title: 'Penanaman Rumput Gajah Mini & Tanaman', description: 'Area halaman depan dan samping',
      stageName: 'Tahap 2: Penanaman', weightPercent: 40, progressPercent: 70, status: 'in_progress' as const,
      assignedTo: 'usr-sup-1', targetDate: `${currentMonthPrefix}-20`, createdAt: `${currentMonthPrefix}-05T08:00:00.000Z`, updatedAt: `${todayStr}T19:00:00.000Z`,
    },
    {
      id: 'tsk-3', projectId: 'prj-1', title: 'Instalasi Lampu Taman & Finishing', description: 'Pemasangan lampu sorot & batu koral',
      stageName: 'Tahap 3: Finishing', weightPercent: 30, progressPercent: 33, status: 'in_progress' as const,
      assignedTo: 'usr-staff-1', targetDate: `${currentMonthPrefix}-28`, createdAt: `${currentMonthPrefix}-08T08:00:00.000Z`, updatedAt: `${todayStr}T14:00:00.000Z`,
    },
    // PRJ-2 -> 42% (40*100 + 60*3.33 => or 50*84 + 50*0 = 42%)
    {
      id: 'tsk-4', projectId: 'prj-2', title: 'Pembongkaran & Plesteran Dinding', description: 'Area ruko lantai 1 & 2',
      stageName: 'Tahap 1: Struktur', weightPercent: 40, progressPercent: 90, status: 'in_progress' as const,
      assignedTo: 'usr-sup-1', targetDate: `${currentMonthPrefix}-14`, createdAt: `${currentMonthPrefix}-03T08:00:00.000Z`, updatedAt: `${todayStr}T15:00:00.000Z`,
    },
    {
      id: 'tsk-5', projectId: 'prj-2', title: 'Pemasangan Keramik & Partisi Kaca', description: 'Keramik granit 60x60',
      stageName: 'Tahap 2: Interior', weightPercent: 60, progressPercent: 10, status: 'in_progress' as const,
      assignedTo: 'usr-staff-1', targetDate: `${currentMonthPrefix}-27`, createdAt: `${currentMonthPrefix}-06T08:00:00.000Z`, updatedAt: `${todayStr}T17:00:00.000Z`,
    },
    // PRJ-3 -> 85%
    {
      id: 'tsk-6', projectId: 'prj-3', title: 'Penarikan Kabel & Mounting Kamera', description: '24 titik kamera IP',
      stageName: 'Tahap 1: Instalasi', weightPercent: 70, progressPercent: 100, status: 'completed' as const,
      assignedTo: 'usr-sup-1', targetDate: `${currentMonthPrefix}-12`, createdAt: `${currentMonthPrefix}-02T08:00:00.000Z`, updatedAt: `${currentMonthPrefix}-12T17:00:00.000Z`,
    },
    {
      id: 'tsk-7', projectId: 'prj-3', title: 'Konfigurasi NVR & Testing Kamera', description: 'Akses mobile & monitoring',
      stageName: 'Tahap 2: Testing', weightPercent: 30, progressPercent: 50, status: 'in_progress' as const,
      assignedTo: 'usr-pm-1', targetDate: `${currentMonthPrefix}-20`, createdAt: `${currentMonthPrefix}-10T08:00:00.000Z`, updatedAt: new Date(now.getTime() - 86400000).toISOString(),
    },
    // PRJ-4 -> 30%
    {
      id: 'tsk-8', projectId: 'prj-4', title: 'Rangka Besi Vertical Garden', description: 'Pemasangan rangka hollow galvanis',
      stageName: 'Tahap 1: Rangka', weightPercent: 50, progressPercent: 60, status: 'in_progress' as const,
      assignedTo: 'usr-staff-1', targetDate: `${currentMonthPrefix}-22`, createdAt: `${currentMonthPrefix}-05T08:00:00.000Z`, updatedAt: `${currentMonthPrefix}-10T10:00:00.000Z`,
    },
    {
      id: 'tsk-9', projectId: 'prj-4', title: 'Panel Tanaman & Irigasi Tetes', description: 'Instalasi timer otomatis',
      stageName: 'Tahap 2: Tanaman', weightPercent: 50, progressPercent: 0, status: 'pending' as const,
      assignedTo: 'usr-staff-1', targetDate: `${currentMonthPrefix}-29`, createdAt: `${currentMonthPrefix}-05T08:00:00.000Z`, updatedAt: `${currentMonthPrefix}-05T08:00:00.000Z`,
    },
  ];

  const taskUpdates = [
    {
      id: 'tu-1',
      projectId: 'prj-1',
      taskId: 'tsk-2',
      reportedBy: 'usr-sup-1',
      reporterName: 'Andi Wijaya',
      progressPercent: 70,
      notes: 'Rumput gajah mini sudah terpasang 70% di sisi timur taman.',
      reportDate: todayStr,
      createdAt: `${todayStr}T18:55:00.000Z`,
    },
  ];

  const chatMessages = [
    {
      id: 'msg-1',
      projectId: 'prj-1',
      senderId: 'usr-pm-1',
      senderName: 'Rizky Maulana',
      senderRole: 'pm' as RoleCode,
      messageType: 'text' as const,
      content: 'Tim, pastikan area kolam koi sudah dicek kebocorannya sebelum pengisian batu koral.',
      isPinned: true,
      createdAt: new Date(now.getTime() - 4 * 3600000).toISOString(),
    },
    {
      id: 'msg-2',
      projectId: 'prj-1',
      senderId: 'usr-sup-1',
      senderName: 'Andi Wijaya',
      senderRole: 'supervisor' as RoleCode,
      messageType: 'text' as const,
      content: 'Rumput gajah mini sudah 70% terpasang, besok lanjut area gazebo.',
      isPinned: false,
      createdAt: new Date(now.getTime() - 2 * 3600000).toISOString(),
    },
    {
      id: 'msg-3',
      projectId: 'prj-2',
      senderId: 'usr-proc-1',
      senderName: 'Budi Santoso',
      senderRole: 'procurement' as RoleCode,
      messageType: 'text' as const,
      content: 'Nota keramik sudah saya upload ke pengajuan belanja, mohon dicek Finance.',
      isPinned: false,
      createdAt: new Date(now.getTime() - 3 * 3600000).toISOString(),
    },
    {
      id: 'msg-4',
      projectId: 'prj-3',
      senderId: 'usr-owner-1',
      senderName: 'Adi Pratama',
      senderRole: 'owner' as RoleCode,
      messageType: 'text' as const,
      content: 'Besok jadwal testing kamera seluruh titik gudang ya.',
      isPinned: false,
      createdAt: new Date(now.getTime() - 86400000).toISOString(),
    },
  ];

  const cashAccounts = [
    {
      id: 'acc-1',
      name: 'BCA Operasional Utama',
      accountNumber: '8820-1192-33',
      bankName: 'BCA',
      accountType: 'bank' as const,
      openingBalance: 45000000,
      isActive: true,
    },
    {
      id: 'acc-2',
      name: 'Kas Kecil Lapangan',
      accountNumber: 'PETTY-01',
      bankName: 'Tunai',
      accountType: 'petty_cash' as const,
      openingBalance: 8000000,
      isActive: true,
    },
  ];

  const budgets = [
    {
      id: 'bdg-1',
      projectId: 'prj-1',
      totalAmount: 65000000,
      warningThresholdPercent: 80,
      categories: [
        { category: 'Material', allocatedAmount: 35000000 },
        { category: 'Upah Tenaga Kerja', allocatedAmount: 18000000 },
        { category: 'Transportasi', allocatedAmount: 5000000 },
        { category: 'Operasional', allocatedAmount: 7000000 },
      ],
      revisions: [],
      updatedAt: `${currentMonthPrefix}-01T08:00:00.000Z`,
    },
    {
      id: 'bdg-2',
      projectId: 'prj-2',
      totalAmount: 85000000,
      warningThresholdPercent: 80,
      categories: [
        { category: 'Material', allocatedAmount: 50000000 },
        { category: 'Upah Tenaga Kerja', allocatedAmount: 25000000 },
        { category: 'Peralatan', allocatedAmount: 10000000 },
      ],
      revisions: [],
      updatedAt: `${currentMonthPrefix}-03T08:00:00.000Z`,
    },
    {
      id: 'bdg-3',
      projectId: 'prj-3',
      totalAmount: 35000000,
      warningThresholdPercent: 80,
      categories: [
        { category: 'Peralatan', allocatedAmount: 24000000 },
        { category: 'Upah Tenaga Kerja', allocatedAmount: 8000000 },
        { category: 'Transportasi', allocatedAmount: 3000000 },
      ],
      revisions: [],
      updatedAt: `${currentMonthPrefix}-02T08:00:00.000Z`,
    },
    {
      id: 'bdg-4',
      projectId: 'prj-4',
      totalAmount: 40000000,
      warningThresholdPercent: 80,
      categories: [
        { category: 'Material', allocatedAmount: 26000000 },
        { category: 'Upah Tenaga Kerja', allocatedAmount: 10000000 },
        { category: 'Operasional', allocatedAmount: 4000000 },
      ],
      revisions: [],
      updatedAt: `${currentMonthPrefix}-05T08:00:00.000Z`,
    },
  ];

  // Invoices totaling: Unpaid = 4.500.000 (PRJ-1 overdue) + 8.400.000 (PRJ-2 waiting) = 12.900.000 ("12,9 jt")!
  // Paid invoices: PRJ-1 DP 20.000.000, PRJ-3 Lunas 38.000.000, PRJ-4 DP 15.000.000
  const yesterdayStr = new Date(now.getTime() - 2 * 86400000).toISOString().slice(0, 10);
  const nextWeekStr = new Date(now.getTime() + 7 * 86400000).toISOString().slice(0, 10);

  const invoices = [
    {
      id: 'inv-1',
      invoiceNumber: 'INV/2026/12/001',
      projectId: 'prj-1',
      clientName: 'Bpk. Gunawan',
      title: 'Termin 1 - DP Pekerjaan Landscape',
      paymentTerm: 'DP 40%',
      subtotal: 20000000,
      taxAmount: 0,
      totalAmount: 20000000,
      paidAmount: 20000000,
      issueDate: `${currentMonthPrefix}-01`,
      dueDate: `${currentMonthPrefix}-05`,
      status: 'lunas' as const,
      items: [{ id: 'ii-1', description: 'DP Pekerjaan Landscape Villa Puncak', quantity: 1, unitPrice: 20000000, totalPrice: 20000000 }],
      createdBy: 'usr-finance-1',
      createdAt: `${currentMonthPrefix}-01T09:00:00.000Z`,
      updatedAt: `${currentMonthPrefix}-02T10:00:00.000Z`,
    },
    {
      id: 'inv-2',
      invoiceNumber: 'INV/2026/12/002',
      projectId: 'prj-1',
      clientName: 'Bpk. Gunawan',
      title: 'Termin 2 - Material Tanaman & Kolam',
      paymentTerm: 'Termin 2',
      subtotal: 4500000,
      taxAmount: 0,
      totalAmount: 4500000,
      paidAmount: 0,
      issueDate: `${currentMonthPrefix}-06`,
      dueDate: yesterdayStr,
      status: 'terlambat' as const,
      items: [{ id: 'ii-2', description: 'Penambahan Rumput Gajah Mini & Batu Alam', quantity: 1, unitPrice: 4500000, totalPrice: 4500000 }],
      createdBy: 'usr-finance-1',
      createdAt: `${currentMonthPrefix}-06T09:00:00.000Z`,
      updatedAt: `${currentMonthPrefix}-06T09:00:00.000Z`,
    },
    {
      id: 'inv-3',
      invoiceNumber: 'INV/2026/12/003',
      projectId: 'prj-2',
      clientName: 'Pak Hendra',
      title: 'Termin 1 - Pembongkaran & Material Keramik',
      paymentTerm: 'Termin 1',
      subtotal: 8400000,
      taxAmount: 0,
      totalAmount: 8400000,
      paidAmount: 0,
      issueDate: `${currentMonthPrefix}-08`,
      dueDate: nextWeekStr,
      status: 'menunggu_pembayaran' as const,
      items: [{ id: 'ii-3', description: 'Material Keramik Granit & Semen', quantity: 1, unitPrice: 8400000, totalPrice: 8400000 }],
      createdBy: 'usr-finance-1',
      createdAt: `${currentMonthPrefix}-08T09:00:00.000Z`,
      updatedAt: `${currentMonthPrefix}-08T09:00:00.000Z`,
    },
    {
      id: 'inv-4',
      invoiceNumber: 'INV/2026/12/004',
      projectId: 'prj-3',
      clientName: 'PT Sentosa Logistik',
      title: 'Pelunasan Instalasi CCTV 24 Titik',
      paymentTerm: 'Lunas',
      subtotal: 38000000,
      taxAmount: 0,
      totalAmount: 38000000,
      paidAmount: 38000000,
      issueDate: `${currentMonthPrefix}-03`,
      dueDate: `${currentMonthPrefix}-10`,
      status: 'lunas' as const,
      items: [{ id: 'ii-4', description: 'Paket 24 Kamera IP + NVR + Instalasi', quantity: 1, unitPrice: 38000000, totalPrice: 38000000 }],
      createdBy: 'usr-finance-1',
      createdAt: `${currentMonthPrefix}-03T09:00:00.000Z`,
      updatedAt: `${currentMonthPrefix}-09T11:00:00.000Z`,
    },
    {
      id: 'inv-5',
      invoiceNumber: 'INV/2026/12/005',
      projectId: 'prj-4',
      clientName: 'PT Graha Nusantara',
      title: 'DP Pekerjaan Vertical Garden Lobby',
      paymentTerm: 'DP',
      subtotal: 15000000,
      taxAmount: 0,
      totalAmount: 15000000,
      paidAmount: 15000000,
      issueDate: `${currentMonthPrefix}-05`,
      dueDate: `${currentMonthPrefix}-12`,
      status: 'lunas' as const,
      items: [{ id: 'ii-5', description: 'DP Vertical Garden & Rangka', quantity: 1, unitPrice: 15000000, totalPrice: 15000000 }],
      createdBy: 'usr-finance-1',
      createdAt: `${currentMonthPrefix}-05T09:00:00.000Z`,
      updatedAt: `${currentMonthPrefix}-06T14:00:00.000Z`,
    },
  ];

  const payments = [
    {
      id: 'pay-1',
      transactionNumber: 'INC-202612-001',
      projectId: 'prj-1',
      invoiceId: 'inv-1',
      category: 'dp' as const,
      payerName: 'Bpk. Gunawan',
      amount: 20000000,
      paymentDate: `${currentMonthPrefix}-02`,
      paymentMethod: 'transfer' as const,
      cashAccountId: 'acc-1',
      notes: 'Transfer BCA masuk untuk DP Villa Puncak',
      verificationStatus: 'verified' as const,
      createdBy: 'usr-finance-1',
      verifiedBy: 'usr-finance-1',
      createdAt: `${currentMonthPrefix}-02T10:00:00.000Z`,
    },
    {
      id: 'pay-2',
      transactionNumber: 'INC-202612-002',
      projectId: 'prj-3',
      invoiceId: 'inv-4',
      category: 'pelunasan' as const,
      payerName: 'PT Sentosa Logistik',
      amount: 38000000,
      paymentDate: `${currentMonthPrefix}-09`,
      paymentMethod: 'transfer' as const,
      cashAccountId: 'acc-1',
      notes: 'Pelunasan proyek CCTV Gudang Sentosa',
      verificationStatus: 'verified' as const,
      createdBy: 'usr-finance-1',
      verifiedBy: 'usr-finance-1',
      createdAt: `${currentMonthPrefix}-09T11:00:00.000Z`,
    },
    {
      id: 'pay-3',
      transactionNumber: 'INC-202612-003',
      projectId: 'prj-4',
      invoiceId: 'inv-5',
      category: 'dp' as const,
      payerName: 'PT Graha Nusantara',
      amount: 15000000,
      paymentDate: `${currentMonthPrefix}-06`,
      paymentMethod: 'transfer' as const,
      cashAccountId: 'acc-1',
      notes: 'DP Taman Lobby Kantor Pusat',
      verificationStatus: 'verified' as const,
      createdBy: 'usr-finance-1',
      verifiedBy: 'usr-finance-1',
      createdAt: `${currentMonthPrefix}-06T14:00:00.000Z`,
    },
  ];

  // Realized expenses this month totaling Rp 31.200.000 ("31,2 jt" in mockup!)
  const expenses = [
    {
      id: 'exp-1',
      transactionNumber: 'EXP-202612-001',
      projectId: 'prj-1',
      title: 'Pembelian Rumput Gajah Mini & Pupuk Organik',
      category: 'Material' as const,
      supplierName: 'Nursery Bogor Jaya',
      amount: 8500000,
      expenseDate: `${currentMonthPrefix}-04`,
      buyerId: 'usr-proc-1',
      buyerName: 'Budi Santoso',
      cashAccountId: 'acc-1',
      verificationStatus: 'verified' as const,
      isPayable: false,
      paidAmount: 8500000,
      notes: 'Pengiriman tahap 1',
      createdBy: 'usr-finance-1',
      verifiedBy: 'usr-finance-1',
      createdAt: `${currentMonthPrefix}-04T13:00:00.000Z`,
    },
    {
      id: 'exp-2',
      transactionNumber: 'EXP-202612-002',
      projectId: 'prj-2',
      title: 'Keramik Granit 60x60 & Semen Instan',
      category: 'Material' as const,
      supplierName: 'TB Sinar Bangunan',
      amount: 11200000,
      expenseDate: `${currentMonthPrefix}-07`,
      buyerId: 'usr-proc-1',
      buyerName: 'Budi Santoso',
      cashAccountId: 'acc-1',
      verificationStatus: 'verified' as const,
      isPayable: true,
      paidAmount: 7200000, // Rp 4.000.000 hutang ke supplier!
      dueDate: nextWeekStr,
      notes: 'Dibayar DP 7,2 jt, sisa tempo 7 hari',
      createdBy: 'usr-finance-1',
      verifiedBy: 'usr-finance-1',
      createdAt: `${currentMonthPrefix}-07T15:30:00.000Z`,
    },
    {
      id: 'exp-3',
      transactionNumber: 'EXP-202612-003',
      projectId: 'prj-3',
      title: '24 Unit IP Camera Hikvision + NVR 32ch',
      category: 'Peralatan' as const,
      supplierName: 'Sentra CCTV Jakarta',
      amount: 11500000,
      expenseDate: `${currentMonthPrefix}-05`,
      buyerId: 'usr-proc-1',
      buyerName: 'Budi Santoso',
      cashAccountId: 'acc-1',
      verificationStatus: 'verified' as const,
      isPayable: false,
      paidAmount: 11500000,
      notes: 'Pembelian unit kamera tahap 1',
      createdBy: 'usr-finance-1',
      verifiedBy: 'usr-finance-1',
      createdAt: `${currentMonthPrefix}-05T11:20:00.000Z`,
    },
  ];

  // Pending expense requests (NOT yet realized, kept separate!)
  const expenseRequests = [
    {
      id: 'req-1',
      requestNumber: 'REQ-202612-001',
      projectId: 'prj-2',
      requestedBy: 'usr-proc-1',
      requesterName: 'Budi Santoso',
      requesterRole: 'procurement' as RoleCode,
      title: 'Pembelian Tambahan Lem Keramik & Nat (25 Sak)',
      category: 'Material' as const,
      supplierName: 'TB Sinar Bangunan',
      estimatedAmount: 2450000,
      neededDate: todayStr,
      notes: 'Nota keramik tambahan sudah dilampirkan.',
      items: [
        { id: 'ri-1', itemName: 'Lem Keramik MU-400', quantity: 20, unit: 'sak', unitPrice: 105000, totalPrice: 2100000 },
        { id: 'ri-2', itemName: 'Nat Keramik Putih', quantity: 10, unit: 'bks', unitPrice: 35000, totalPrice: 350000 },
      ],
      approvalStatus: 'menunggu_persetujuan' as const,
      paymentStatus: 'belum_dibayar' as const,
      approvals: [],
      createdAt: `${todayStr}T17:35:00.000Z`,
      updatedAt: `${todayStr}T17:35:00.000Z`,
    },
    {
      id: 'req-2',
      requestNumber: 'REQ-202612-002',
      projectId: 'prj-1',
      requestedBy: 'usr-sup-1',
      requesterName: 'Andi Wijaya',
      requesterRole: 'supervisor' as RoleCode,
      title: 'Upah Lembur Tim Taman Minggu ke-2',
      category: 'Upah Tenaga Kerja' as const,
      supplierName: 'Tim Lapangan Villa Puncak',
      estimatedAmount: 3200000,
      neededDate: todayStr,
      notes: 'Lembur pemasangan batu alam & pompa kolam',
      items: [
        { id: 'ri-3', itemName: 'Upah Lembur 4 Pekerja x 4 Hari', quantity: 16, unit: 'HOK', unitPrice: 200000, totalPrice: 3200000 },
      ],
      approvalStatus: 'menunggu_persetujuan' as const,
      paymentStatus: 'belum_dibayar' as const,
      approvals: [],
      createdAt: `${todayStr}T18:10:00.000Z`,
      updatedAt: `${todayStr}T18:10:00.000Z`,
    },
  ];

  // Cash transactions matching payments & realized cash outflow
  const cashTransactions = [
    {
      id: 'ctx-1',
      transactionNumber: 'INC-202612-001',
      projectId: 'prj-1',
      cashAccountId: 'acc-1',
      txType: 'income' as const,
      referenceType: 'payment' as const,
      referenceId: 'pay-1',
      category: 'DP',
      amount: 20000000,
      txDate: `${currentMonthPrefix}-02`,
      description: 'DP Pekerjaan Landscape Villa Puncak - Bpk. Gunawan',
      status: 'valid' as const,
      createdBy: 'usr-finance-1',
      createdAt: `${currentMonthPrefix}-02T10:00:00.000Z`,
    },
    {
      id: 'ctx-2',
      transactionNumber: 'EXP-202612-001',
      projectId: 'prj-1',
      cashAccountId: 'acc-1',
      txType: 'expense' as const,
      referenceType: 'expense' as const,
      referenceId: 'exp-1',
      category: 'Material',
      amount: 8500000,
      txDate: `${currentMonthPrefix}-04`,
      description: 'Pembelian Rumput Gajah Mini & Pupuk Organik',
      status: 'valid' as const,
      createdBy: 'usr-finance-1',
      createdAt: `${currentMonthPrefix}-04T13:00:00.000Z`,
    },
    {
      id: 'ctx-3',
      transactionNumber: 'EXP-202612-003',
      projectId: 'prj-3',
      cashAccountId: 'acc-1',
      txType: 'expense' as const,
      referenceType: 'expense' as const,
      referenceId: 'exp-3',
      category: 'Peralatan',
      amount: 11500000,
      txDate: `${currentMonthPrefix}-05`,
      description: '24 Unit IP Camera Hikvision + NVR 32ch',
      status: 'valid' as const,
      createdBy: 'usr-finance-1',
      createdAt: `${currentMonthPrefix}-05T11:20:00.000Z`,
    },
    {
      id: 'ctx-4',
      transactionNumber: 'INC-202612-003',
      projectId: 'prj-4',
      cashAccountId: 'acc-1',
      txType: 'income' as const,
      referenceType: 'payment' as const,
      referenceId: 'pay-3',
      category: 'DP',
      amount: 15000000,
      txDate: `${currentMonthPrefix}-06`,
      description: 'DP Taman Lobby Kantor Pusat - PT Graha Nusantara',
      status: 'valid' as const,
      createdBy: 'usr-finance-1',
      createdAt: `${currentMonthPrefix}-06T14:00:00.000Z`,
    },
    {
      id: 'ctx-5',
      transactionNumber: 'EXP-202612-002',
      projectId: 'prj-2',
      cashAccountId: 'acc-1',
      txType: 'expense' as const,
      referenceType: 'expense' as const,
      referenceId: 'exp-2',
      category: 'Material',
      amount: 7200000,
      txDate: `${currentMonthPrefix}-07`,
      description: 'Pembayaran DP Keramik Granit 60x60 & Semen Instan',
      status: 'valid' as const,
      createdBy: 'usr-finance-1',
      createdAt: `${currentMonthPrefix}-07T15:30:00.000Z`,
    },
    {
      id: 'ctx-6',
      transactionNumber: 'INC-202612-002',
      projectId: 'prj-3',
      cashAccountId: 'acc-1',
      txType: 'income' as const,
      referenceType: 'payment' as const,
      referenceId: 'pay-2',
      category: 'Pelunasan',
      amount: 38000000,
      txDate: `${currentMonthPrefix}-09`,
      description: 'Pelunasan Instalasi CCTV Gudang Sentosa',
      status: 'valid' as const,
      createdBy: 'usr-finance-1',
      createdAt: `${currentMonthPrefix}-09T11:00:00.000Z`,
    },
  ];

  const documents = [
    {
      id: 'doc-1',
      projectId: 'prj-1',
      title: 'Kontrak Kerja Landscape Villa Puncak',
      category: 'Kontrak' as const,
      fileUrl: '/api/files/sample-kontrak-lv.txt',
      fileName: 'Kontrak-Villa-Puncak.pdf',
      fileSize: 245000,
      mimeType: 'application/pdf',
      version: 1,
      allowedRoles: ['owner', 'finance', 'pm'] as RoleCode[],
      uploadedBy: 'usr-owner-1',
      uploaderName: 'Adi Pratama',
      versions: [
        {
          version: 1,
          fileUrl: '/api/files/sample-kontrak-lv.txt',
          fileName: 'Kontrak-Villa-Puncak.pdf',
          changeNote: 'Upload awal kontrak yang ditandatangani',
          uploadedBy: 'usr-owner-1',
          uploaderName: 'Adi Pratama',
          createdAt: `${currentMonthPrefix}-01T08:30:00.000Z`,
        },
      ],
      createdAt: `${currentMonthPrefix}-01T08:30:00.000Z`,
      updatedAt: `${currentMonthPrefix}-01T08:30:00.000Z`,
    },
    {
      id: 'doc-2',
      projectId: 'prj-1',
      title: 'Desain Taman & Kolam Koi Rev 2',
      category: 'Desain' as const,
      fileUrl: '/api/files/sample-desain-lv.txt',
      fileName: 'Desain-Taman-Rev2.png',
      fileSize: 1280000,
      mimeType: 'image/png',
      version: 1,
      allowedRoles: ['owner', 'finance', 'pm', 'supervisor', 'procurement', 'staff'] as RoleCode[],
      uploadedBy: 'usr-pm-1',
      uploaderName: 'Rizky Maulana',
      versions: [
        {
          version: 1,
          fileUrl: '/api/files/sample-desain-lv.txt',
          fileName: 'Desain-Taman-Rev2.png',
          changeNote: 'Layout final untuk tim lapangan',
          uploadedBy: 'usr-pm-1',
          uploaderName: 'Rizky Maulana',
          createdAt: `${currentMonthPrefix}-02T09:00:00.000Z`,
        },
      ],
      createdAt: `${currentMonthPrefix}-02T09:00:00.000Z`,
      updatedAt: `${currentMonthPrefix}-02T09:00:00.000Z`,
    },
  ];

  const notifications: AppNotification[] = [
    {
      id: 'not-1',
      userId: 'usr-finance-1',
      projectId: 'prj-2',
      type: 'expense_request_new',
      title: 'Pengajuan Pengeluaran Baru',
      message: 'Budi Santoso mengajukan Rp 2.450.000 untuk Renovasi Ruko Pak Hendra.',
      linkUrl: '/finance/approvals',
      isRead: false,
      createdAt: `${todayStr}T17:35:00.000Z`,
    },
    {
      id: 'not-2',
      userId: 'usr-finance-1',
      projectId: 'prj-1',
      type: 'invoice_overdue',
      title: 'Tagihan Terlambat',
      message: 'INV/2026/12/002 (Landscape Villa Puncak) sebesar Rp 4.500.000 telah melewati jatuh tempo.',
      linkUrl: '/finance/invoices',
      isRead: false,
      createdAt: `${todayStr}T08:00:00.000Z`,
    },
    {
      id: 'not-3',
      userId: 'usr-owner-1',
      projectId: 'prj-1',
      type: 'progress_updated',
      title: 'Progress Diperbarui',
      message: 'Andi Wijaya memperbarui progress Landscape Villa Puncak menjadi 68%.',
      linkUrl: '/mobile/projects/prj-1?tab=progress',
      isRead: false,
      createdAt: `${todayStr}T19:02:00.000Z`,
    },
  ];

  const auditLogs: AuditLog[] = [
    {
      id: 'aud-1',
      actorId: 'usr-owner-1',
      actorName: 'Adi Pratama',
      actorRole: 'owner',
      action: 'SYSTEM_INIT',
      entityType: 'system',
      entityId: 'projekroom',
      summary: 'Inisialisasi data awal ProjekRoom',
      createdAt: `${currentMonthPrefix}-01T08:00:00.000Z`,
    },
  ];

  return {
    users,
    projects,
    projectMembers,
    tasks,
    taskUpdates,
    chatMessages,
    documents,
    cashAccounts,
    budgets,
    invoices,
    payments,
    expenseRequests,
    expenses,
    cashTransactions,
    notifications,
    auditLogs,
    financeSettings: {
      ownerApprovalThreshold: 10000000,
      budgetWarningPercent: 80,
      updatedAt: `${currentMonthPrefix}-01T08:00:00.000Z`,
    },
    meetings: [],
    idempotencyKeys: [],
  };
}

function stripUndefined<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

async function saveToFirestore(db: ProjekRoomDB): Promise<void> {
  const firestore = getAdminFirestore();
  if (!firestore) return;

  const clean = stripUndefined(db);
  const batch = firestore.batch();
  const keys = Object.keys(clean) as Array<keyof ProjekRoomDB>;
  for (const key of keys) {
    const ref = firestore.collection(FIRESTORE_COLLECTION).doc(key);
    batch.set(ref, { data: clean[key], updatedAt: new Date().toISOString() });
  }
  await batch.commit();
}

async function loadFromFirestore(): Promise<ProjekRoomDB | null> {
  const firestore = getAdminFirestore();
  if (!firestore) return null;

  const snap = await firestore.collection(FIRESTORE_COLLECTION).get();
  if (snap.empty) return null;

  const partial: Record<string, unknown> = {};
  snap.forEach((doc) => {
    partial[doc.id] = doc.data()?.data;
  });

  if (!partial.users) return null;
  const fallback = buildInitialSeed();
  return {
    ...fallback,
    ...partial,
    meetings: Array.isArray(partial.meetings) ? partial.meetings : fallback.meetings,
  } as ProjekRoomDB;
}

async function saveToSupabase(db: ProjekRoomDB): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;

  const clean = stripUndefined(db);
  const now = new Date().toISOString();
  const rows = (Object.keys(clean) as Array<keyof ProjekRoomDB>).map((key) => ({
    key,
    data: clean[key],
    updated_at: now,
  }));

  const { error } = await supabase
    .from('projekroom_collections')
    .upsert(rows, { onConflict: 'key' });
  if (error) {
    console.warn('Supabase upsert warning:', error.message);
    return false;
  }
  return true;
}

async function loadFromSupabase(): Promise<ProjekRoomDB | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from('projekroom_collections')
    .select('key, data');
  if (error || !data || data.length === 0) return null;

  const partial: Record<string, unknown> = {};
  for (const row of data) {
    partial[row.key] = row.data;
  }
  if (!partial.users) return null;
  const fallback = buildInitialSeed();
  return {
    ...fallback,
    ...partial,
    meetings: Array.isArray(partial.meetings) ? partial.meetings : fallback.meetings,
  } as ProjekRoomDB;
}

export async function initDB(): Promise<void> {
  if (globalForDb.__projekroomCache) return;
  if (!globalForDb.__projekroomInitPromise) {
    globalForDb.__projekroomInitPromise = (async () => {
      try {
        if (isSupabaseConfigured()) {
          const sb = await loadFromSupabase();
          if (sb) {
            globalForDb.__projekroomCache = sb;
            return;
          }
          const local = readLocalFileOrSeed();
          globalForDb.__projekroomCache = local;
          await saveToSupabase(local);
          return;
        }

        const remote = await loadFromFirestore();
        if (remote) {
          globalForDb.__projekroomCache = remote;
          return;
        }
        // Seed Firestore from local file or initial seed
        const local = readLocalFileOrSeed();
        globalForDb.__projekroomCache = local;
        await saveToFirestore(local);
      } catch (err) {
        console.warn('Cloud DB init fallback to local file:', err);
        globalForDb.__projekroomCache = readLocalFileOrSeed();
      }
    })();
  }
  await globalForDb.__projekroomInitPromise;
}

function readLocalFileOrSeed(): ProjekRoomDB {
  try {
    const projectDataFile = path.join(process.cwd(), 'data', 'projekroom.json');
    if (fs.existsSync(projectDataFile)) {
      return JSON.parse(fs.readFileSync(projectDataFile, 'utf-8')) as ProjekRoomDB;
    }
    if (fs.existsSync(DB_FILE)) {
      return JSON.parse(fs.readFileSync(DB_FILE, 'utf-8')) as ProjekRoomDB;
    }
    const seed = buildInitialSeed();
    ensureDataDir();
    fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2), 'utf-8');
    return seed;
  } catch {
    return buildInitialSeed();
  }
}

export async function refreshDB(): Promise<void> {
  await initDB();
  if (isSupabaseConfigured()) {
    try {
      const sb = await loadFromSupabase();
      if (sb) {
        globalForDb.__projekroomCache = sb;
      }
    } catch (err) {
      console.warn('Supabase refresh warning:', err);
    }
  }
}

export function readDB(): ProjekRoomDB {
  if (globalForDb.__projekroomCache) {
    return globalForDb.__projekroomCache;
  }
  const local = readLocalFileOrSeed();
  globalForDb.__projekroomCache = local;
  return local;
}

export async function mutateDB<T>(
  mutator: (db: ProjekRoomDB) => T | Promise<T>
): Promise<T> {
  await initDB();
  const prev = globalForDb.__projekroomWriteQueue ?? Promise.resolve();
  let result!: T;
  const next = prev.then(async () => {
    const db = readDB();
    result = await mutator(db);
    globalForDb.__projekroomCache = db;

    // Persist to Supabase (primary when configured) and/or Cloud Firestore
    if (isSupabaseConfigured()) {
      await saveToSupabase(db);
    } else {
      try {
        await saveToFirestore(db);
      } catch (err) {
        console.warn('Firestore write fallback to local file:', err);
      }
    }

    // Mirror to local file safely (skip failure on read-only serverless filesystems)
    try {
      ensureDataDir();
      const tmpFile = `${DB_FILE}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
      fs.renameSync(tmpFile, DB_FILE);
    } catch {
      // ignore on read-only filesystem
    }
  });
  globalForDb.__projekroomWriteQueue = next.catch(() => {});
  await next;
  return result;
}

export function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function generateDocNumber(prefix: string, existingCount: number): string {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const seq = String(existingCount + 1).padStart(3, '0');
  return `${prefix}-${ym}-${seq}`;
}

export function pushAuditLog(
  db: ProjekRoomDB,
  params: {
    actorId: string;
    actorName: string;
    actorRole: RoleCode;
    action: string;
    entityType: string;
    entityId: string;
    summary: string;
    beforeData?: unknown;
    afterData?: unknown;
  }
): void {
  db.auditLogs.unshift({
    id: createId('aud'),
    ...params,
    createdAt: new Date().toISOString(),
  });
}

export function pushNotification(
  db: ProjekRoomDB,
  params: {
    userId: string;
    projectId?: string;
    type: string;
    title: string;
    message: string;
    linkUrl?: string;
  }
): AppNotification {
  const notif: AppNotification = {
    id: createId('not'),
    ...params,
    isRead: false,
    createdAt: new Date().toISOString(),
  };
  db.notifications.unshift(notif);
  return notif;
}
