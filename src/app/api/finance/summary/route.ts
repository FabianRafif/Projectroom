import { NextRequest, NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-utils';
import { requirePermission } from '@/lib/auth';
import { readDB } from '@/lib/db';

export async function GET(req: NextRequest) {
  try {
    await requirePermission('finance:dashboard');
    const db = readDB();
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get('projectId') || '';
    const startDate = searchParams.get('startDate') || '';
    const endDate = searchParams.get('endDate') || '';

    const validPayments = db.payments.filter(
      (p) =>
        p.verificationStatus === 'verified' &&
        (!projectId || p.projectId === projectId) &&
        (!startDate || p.paymentDate >= startDate) &&
        (!endDate || p.paymentDate <= endDate)
    );

    const validExpenses = db.expenses.filter(
      (e) =>
        e.verificationStatus !== 'voided' &&
        (!projectId || e.projectId === projectId) &&
        (!startDate || e.expenseDate >= startDate) &&
        (!endDate || e.expenseDate <= endDate)
    );

    const totalIncome = validPayments.reduce((s, p) => s + p.amount, 0);
    const totalExpense = validExpenses.reduce((s, e) => s + e.amount, 0);

    const openingBalanceTotal = db.cashAccounts
      .filter((a) => a.isActive)
      .reduce((s, a) => s + a.openingBalance, 0);

    const validCashTx = db.cashTransactions.filter(
      (t) =>
        t.status === 'valid' &&
        (!projectId || t.projectId === projectId) &&
        (!startDate || t.txDate >= startDate) &&
        (!endDate || t.txDate <= endDate)
    );

    const cashInflow = validCashTx
      .filter((t) => t.txType === 'income')
      .reduce((s, t) => s + t.amount, 0);
    const cashOutflow = validCashTx
      .filter((t) => t.txType === 'expense')
      .reduce((s, t) => s + t.amount, 0);

    const overallBalance = openingBalanceTotal + cashInflow - cashOutflow;

    const activeInvoices = db.invoices.filter(
      (i) => i.status !== 'dibatalkan' && (!projectId || i.projectId === projectId)
    );
    const totalReceivables = activeInvoices.reduce(
      (s, i) => s + Math.max(0, i.totalAmount - i.paidAmount),
      0
    );
    const unpaidInvoicesCount = activeInvoices.filter(
      (i) => i.totalAmount > i.paidAmount
    ).length;
    const overdueInvoicesCount = activeInvoices.filter(
      (i) => i.status === 'terlambat'
    ).length;

    const payables = db.expenses
      .filter(
        (e) =>
          e.verificationStatus !== 'voided' &&
          e.isPayable &&
          e.amount > e.paidAmount &&
          (!projectId || e.projectId === projectId)
      );
    const totalPayables = payables.reduce(
      (s, e) => s + (e.amount - e.paidAmount),
      0
    );

    const pendingRequests = db.expenseRequests.filter(
      (r) =>
        (r.approvalStatus === 'menunggu_persetujuan' ||
          r.approvalStatus === 'menunggu_owner') &&
        (!projectId || r.projectId === projectId)
    );
    const pendingApprovalCount = pendingRequests.length;
    const pendingApprovalAmount = pendingRequests.reduce(
      (s, r) => s + r.estimatedAmount,
      0
    );

    // Per-project breakdown
    const projectSummaries = db.projects.map((p) => {
      const budget = db.budgets.find((b) => b.projectId === p.id);
      const activeBudget = budget?.totalAmount ?? p.totalBudget;
      const projIncome = db.payments
        .filter((pay) => pay.projectId === p.id && pay.verificationStatus === 'verified')
        .reduce((s, pay) => s + pay.amount, 0);
      const projExpense = db.expenses
        .filter((exp) => exp.projectId === p.id && exp.verificationStatus !== 'voided')
        .reduce((s, exp) => s + exp.amount, 0);
      const projPending = db.expenseRequests
        .filter(
          (r) =>
            r.projectId === p.id &&
            (r.approvalStatus === 'menunggu_persetujuan' || r.approvalStatus === 'menunggu_owner')
        )
        .reduce((s, r) => s + r.estimatedAmount, 0);
      const budgetUsedPercent = activeBudget > 0 ? Math.round((projExpense / activeBudget) * 100) : 0;

      return {
        projectId: p.id,
        projectName: p.name,
        code: p.code,
        status: p.status,
        activeBudget,
        realizedExpense: projExpense,
        remainingBudget: activeBudget - projExpense,
        pendingRequestsAmount: projPending,
        budgetUsedPercent,
        totalIncome: projIncome,
        netCashflow: projIncome - projExpense,
      };
    });

    const totalBudgetAll = projectSummaries.reduce((s, p) => s + p.activeBudget, 0);
    const totalExpenseAll = projectSummaries.reduce((s, p) => s + p.realizedExpense, 0);
    const budgetUsagePercent =
      totalBudgetAll > 0 ? Math.round((totalExpenseAll / totalBudgetAll) * 100) : 0;

    const topExpenseProject =
      [...projectSummaries].sort((a, b) => b.realizedExpense - a.realizedExpense)[0] ?? null;

    // Expense by category for charts
    const categoryMap = new Map<string, number>();
    for (const exp of validExpenses) {
      categoryMap.set(exp.category, (categoryMap.get(exp.category) || 0) + exp.amount);
    }
    const expenseByCategory = Array.from(categoryMap.entries()).map(([category, amount]) => ({
      category,
      amount,
    }));

    return NextResponse.json({
      kpis: {
        totalIncome,
        totalExpense,
        overallBalance,
        openingBalanceTotal,
        totalReceivables,
        totalPayables,
        unpaidInvoicesCount,
        overdueInvoicesCount,
        pendingApprovalCount,
        pendingApprovalAmount,
        budgetUsagePercent,
        totalBudgetAll,
        topExpenseProject,
      },
      projectSummaries,
      expenseByCategory,
      cashAccounts: db.cashAccounts,
      cashTransactions: validCashTx.sort((a, b) => b.txDate.localeCompare(a.txDate)),
      payables: payables.map((e) => ({
        ...e,
        projectName: db.projects.find((p) => p.id === e.projectId)?.name || '-',
        remainingPayable: e.amount - e.paidAmount,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
