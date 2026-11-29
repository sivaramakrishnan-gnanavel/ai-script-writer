import { ChevronDown } from "lucide-react";

export function Dropdown({ children, ...props }) {
  return (
    <span className="studio-dropdown">
      <select {...props}>{children}</select>
      <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />
    </span>
  );
}
