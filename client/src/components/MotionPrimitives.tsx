import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';

export const PageTransition: React.FC<{ children: React.ReactNode; routeKey: string; className?: string }> = ({
  children,
  routeKey,
  className = '',
}) => {
  const reduced = useReducedMotion();
  if (reduced) {
    return <div className={className}>{children}</div>;
  }
  return (
    <motion.div
      key={routeKey}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

export const FadeInSection: React.FC<{
  children: React.ReactNode;
  className?: string;
  delay?: number;
}> = ({ children, className = '', delay = 0 }) => {
  const reduced = useReducedMotion();
  if (reduced) {
    return <div className={className}>{children}</div>;
  }
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.4, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

export const SkeletonCard: React.FC<{ lines?: number; className?: string }> = ({ lines = 3, className = '' }) => (
  <div
    className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 animate-pulse ${className}`}
  >
    <div className="h-4 w-1/3 rounded-lg bg-slate-200 dark:bg-slate-800" />
    {Array.from({ length: lines }).map((_, idx) => (
      <div
        key={idx}
        className={`h-3 rounded-lg bg-slate-200/80 dark:bg-slate-800/80 ${idx === lines - 1 ? 'w-2/3' : 'w-full'}`}
      />
    ))}
  </div>
);

export const SkeletonList: React.FC<{ count?: number; className?: string }> = ({ count = 3, className = '' }) => (
  <div className={`space-y-3 ${className}`}>
    {Array.from({ length: count }).map((_, idx) => (
      <SkeletonCard key={idx} lines={2} />
    ))}
  </div>
);

export const DoubtConnectLoader: React.FC<{ label?: string }> = ({ label = 'Loading DoubtConnect...' }) => (
  <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 gap-3 px-4">
    <div className="relative flex items-center justify-center w-12 h-12 rounded-2xl bg-indigo-600 text-white font-bold text-lg shadow-sm">
      DC
      <span className="absolute -inset-1 rounded-2xl border-2 border-indigo-500/40 animate-ping" />
    </div>
    <p className="text-sm font-medium tracking-tight">{label}</p>
  </div>
);
