import { TICKET_STATUS, type TicketStatus } from '@property-ops/shared';

const STATUS_CONFIG: Record<TicketStatus, { label: string; symbol: string; classes: string }> = {
  [TICKET_STATUS.PENDING]: {
    label: 'Pending',
    symbol: '○',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  [TICKET_STATUS.IN_PROGRESS]: {
    label: 'In Progress',
    symbol: '◐',
    classes: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  [TICKET_STATUS.COMPLETED]: {
    label: 'Completed',
    symbol: '●',
    classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
};

export function StatusBadge({ status }: { status: TicketStatus }) {
  const cfg = STATUS_CONFIG[status];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${cfg.classes}`}
    >
      <span aria-hidden="true">{cfg.symbol}</span>
      <span>{cfg.label}</span>
    </span>
  );
}
