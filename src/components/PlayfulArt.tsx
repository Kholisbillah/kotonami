import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion, type Transition } from 'framer-motion';

export const PLAYFUL_SPRING: Transition = {
  type: 'spring',
  stiffness: 420,
  damping: 28,
  mass: 0.85,
};

export const SNAPPY_SPRING: Transition = {
  type: 'spring',
  stiffness: 520,
  damping: 34,
  mass: 0.7,
};

export const SHEET_SPRING: Transition = {
  type: 'spring',
  stiffness: 380,
  damping: 34,
  mass: 0.9,
};

export const SMOOTH_EXIT: Transition = {
  duration: 0.2,
  ease: [0.22, 1, 0.36, 1],
};

export const staggerContainer = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.035,
      delayChildren: 0.02,
    },
  },
};

export const staggerItem = {
  hidden: { opacity: 0, y: 12, scale: 0.98 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: PLAYFUL_SPRING,
  },
};

/**
 * Playful rounded-square lime buddy inspired by the reference mascot.
 */
export function LimeBuddy({ className = 'w-20 h-20' }: { className?: string }) {
  return (
    <motion.svg
      viewBox="0 0 120 110"
      fill="none"
      aria-hidden="true"
      className={className}
      animate={{ y: [0, -3.5, 0] }}
      transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
    >
      {/* Cute little arms */}
      <path d="M24 62 C14 64, 12 58, 10 54" stroke="#141619" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="9" cy="52" r="3.5" fill="#141619" />
      <path d="M96 60 C106 62, 109 55, 111 50" stroke="#141619" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="111" cy="48" r="3.5" fill="#141619" />
      {/* Legs */}
      <path d="M46 92 L46 102" stroke="#141619" strokeWidth="2.6" strokeLinecap="round" />
      <ellipse cx="42" cy="103" rx="6.5" ry="3.2" fill="#141619" />
      <path d="M74 92 L74 102" stroke="#141619" strokeWidth="2.6" strokeLinecap="round" />
      <ellipse cx="78" cy="103" rx="6.5" ry="3.2" fill="#141619" />
      {/* Body */}
      <rect x="24" y="24" width="72" height="68" rx="16" fill="#EBF9B5" />
      {/* Headphones arc */}
      <path d="M28 48 C28 14, 92 14, 92 48" stroke="#141619" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="24" cy="54" r="8" fill="#EBF9B5" stroke="#141619" strokeWidth="2.2" />
      <circle cx="96" cy="54" r="9.5" fill="#EBF9B5" stroke="#141619" strokeWidth="2.2" />
      {/* Face */}
      <motion.g
        animate={{ scaleY: [1, 1, 0.12, 1, 1] }}
        transition={{ duration: 4.5, repeat: Infinity, times: [0, 0.92, 0.95, 0.98, 1] }}
        style={{ transformOrigin: '60px 56px' }}
      >
        <circle cx="49" cy="56" r="3.1" fill="#141619" />
        <circle cx="71" cy="56" r="3.1" fill="#141619" />
      </motion.g>
      <path d="M55 61 C56.5 66, 63.5 66, 65 61" stroke="#141619" strokeWidth="2.3" strokeLinecap="round" />
    </motion.svg>
  );
}

/**
 * Peaceful round butter-cream orb peeking from the bottom of a card.
 */
export function CreamOrb({ className = 'w-28 h-20' }: { className?: string }) {
  return (
    <motion.svg
      viewBox="0 0 140 90"
      fill="none"
      aria-hidden="true"
      className={className}
      animate={{ y: [0, -2.5, 0] }}
      transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
    >
      <circle cx="74" cy="62" r="46" fill="#EBF9B5" />
      <path d="M57 54 C59 59, 65 59, 67 54" stroke="#141619" strokeWidth="2.3" strokeLinecap="round" />
      <path d="M81 54 C83 59, 89 59, 91 54" stroke="#141619" strokeWidth="2.3" strokeLinecap="round" />
      <path d="M71 64 C72.5 67, 75.5 67, 77 64" stroke="#141619" strokeWidth="2.1" strokeLinecap="round" />
      {/* Tiny sparkle */}
      <path d="M22 26 L26 26 M24 24 L24 28" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="34" cy="18" r="3" fill="#FFFFFF" fillOpacity="0.85" />
    </motion.svg>
  );
}

/**
 * Playful orchid pink wedge character inspired by the middle card in the reference.
 */
