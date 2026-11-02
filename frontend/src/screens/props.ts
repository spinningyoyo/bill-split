import type { Split } from '../types';
import type { Step, Update } from '../App';

export interface ScreenProps {
  split: Split;
  go: (step: Step) => void;
  back: () => void;
  update: Update;
  /** Close the split (it's already saved) and return to the start screen. */
  finish: () => void;
}
