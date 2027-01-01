// Ends the site-wide promo automatically.
// Prices in products.json are the discounted prices while settings.promo is on.
// Once settings.promo.endsAt has passed, this script (run before every build)
// puts every product back on its pre-discount price and switches the promo off,
// so the site, Google data, the Merchant/Facebook feeds and the cart all move
// together. In CI it only changes the checked-out copy; commit the result once
// so the repo matches the live site.
// A product's "next" object holds what replaces its fields at that moment
// (new price, seats, pieces, texts); its price is used as is, never divided.
// settings.promo.next does the same for settings (free delivery from 1 January).
// PROMO_NOW=2027-01-01T00:05:00+02:00 npm run build  -> test the switch early.
import { readFile, writeFile } from "node:fs/promises";

const settingsFile = "src/_data/settings.json";
const productsFile = "src/_data/products.json";

const settings = JSON.parse(await readFile(settingsFile, "utf8"));
const promo = settings.promo || {};
const now = process.env.PROMO_NOW ? Date.parse(process.env.PROMO_NOW) : Date.now();
const ends = Date.parse(promo.endsAt || "");

if (!promo.active || !Number.isFinite(ends) || now <= ends) {
  console.log(`[promo] ${promo.active ? `on until ${promo.endsAt}` : "off"}; prices unchanged.`);
  process.exit(0);
}

const pct = Number(promo.percent || 0);
const products = JSON.parse(await readFile(productsFile, "utf8"));
let changed = 0;
for (const p of products) {
  if (p.next) {
    Object.assign(p, p.next);
    delete p.next;
    delete p.promo_original;
    changed += 1;
    continue;
  }
  const price = Number(p.price || 0);
  if (!price || p.promo_excluded) { delete p.promo_original; continue; }
  const manual = Number(p.promo_original || 0);
  let original = manual > price ? manual : price / (1 - pct / 100);
  // Keep prices as round as the catalog uses (nearest 10 EGP).
  original = Math.round(original / 10) * 10;
  if (original !== price) { p.price = original; changed += 1; }
  delete p.promo_original;
}
// Feed and catalog titles end with "| EGP 8,000": keep them on the new price.
for (const p of products) {
  for (const key of ["catalog_title", "feed_title", "catalog_title_en", "feed_title_en"]) {
    if (p[key]) p[key] = p[key].replace(/EGP [\d,]+$/, `EGP ${Number(p.price || 0).toLocaleString("en-US")}`);
  }
  // Google descriptions that quote the base price follow it too.
  const shown = Number(p.price || 0).toLocaleString("en-US");
  if (p.seo_description) p.seo_description = p.seo_description.replace(/\d[\d,]*(?= جنيه)/, shown);
  if (p.seo_description_en) p.seo_description_en = p.seo_description_en.replace(/(?<=EGP )\d[\d,]*\d/, shown);
}
Object.assign(settings, promo.next || {});
delete promo.next;
promo.active = false;

await writeFile(productsFile, `${JSON.stringify(products, null, 2)}\n`);
await writeFile(settingsFile, `${JSON.stringify(settings, null, 2)}\n`);
console.log(`[promo] ended ${promo.endsAt}: ${changed} products back on pre-discount prices, promo switched off.`);
