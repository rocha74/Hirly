import { createContext, useContext } from 'react';
import type { ExtractedCV } from '../services/cvParser';
export const OptionalCvFlowContext = createContext<
  { complete(hasCv: boolean, extracted?: ExtractedCV): void } | undefined
>(undefined);
export const useOptionalCvFlow = () => useContext(OptionalCvFlowContext);
