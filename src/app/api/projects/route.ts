import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-utils';
import { requireAuth, requirePermission } from '@/lib/auth';
import { createId, mutateDB, pushAuditLog, readDB } from '@/lib/db';
import { calculateWeightedProgress } from '@/lib/format';
import { hasPermission } from '@/lib/rbac';
import { realtimeBus } from '@/lib/realtime';

export async function GET() {
  try {
    const user = await requireAuth();
    const db = readDB();

    const canViewAll = hasPermission(user.role, 'project:view_all');
    const canSeeFinance =
      user.role === 'owner' ||
      user.role === 'finance' ||
      user.role === 'pm';

    const visibleProjects = canViewAll
      ? db.projects
      : db.projects.filter((p) =>
          db.projectMembers.some((pm) => pm.projectId === p.id && pm.userId === user.id)
        );

    const currentMonth = new Date().toISOString().slice(0, 7);

    const enriched = visibleProjects.map((p) => {
      const tasks = db.tasks.filter((t) => t.projectId === p.id);
      const progress = calculateWeightedProgress(tasks);
      const members = db.projectMembers.filter((pm) => pm.projectId === p.id);
      const msgs = db.chatMessages
        .filter((m) => m.projectId === p.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const lastMessage = msgs[0] ?? null;

      const projectInvoices = db.invoices.filter(
        (inv) => inv.projectId === p.id && inv.status !== 'dibatalkan'
      );
      const unpaidAmount = projectInvoices.reduce(
        (sum, inv) => sum + Math.max(0, inv.totalAmount - inv.paidAmount),
        0
      );
      const overdueCount = projectInvoices.filter(
        (inv) => inv.status === 'terlambat'
      ).length;

      const budget = db.budgets.find((b) => b.projectId === p.id);
      const realizedSpend = db.expenses
        .filter((e) => e.projectId === p.id && e.verificationStatus !== 'voided')
        .reduce((sum, e) => sum + e.amount, 0);

      return {
        ...p,
        progress,
        memberCount: members.length,
        lastMessage,
        unreadCount: msgs.filter((m) => m.senderId !== user.id).length,
        unpaidAmount: canSeeFinance ? unpaidAmount : null,
        overdueCount: canSeeFinance ? overdueCount : 0,
        budgetTotal: canSeeFinance || user.role === 'supervisor' || user.role === 'procurement'
          ? (budget?.totalAmount ?? p.totalBudget)
          : null,
        realizedSpend: canSeeFinance || user.role === 'supervisor' || user.role === 'procurement'
          ? realizedSpend
          : null,
      };
    });

    const activeProjects = enriched.filter((p) => p.status === 'berjalan').length;
    const totalUnpaidInvoices = canSeeFinance
      ? enriched.reduce((sum, p) => sum + (p.unpaidAmount ?? 0), 0)
      : null;

    const monthlySpend =
      user.role === 'staff'
        ? null
        : db.expenses
            .filter(
              (e) =>
                e.verificationStatus !== 'voided' &&
                e.expenseDate.startsWith(currentMonth) &&
                visibleProjects.some((vp) => vp.id === e.projectId)
            )
            .reduce((sum, e) => sum + e.amount, 0);

    return NextResponse.json({
      projects: enriched,
      summary: {
        activeProjects,
        totalUnpaidInvoices,
        monthlySpend,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requirePermission('project:create');
    const body = await req.json();

    const name = String(body?.name || '').trim();
    const clientName = String(body?.clientName || '').trim();
    const location = String(body?.location || '').trim();
    const description = String(body?.description || '').trim();
    const totalBudget = Math.max(0, Math.round(Number(body?.totalBudget) || 0));
    const startDate = String(body?.startDate || new Date().toISOString().slice(0, 10));
    const targetEndDate = String(body?.targetEndDate || '');

    if (!name || !clientName) {
      return NextResponse.json(
        { error: 'Nama project dan nama klien wajib diisi.' },
        { status: 400 }
      );
    }

    const words = name.split(/\s+/).filter(Boolean);
    const initials =
      words.length >= 2
        ? (words[0][0] + words[1][0]).toUpperCase()
        : name.slice(0, 2).toUpperCase();

    const colors = ['#047857', '#1D4ED8', '#7C3AED', '#B45309', '#0F766E'];
    const avatarColor = colors[Math.floor(Math.random() * colors.length)];

    const project = await mutateDB((db) => {
      const id = createId('prj');
      const code = `PRJ-${String(db.projects.length + 1).padStart(3, '0')}`;
      const now = new Date().toISOString();

      const newProj = {
        id,
        code,
        name,
        initials,
        avatarColor,
        clientName,
        location,
        description,
        status: 'berjalan' as const,
        startDate,
        targetEndDate,
        totalBudget,
        createdBy: user.id,
        createdAt: now,
        updatedAt: now,
      };
      db.projects.unshift(newProj);

      // Add creator as member
      db.projectMembers.push({
        id: createId('pm'),
        projectId: id,
        userId: user.id,
        projectRole: user.role,
        canApproveExpense: true,
        joinedAt: now,
      });

      // Initialize project budget
      db.budgets.push({
        id: createId('bdg'),
        projectId: id,
        totalAmount: totalBudget,
        warningThresholdPercent: db.financeSettings.budgetWarningPercent,
        categories: [
          { category: 'Material', allocatedAmount: Math.round(totalBudget * 0.5) },
          { category: 'Upah Tenaga Kerja', allocatedAmount: Math.round(totalBudget * 0.3) },
          { category: 'Operasional', allocatedAmount: Math.round(totalBudget * 0.2) },
        ],
        revisions: [],
        updatedAt: now,
      });

      // Default initial task so weighted progress works cleanly
      db.tasks.push({
        id: createId('tsk'),
        projectId: id,
        title: 'Persiapan & Mobilisasi Awal',
        description: 'Tahap persiapan awal project',
        stageName: 'Tahap 1: Persiapan',
        weightPercent: 100,
        progressPercent: 0,
        status: 'pending',
        targetDate: targetEndDate || startDate,
        createdAt: now,
        updatedAt: now,
      });

      pushAuditLog(db, {
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'PROJECT_CREATE',
        entityType: 'project',
        entityId: id,
        summary: `Membuat project baru: ${name} (${code}) dengan anggaran Rp ${totalBudget.toLocaleString('id-ID')}`,
        afterData: newProj,
      });

      return newProj;
    });

    realtimeBus.emit('projects:updated', { projectId: project.id });
    return NextResponse.json({ project }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
