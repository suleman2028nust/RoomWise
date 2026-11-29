'use client';

import React from 'react';
import { MotionConfig } from 'framer-motion';
import { useRoomStore } from '@/store/roomStore';

export default function MotionProvider({ children }: { children: React.ReactNode }) {
  const reducedMotion = useRoomStore((s) => s.settings.reducedMotion);
  return (
    <MotionConfig reducedMotion={reducedMotion ? 'always' : 'user'}>
      {children}
    </MotionConfig>
  );
}
