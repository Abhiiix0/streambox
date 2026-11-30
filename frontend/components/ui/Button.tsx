import type { ComponentProps } from "react";
import { buttonStyles } from "./button-styles";

type ButtonProps = ComponentProps<"button"> & {
  variant?: Parameters<typeof buttonStyles>[0];
};

export function Button({
  variant,
  className = "",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`${buttonStyles(variant)} ${className}`}
      {...props}
    />
  );
}
