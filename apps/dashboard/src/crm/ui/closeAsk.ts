/**
 * R-1314: the cross, Escape and Cancel of a form with typed words ask first. The question stands in the form itself
 * (`ask` of Sheet in kit.tsx), never in a box of the browser.
 */
import { useState } from 'react';

import { t } from '../lang/lang';
import { closeQuestion, type CloseQuestion, type CloseState } from '../logic/formTyped';
import type { SheetAsk } from './kit';

export function useCloseAsk(state: CloseState, close: () => void): { leave: () => void; ask: SheetAsk | undefined } {
  const [question, setQuestion] = useState<CloseQuestion | null>(null);
  return {
    leave: () => {
      const q = closeQuestion(state);
      if (q) setQuestion(q);
      else close();
    },
    ask: question ? { words: t(question.words, question.vars), stay: question.stay, onClose: close, onKeep: () => setQuestion(null) } : undefined,
  };
}
