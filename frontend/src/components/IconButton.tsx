import type { ButtonHTMLAttributes, ReactNode } from "react";

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  label: string;
  icon: ReactNode;
}

export function IconButton({
  active = false,
  label,
  icon,
  type = "button",
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      className="icon-btn"
      aria-pressed={active}
      aria-label={label}
      {...rest}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
