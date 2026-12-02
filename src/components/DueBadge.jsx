import { dueInfo } from "../utils/dueDates";

const tones = {
  overdue: "text-rose-700 font-medium",
  today: "text-amber-700 font-medium",
  week: "text-amber-700",
  later: "text-slate-500",
  none: "text-slate-400",
  paid: "text-slate-500",
  rejected: "text-slate-400",
};

export default function DueBadge({ invoice, info = dueInfo(invoice) }) {
  const lateTone = info.bucket === "paid" && info.late > 0 ? "text-rose-600" : tones[info.bucket];
  return (
    <span
      className={`text-xs whitespace-nowrap ${lateTone}`}
      title={info.assumed && info.dueDate ? `No due date on the invoice; assuming ${info.termsDays}-day terms (${info.dueDate})` : undefined}
    >
      {info.label}
      {info.assumed && info.outstanding && info.dueDate ? "*" : ""}
    </span>
  );
}
