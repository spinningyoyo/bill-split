import { useCallback, useEffect, useRef, useState } from 'react';
import type { Split } from './types';
import { newSplit, receiptFromParsed, scanReceipt } from './lib/api';
import { allItems } from './lib/split';
import { loadDraft, saveDraft } from './lib/storage';
import Start from './screens/Start';
import Review from './screens/Review';
import People from './screens/People';
import Assign from './screens/Assign';
import TaxTip from './screens/TaxTip';
import Summary from './screens/Summary';

export type Step = 'start' | 'review' | 'people' | 'assign' | 'tip' | 'summary';
const STEPS: Step[] = ['start', 'review', 'people', 'assign', 'tip', 'summary'];
const isStep = (x: unknown): x is Step => STEPS.includes(x as Step);

export type Update = (fn: (s: Split) => Split) => void;

export default function App() {
  const initialDraft = useRef(loadDraft());
  const [split, setSplit] = useState<Split | null>(initialDraft.current?.split ?? null);
  const [step, setStep] = useState<Step>('start');
  const lastStep = useRef<Step>(isStep(initialDraft.current?.step) ? (initialDraft.current!.step as Step) : 'review');
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Steps live in browser history so the phone's back gesture moves between screens.
  useEffect(() => {
    history.replaceState({ step: 'start' }, '');
    const onPop = (e: PopStateEvent) => setStep(isStep(e.state?.step) ? e.state.step : 'start');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const go = useCallback((next: Step) => {
    setStep(next);
    history.pushState({ step: next }, '');
    window.scrollTo(0, 0);
  }, []);
  const back = useCallback(() => history.back(), []);

  // Keep the work in progress so a refresh or closed tab doesn't lose it.
  useEffect(() => {
    if (step !== 'start') lastStep.current = step;
    saveDraft(split ? { split, step: lastStep.current } : null);
  }, [split, step]);

  const update: Update = useCallback((fn) => setSplit((s) => (s ? fn(s) : s)), []);

  const replaceDraft = () =>
    !split || allItems(split).length === 0 || confirm('Start a new split? The one in progress will be replaced.');

  const begin = (s: Split, at: Step) => {
    setError(null);
    lastStep.current = at;
    setSplit(s);
    go(at);
  };

  const onScan = async (file: File) => {
    if (!replaceDraft()) return;
    setError(null);
    setScanning(true);
    try {
      begin(newSplit(receiptFromParsed(await scanReceipt(file))), 'review');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong reading the receipt.');
    } finally {
      setScanning(false);
    }
  };

  const finish = () => {
    setSplit(null);
    go('start');
  };

  const props = { go, back, update, finish };
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col bg-ground">
      {step === 'start' || !split ? (
        <Start
          draft={split && allItems(split).length > 0 ? split : null}
          draftStep={lastStep.current}
          scanning={scanning}
          error={error}
          onScan={onScan}
          onManual={() => replaceDraft() && begin(newSplit(), 'review')}
          onResume={() => go(lastStep.current)}
          onOpen={(s) => replaceDraft() && begin(s, 'summary')}
          onError={setError}
        />
      ) : step === 'review' ? (
        <Review split={split} {...props} />
      ) : step === 'people' ? (
        <People split={split} {...props} />
      ) : step === 'assign' ? (
        <Assign split={split} {...props} />
      ) : step === 'tip' ? (
        <TaxTip split={split} {...props} />
      ) : (
        <Summary split={split} {...props} />
      )}
    </div>
  );
}
