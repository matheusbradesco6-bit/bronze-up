"use client";

import { motion, useReducedMotion, type HTMLMotionProps } from "framer-motion";
import { cn } from "@/lib/utils";

type Tone = "ivory" | "sand" | "white" | "dark";
const tones: Record<Tone, string> = { ivory: "bg-ivory", sand: "bg-sand", white: "bg-white", dark: "bg-graphite text-ivory" };

interface Props extends HTMLMotionProps<"section"> { tone?: Tone; }

export function SectionShell({ tone = "ivory", className, ...props }: Props) {
  const reduceMotion = useReducedMotion();

  return <motion.section initial={false} whileInView={reduceMotion ? undefined : { y: 0 }} viewport={{ once: true, amount: 0.06 }} transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }} className={cn("py-20 sm:py-24 lg:py-32", tones[tone], className)} {...props} />;
}
