// The home screen button "Continue reading": opens the story last read where
// the owner stopped. Android draws the button; this says where it leads.
import { placeHash, lastSpot } from './reading/store';

export const LAST_HASH = '#/last';

export function lastStoryHash(): string {
  const s = lastSpot();
  return s ? placeHash(s) : '#/library';
}