export function PinkSlice({ className = 'w-24 h-20' }: { className?: string }) {
  return (
    <motion.svg
      viewBox="0 0 120 92"
      fill="none"
      aria-hidden="true"
      className={className}
      animate={{ rotate: [0, 2, -2, 0] }}
      transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
    >
      <path d="M82 64 C94 68, 100 66, 105 62" stroke="#141619" strokeWidth="2.3" strokeLinecap="round" />
      <circle cx="106" cy="61" r="4" fill="#141619" />
      <path
        d="M60 12 C86 24, 96 58, 90 92 L34 92 C28 60, 38 28, 60 12 Z"
        fill="#E940C5"
      />
      <circle cx="57" cy="49" r="2.8" fill="#141619" />
      <circle cx="70" cy="48" r="2.8" fill="#141619" />
      <path d="M61 54 C62.5 57.5, 66.5 57.5, 68 54" stroke="#141619" strokeWidth="2.1" strokeLinecap="round" />
    </motion.svg>
  );
}

/**
 * Calm/celebration hexagon buddy inspired by the bottom periwinkle card in the reference.
 */
export function HexBuddy({ className = 'w-24 h-20' }: { className?: string }) {
  return (
    <motion.svg
      viewBox="0 0 128 96"
      fill="none"
      aria-hidden="true"
      className={className}
      animate={{ y: [0, -3, 0] }}
      transition={{ duration: 3.8, repeat: Infinity, ease: 'easeInOut' }}
    >
      <path d="M32 62 C22 65, 16 60, 12 54" stroke="#141619" strokeWidth="2.3" strokeLinecap="round" />
      <circle cx="11" cy="52" r="3.8" fill="#141619" />
      <path d="M96 62 C106 65, 112 60, 116 54" stroke="#141619" strokeWidth="2.3" strokeLinecap="round" />
      <circle cx="117" cy="52" r="3.8" fill="#141619" />
      <polygon points="40,14 88,14 106,52 88,90 40,90 22,52" fill="#C6EB73" />
      <path d="M51 44 C53 49, 58 49, 60 44" stroke="#141619" strokeWidth="2.3" strokeLinecap="round" />
      <path d="M68 44 C70 49, 75 49, 77 44" stroke="#141619" strokeWidth="2.3" strokeLinecap="round" />
      <path d="M61 52 C62.5 55, 65.5 55, 67 52" stroke="#141619" strokeWidth="2" strokeLinecap="round" />
    </motion.svg>
  );
}

/**
 * Playful starburst badge (like "Hello!" in the reference).
 */
export function StarburstBadge({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ scale: 0.7, rotate: -10 }}
      animate={{ scale: 1, rotate: -4 }}
      transition={PLAYFUL_SPRING}
      className={`relative inline-flex items-center justify-center ${className}`}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full fill-limepop" aria-hidden="true">
        <polygon points="50,3 61,21 82,13 79,34 97,46 80,60 88,80 67,79 57,97 44,80 24,88 26,67 7,57 22,42 13,22 34,25" />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-display text-[11px] font-bold text-ink">
        {children}
      </span>
    </motion.div>
  );
}

/**
 * Reusable mobile-first Bottom Sheet with spring enter/exit choreography.
 * Must be rendered inside an <AnimatePresence> block.
 */
export function BottomSheet({
  onClose,
  children,
  maxWidthClass = 'max-w-[460px]',
}: {
  onClose: () => void;
  children: ReactNode;
  maxWidthClass?: string;
}) {
  const sheet = (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/25 dark:bg-black/50 p-0 sm:p-4 sm:items-center"
    >
      <motion.div
        initial={{ y: '100%', opacity: 0.9 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: '100%', opacity: 0.85 }}
        transition={SHEET_SPRING}
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${maxWidthClass} max-h-[90dvh] overflow-y-auto rounded-t-card sm:rounded-card bg-elevated text-ink-primary shadow-2xl px-5 pt-3 pb-6 pb-safe border-t border-black/5 dark:border-white/10`}
      >
        <div className="mx-auto mb-4 h-1.5 w-11 rounded-full bg-black/15 dark:bg-white/20" aria-hidden="true" />
        {children}
      </motion.div>
    </motion.div>
  );

  if (typeof document === 'undefined') return sheet;
  return createPortal(sheet, document.body);
}

/**
 * Sliding pill switcher with Framer Motion shared layoutId thumb.
 */
export function SlidingPillSwitcher<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  className = '',
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  layoutId: string;
  className?: string;
}) {
  return (
    <div
      className={`inline-flex items-center p-1 rounded-full bg-surface ${className}`}
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`relative px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
              active
                ? 'text-white dark:text-ink'
                : 'text-ink/60 dark:text-slate-400 hover:text-ink dark:hover:text-white'
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={SNAPPY_SPRING}
                className="absolute inset-0 rounded-full bg-ink dark:bg-limepop shadow-sm"
              />
            )}
            <span className="relative z-10 whitespace-nowrap">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
