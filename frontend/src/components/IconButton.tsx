import type { ButtonHTMLAttributes, ReactNode } from "react";

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  label: string;
  title?: string;
  icon: ReactNode;
}

export function IconButton({
  active = false,
  label,
  title,
  icon,
  type = "button",
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      className="icon-btn"
      aria-pressed={active}
      aria-label={title || label}
      title={title || label}
      {...rest}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
