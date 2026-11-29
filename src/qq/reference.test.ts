import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FIXTURES, fixtureDoc } from '../testing/fixtures';
import { summarise } from './reference';

// Reference results: what the app should read from each saved QQ page.
// If one moves, follow docs/how-to.md → Reference results (never just overwrite).
describe('reference results from saved QQ pages', () => {
  for (const name of readdirSync(FIXTURES).filter((f) => f.endsWith('.html'))) {
    it(name, () => {
      const expectedFile = resolve(FIXTURES, name.replace(/\.html$/, '.expected.json'));
      expect(existsSync(expectedFile), `reference result saved for ${name}`).toBe(true);
      expect(JSON.parse(JSON.stringify(summarise(name, fixtureDoc(name))))).toEqual(JSON.parse(readFileSync(expectedFile, 'utf8')));
    });
  }
});
