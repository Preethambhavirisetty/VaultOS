import type { HTMLAttributes } from "react";
export default function GlassCard({
  as: Surface = "article",
  className = "",
  ...props
}: HTMLAttributes<HTMLElement> & { as?: "article" | "div" }) {
  return <Surface {...props} className={"glassCard " + className} />;
}
