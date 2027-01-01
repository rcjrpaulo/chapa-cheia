// Runs the search in slices, so that the phone keeps answering, and remembers the plans of this visit.
import { searchPlan } from '../domain/optimizer.js';

const SLICE = 14; // milliseconds of work between two breaths of the screen
const KEPT = 20;
const plans = new Map();

/** The plan already calculated for the same pieces, sheet, blade and offcuts, if any. */
export const knownPlan = job => plans.get(JSON.stringify(job));

/** Resolves to the plan, or to null when `isWanted()` stops being true (the person left the screen). */
export async function runPlan(job, { onProgress, isWanted }) {
  const search = searchPlan(job);
  for (;;) {
    const start = performance.now();
    let step;
    do step = search.next();
    while (!step.done && performance.now() - start < SLICE);
    if (step.done) {
      if (plans.size >= KEPT) plans.delete(plans.keys().next().value);
      plans.set(JSON.stringify(job), step.value);
      return step.value;
    }
    onProgress(step.value);
    await new Promise(resolve => setTimeout(resolve, 0));
    if (!isWanted()) return null;
  }
}
