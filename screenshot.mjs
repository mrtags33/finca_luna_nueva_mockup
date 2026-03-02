/**
 * screenshot.mjs — takes a full-page screenshot of a URL
 * Usage: node screenshot.mjs <url> [label]
 * Output: ./temporary screenshots/screenshot-N[-label].png
 */
import { existsSync, mkdirSync, readdirSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const url   = process.argv[2] || 'http://localhost:3000';
const label = process.argv[3] || '';

// Ensure output dir exists
const dir = join(__dirname, 'temporary screenshots');
if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

// Auto-increment N
const existing = readdirSync(dir).filter(f => /^screenshot-\d+/.test(f));
let maxN = 0;
for (const f of existing) {
  const m = f.match(/^screenshot-(\d+)/);
  if (m) maxN = Math.max(maxN, parseInt(m[1]));
}
const n = maxN + 1;
const filename = label ? `screenshot-${n}-${label}.png` : `screenshot-${n}.png`;
const out = join(dir, filename);

// Try puppeteer first, fall back to Chrome headless CLI
async function tryPuppeteer() {
  const { default: puppeteer } = await import('puppeteer');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
  await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });
  // Wait for fonts
  await new Promise(r => setTimeout(r, 1500));
  await page.screenshot({ path: out, fullPage: true });
  await browser.close();
  return out;
}

async function tryChromeHeadless() {
  const chromePaths = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium-browser',
  ];
  for (const cp of chromePaths) {
    if (existsSync(cp)) {
      execSync(
        `"${cp}" --headless=new --screenshot="${out}" --window-size=1440,900 --hide-scrollbars "${url}"`,
        { stdio: 'pipe' }
      );
      return out;
    }
  }
  throw new Error('No Chrome/Chromium found');
}

try {
  await tryPuppeteer();
} catch {
  try {
    await tryChromeHeadless();
  } catch (e) {
    console.error('Screenshot failed:', e.message);
    process.exit(1);
  }
}

console.log(`✓ Screenshot saved: ${out}`);
