export function formatRupiah(amount: number): string {
  const safe = Math.round(Number(amount) || 0);
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatCompactRupiah(amount: number): string {
  const safe = Math.round(Number(amount) || 0);
  const abs = Math.abs(safe);
  const sign = safe < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    const val = (abs / 1_000_000_000).toFixed(1).replace('.', ',');
    return `${sign}${val.endsWith(',0') ? val.slice(0, -2) : val} M`;
  }
  if (abs >= 1_000_000) {
    const val = (abs / 1_000_000).toFixed(1).replace('.', ',');
    return `${sign}${val.endsWith(',0') ? val.slice(0, -2) : val} jt`;
  }
  if (abs >= 1_000) {
    return `${sign}${Math.round(abs / 1_000)} rb`;
  }
  return `${sign}Rp ${abs}`;
}

export function formatDateID(dateStr: string): string {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatTimeShort(isoStr: string): string {
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const isSameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();

  if (isSameDay) {
    return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (
    d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate()
  ) {
    return 'Kemarin';
  }
  return new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short' }).format(d);
}

export function calculateWeightedProgress(
  tasks: Array<{ weightPercent: number; progressPercent: number }>
): number {
  if (!tasks || tasks.length === 0) return 0;
  const totalWeight = tasks.reduce((acc, t) => acc + (Number(t.weightPercent) || 0), 0);
  if (totalWeight <= 0) {
    const avg = tasks.reduce((acc, t) => acc + (Number(t.progressPercent) || 0), 0) / tasks.length;
    return Math.round(avg);
  }
  const weightedSum = tasks.reduce(
    (acc, t) => acc + (Number(t.weightPercent) || 0) * (Number(t.progressPercent) || 0),
    0
  );
  return Math.round(weightedSum / totalWeight);
}
