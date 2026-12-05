import { createContext } from 'react';
import type { Job } from '../types';
export const ApplicationFlowContext = createContext<{
  openApplication(job: Job, source: string): Promise<boolean>;
} | null>(null);
