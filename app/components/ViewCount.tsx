import { Eye } from "lucide-react";

export default function ViewCount({
  views,
  className = "",
}: {
  views?: number | null;
  className?: string;
}) {
  if (!views) return null;

  return (
    <span
      className={`theme-copy inline-flex items-center gap-1.5 ${className}`}
    >
      <Eye size={16} aria-hidden="true" />
      {views.toLocaleString("en-US")} {views === 1 ? "view" : "views"}
    </span>
  );
}
