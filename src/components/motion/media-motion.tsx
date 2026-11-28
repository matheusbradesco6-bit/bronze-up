"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface MediaMotionProps {
  children: ReactNode;
  className?: string;
  parallax?: boolean;
  delay?: number;
}

export function MediaMotion({ children, className, parallax = false, delay = 0 }: MediaMotionProps) {
  const ref = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const parallaxY = useTransform(scrollYProgress, [0, 1], [-28, 28]);

  return (
    <motion.div
      ref={ref}
      className={cn("will-change-transform", className)}
      initial={false}
      whileInView={reduceMotion ? undefined : { y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.18 }}
      transition={{ duration: 0.8, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      <motion.div style={{ y: parallax && !reduceMotion ? parallaxY : 0 }} whileHover={reduceMotion ? undefined : { scale: 1.018 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
        {children}
      </motion.div>
    </motion.div>
  );
}
