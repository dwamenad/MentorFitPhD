import type { ReactNode } from 'react';
import { MotionConfig, motion } from 'motion/react';

export default function WorkspaceFrame({ children, onboarding = false }: {
  children: ReactNode;
  onboarding?: boolean;
}) {
  return <MotionConfig reducedMotion="user">
    <motion.div initial={onboarding ? { opacity: 0, y: 20 } : false}
      animate={onboarding ? { opacity: 1, y: 0 } : { opacity: 1 }}>
      {children}
    </motion.div>
  </MotionConfig>;
}
