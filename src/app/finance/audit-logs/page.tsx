'use client';

import React, { useEffect, useState } from 'react';
import { formatTimeShort } from '@/lib/format';
import { AuditLog } from '@/lib/types';

export default function FinanceAuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);

  useEffect(() => {
    fetch('/api/audit-logs', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setLogs(d.logs || []);
      });
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-[#111827]">Audit Log Sistem & Keuangan</h1>
        <p className="text-sm text-[#6B7280]">
          Catatan permanen seluruh aktivitas penting, persetujuan, perubahan anggaran, dan transaksi.
        </p>
      </div>

      <div className="bg-white border border-[#ECEEF2] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F8F9FA] text-xs text-[#6B7280] uppercase">
              <tr>
                <th className="px-5 py-3">Waktu</th>
                <th className="px-5 py-3">Aktor</th>
                <th className="px-5 py-3">Aksi</th>
                <th className="px-5 py-3">Ringkasan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEF2]">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="px-5 py-3 text-xs text-[#6B7280] whitespace-nowrap">
                    {formatTimeShort(l.createdAt)}
                  </td>
                  <td className="px-5 py-3 text-xs">
                    <div className="font-semibold text-[#111827]">{l.actorName}</div>
                    <div className="text-[#6B7280] uppercase text-[10px]">{l.actorRole}</div>
                  </td>
                  <td className="px-5 py-3">
                    <span className="px-2 py-0.5 rounded-md bg-[#F8F9FA] font-mono text-[11px] font-semibold text-[#F26B27]">
                      {l.action}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-xs text-[#111827]">{l.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
