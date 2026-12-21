import { animate, useReducedMotion } from "framer-motion";
import { useEffect, useRef } from "react";
export const money = (cents: number | null | undefined) =>
  cents == null
    ? "—"
    : new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
      }).format(cents / 100);
export function Amount({ value }: { value: number | null }) {
  const ref = useRef<HTMLElement>(null),
    previous = useRef(0),
    reduced = useReducedMotion();
  useEffect(() => {
    if (value == null || reduced) return;
    const anim = animate(previous.current, value, {
      duration: 0.35,
      onUpdate: (v) => {
        if (ref.current) ref.current.textContent = money(Math.round(v));
      },
    });
    previous.current = value;
    return () => anim.stop();
  }, [value, reduced]);
  return <strong ref={ref}>{money(value)}</strong>;
}
