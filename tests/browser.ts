import { existsSync } from 'node:fs';
import { chromium } from 'playwright';

/** Playwright's own browser if it is there, then $CHROME, then whatever Chrome is installed. */
export function browserOptions() {
  if (existsSync(chromium.executablePath())) return {};
  const other = [process.env.CHROME, '/opt/pw-browsers/chromium'].find((p) => p && existsSync(p));
  return other ? { executablePath: other } : { channel: 'chrome' };
}
export const launch = () => chromium.launch(browserOptions());
