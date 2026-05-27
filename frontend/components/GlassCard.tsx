import { forwardRef } from "react";

import { cn } from "@/lib/cn";

type Props = React.HTMLAttributes<HTMLDivElement> & {
  strong?: boolean;
};

export const GlassCard = forwardRef<HTMLDivElement, Props>(
  ({ className, strong, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(strong ? "glass-strong" : "glass", "rounded-2xl", className)}
      {...props}
    />
  ),
);
GlassCard.displayName = "GlassCard";
