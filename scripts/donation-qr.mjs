#!/usr/bin/env node
// Writes the "Support KREDIT" UPI QR for the website at build time, so the page needs no
// third-party script. Reads DONATION_UPI_ID (and optional DONATION_NAME) from the environment;
// without them the site shows "opening soon" instead of a QR.
// Usage: node scripts/donation-qr.mjs <output-dir>
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const out = process.argv[2];
if (!out) throw new Error('Usage: donation-qr.mjs <output-dir>');
const upi = (process.env.DONATION_UPI_ID ?? '').trim();
const name = (process.env.DONATION_NAME ?? 'KREDIT').trim();

if (!upi) {
  writeFileSync(join(out, 'donate.json'), JSON.stringify({ enabled: false }));
  console.log('Donations: no DONATION_UPI_ID set, showing "opening soon".');
  process.exit(0);
}
if (!/^[\w.-]{2,256}@[a-zA-Z]{2,64}$/.test(upi)) throw new Error(`Not a UPI ID: ${upi}`);

// qrcode is already a dependency of the app; resolve it from there.
const require = createRequire(new URL('../apps/mobile/package.json', import.meta.url));
const QRCode = require('qrcode');
const link = `upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(name)}&cu=INR&tn=${encodeURIComponent('Support KREDIT')}`;
const svg = await QRCode.toString(link, {
  type: 'svg',
  errorCorrectionLevel: 'M',
  margin: 2,
  color: { dark: '#102A43', light: '#FFFFFF' },
});
writeFileSync(join(out, 'donate.svg'), svg);
writeFileSync(join(out, 'donate.json'), JSON.stringify({ enabled: true, upi, name }));
console.log(`Donations: QR written for ${upi}.`);
