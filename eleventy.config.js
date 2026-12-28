import { existsSync, readFileSync } from "node:fs";

export default function (eleventyConfig) {
  eleventyConfig.addPassthroughCopy({ "src/assets": "assets" });
  // Facebook domain-verification file: copy as-is only (do not also render it
  // as a template, which produced a second copy at /yffd.../index.html).
  eleventyConfig.addPassthroughCopy({
    "src/yffd39d9g7szeziw2mfpmga9q1231t.html": "yffd39d9g7szeziw2mfpmga9q1231t.html"
  });
  eleventyConfig.ignores.add("src/yffd39d9g7szeziw2mfpmga9q1231t.html");
  // Google Search Console ownership file (keep it, or verification is lost).
  eleventyConfig.addPassthroughCopy({
    "src/google5d0c7bf136d60c83.html": "google5d0c7bf136d60c83.html"
  });
  eleventyConfig.ignores.add("src/google5d0c7bf136d60c83.html");

  // Date N days after the build (Cairo time), used for the "made to order"
  // ready date in Google data. format "date" → 2026-11-11,
  // "feed" → 2026-11-11T00:00+02:00 (Merchant Center availability_date).
  eleventyConfig.addFilter("daysFromNow", (days = 0, format = "date") => {
    const d = new Date(Date.now() + Number(days || 0) * 86400000);
    const ymd = d.toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
    return format === "feed" ? `${ymd}T00:00+02:00` : ymd;
  });

  // Server-rendered year for the footer (JS still updates it if needed).
  eleventyConfig.addGlobalData("currentYear", () => new Date().getFullYear());

  const asArray = (items) => Array.isArray(items) ? items : [];

  // Map an Arabic category slug to the matching English slug so English pages
  // never link to /en/categories/<arabic-slug>/ (those URLs do not exist).
  const categories = JSON.parse(readFileSync("src/_data/categories.json", "utf8"));
  const categoryList = Array.isArray(categories) ? categories : [];
  eleventyConfig.addFilter("categorySlugFor", (slug = "", lang = "ar") => {
    const match = categoryList.find((c) => c.slug === slug || c.slug_en === slug);
    if (!match) return slug;
    return lang === "en" ? (match.slug_en || match.slug) : match.slug;
  });

  // Keep <title> within ~60 characters: drop the brand suffix when the page
  // title is already long, instead of letting Google truncate it.
  eleventyConfig.addFilter("seoTitle", (value = "", brand = "Nestica") => {
    const clean = String(value || "")
      .replace(/ \| Nestica Egypt/g, "")
      .replace(/ \| Nestica/g, "")
      .replace(/ \| نستيكا/g, "")
      .trim();
    const full = `${clean} | ${brand}`;
    return full.length > 60 ? clean : full;
  });

  // Social preview image: WhatsApp does not reliably show .webp previews.
  // `npm run og` pre-generates 1200x630 JPG copies under /assets/images/og/;
  // use that copy when it exists, otherwise keep the original image.
  const ogPathFor = (value = "") =>
    String(value || "")
      .replace(/^\/assets\/images\//, "/assets/images/og/")
      .replace(/\.(webp|png|jpe?g)$/i, ".jpg");
  eleventyConfig.addFilter("ogImage", (value = "") => {
    const src = String(value || "");
    if (!src.startsWith("/assets/images/") || src.startsWith("/assets/images/og/")) return src;
    const jpg = ogPathFor(src);
    return existsSync(`src${jpg}`) ? jpg : src;
  });
  eleventyConfig.addFilter("isOgJpg", (value = "") =>
    String(value || "").startsWith("/assets/images/og/")
  );

  eleventyConfig.addFilter("active", (items = []) =>
    asArray(items).filter((item) => item?.is_active !== false)
  );

  eleventyConfig.addFilter("limit", (items = [], count = 0) =>
    asArray(items).slice(0, Math.max(0, Number(count) || 0))
  );

  eleventyConfig.addFilter("inSpace", (items = [], slug = "") =>
    asArray(items).filter((item) =>
      item?.is_active !== false &&
      Array.isArray(item?.spaces) &&
      item.spaces.includes(slug)
    )
  );

  eleventyConfig.addFilter("inCategory", (items = [], categoryId = "") =>
    asArray(items).filter((item) =>
      item?.is_active !== false &&
      String(item?.category_id) === String(categoryId)
    )
  );

  eleventyConfig.addFilter("offers", (items = []) =>
    asArray(items).filter((item) =>
      item?.is_active !== false &&
      Boolean(item?.is_offer) &&
      Number(item?.price || 0) > 0
    )
  );

  eleventyConfig.addFilter("byIds", (items = [], ids = []) =>
    asArray(ids)
      .map((id) => asArray(items).find((item) => String(item?.id) === String(id) && item?.is_active !== false))
      .filter(Boolean)
  );

  eleventyConfig.addFilter("sumPrice", (items = []) =>
    asArray(items).reduce((sum, item) => sum + Number(item?.price || 0), 0)
  );

  eleventyConfig.addFilter("isPast", (isoDate = "") => {
    const t = Date.parse(isoDate);
    return Number.isFinite(t) && Date.now() > t;
  });

  // Pre-discount price for the site-wide promo (settings.promo). Prices in
  // products.json are already discounted, so the original is price / (1 - pct).
  // Returns 0 (show nothing) when the promo is off or over, the product sets
  // "promo_excluded": true, or the original would not be a round figure.
  // "promo_original" on a product sets the pre-discount price by hand.
  // Responsive images: any <img> pointing at a local .webp that has -480/-960
  // siblings gets srcset + sizes, so phones download the small file. Small
  // thumbnails (width <= 160) just switch to the -480 file.
  const webpWidthCache = new Map();
  const webpWidth = (file) => {
    if (webpWidthCache.has(file)) return webpWidthCache.get(file);
    let w = 0;
    try {
      const b = readFileSync(file);
      const kind = b.toString("ascii", 12, 16);
      if (kind === "VP8X") w = 1 + b.readUIntLE(24, 3);
      else if (kind === "VP8L") w = 1 + (((b[22] & 0x3f) << 8) | b[21]);
      else if (kind === "VP8 ") w = b.readUInt16LE(26) & 0x3fff;
    } catch { w = 0; }
    webpWidthCache.set(file, w);
    return w;
  };
  eleventyConfig.addTransform("responsiveImages", function (content) {
    const out = String(this.page?.outputPath || this.outputPath || "");
    if (out && !out.endsWith(".html")) return content;
    if (typeof content !== "string" || !content.includes("<img")) return content;
    return content.replace(/<img\b[^>]*>/g, (tag) => {
      if (/\ssrcset=/.test(tag)) return tag;
      const m = tag.match(/\ssrc="(\/assets\/[^"?#]+?)\.webp"/);
      if (!m) return tag;
      const base = m[1];
      const has = (w) => existsSync(`src${base}-${w}.webp`);
      const shownW = Number((tag.match(/\swidth="(\d+)"/) || [])[1] || 0);
      if (shownW && shownW <= 160) {
        return has(480) ? tag.replace(m[0], ` src="${base}-480.webp"`) : tag;
      }
      const parts = [480, 960].filter(has).map((w) => `${base}-${w}.webp ${w}w`);
      if (!parts.length) return tag;
      const full = webpWidth(`src${base}.webp`);
      if (full > 960) parts.push(`${base}.webp ${full}w`);
      const sizes = /\sclass="[^"]*(hero|info-main-image)/.test(tag)
        ? "(max-width: 992px) 100vw, 50vw"
        : "(max-width: 576px) 100vw, (max-width: 992px) 50vw, 33vw";
      return tag.replace(/^<img\b/, `<img srcset="${parts.join(", ")}" sizes="${sizes}"`);
    });
  });

  eleventyConfig.addFilter("promoOriginal", (product = {}, promo = {}) => {
    const price = Number(product?.price || 0);
    const pct = Number(promo?.percent || 0);
    const ends = Date.parse(promo?.endsAt || "");
    if (!promo?.active || !price || !pct || product?.promo_excluded) return 0;
    if (Number.isFinite(ends) && Date.now() > ends) return 0;
    const manual = Number(product?.promo_original || 0);
    if (manual > price) return manual;
    const original = price / (1 - pct / 100);
    return Math.abs(original - Math.round(original / 10) * 10) < 0.01 ? Math.round(original) : 0;
  });

  // Cart catalog (assets/js/catalog-data.js): active products keyed by id.
  eleventyConfig.addFilter("cartCatalog", (items = []) => {
    const out = {};
    for (const p of asArray(items)) {
      if (p?.is_active === false) continue;
      out[String(p.id)] = {
        id: String(p.id),
        name_ar: p.name,
        name_en: p.name_en,
        price: Number(p.price || 0),
        image: p.main_image,
        slug_ar: p.slug,
        slug_en: p.slug_en
      };
    }
    return JSON.stringify(out).replace(/</g, "\\u003c");
  });

  // Category SEO text can say {min_price}: the cheapest active product in it.
  eleventyConfig.addFilter("fillMinPrice", (text = "", items = [], slug = "") => {
    if (!String(text).includes("{min_price}")) return text;
    const prices = asArray(items)
      .filter((p) => p?.is_active !== false && (p.category_slug === slug || p.category_slug_en === slug))
      .map((p) => Number(p.price || 0))
      .filter(Boolean);
    const min = prices.length ? Math.min(...prices) : 0;
    return String(text).replaceAll("{min_price}", min.toLocaleString("en-US"));
  });

  eleventyConfig.addFilter("featured", (items = []) =>
    asArray(items).filter((item) =>
      item?.is_active !== false && Boolean(item?.is_featured)
    )
  );

  eleventyConfig.addFilter("relatedProducts", (items = [], current = {}) =>
    asArray(items).filter((item) =>
      item?.is_active !== false &&
      String(item?.category_id) === String(current?.category_id) &&
      String(item?.id) !== String(current?.id)
    )
  );

  eleventyConfig.addFilter("deliveriesInCategory", (items = [], categoryId = "") =>
    asArray(items).filter((item) =>
      String(item?.category_id) === String(categoryId)
    )
  );

  // Landing pages: products by id list (keeps order, skips inactive/duplicates).
  eleventyConfig.addFilter("byIds", (items = [], ids = []) => {
    const map = new Map(asArray(items).filter((p) => p?.is_active !== false).map((p) => [String(p.id), p]));
    const seen = new Set();
    return asArray(ids).map(String).filter((id) => !seen.has(id) && seen.add(id)).map((id) => map.get(id)).filter(Boolean);
  });
  eleventyConfig.addFilter("byLocation", (items = [], slug = "") =>
    asArray(items).filter((item) => item?.location_slug === slug)
  );

  eleventyConfig.addFilter("deliveriesForProduct", (items = [], productId = "") =>
    asArray(items).filter((item) =>
      String(item?.product_id || "") === String(productId)
    )
  );

  eleventyConfig.addFilter("collectionProducts", (items = [], slug = "") =>
    asArray(items).filter((item) => {
      if (item?.is_active === false) return false;
      if (slug === "nestica-picks") return Boolean(item?.is_featured);
      if (slug === "small-space-solutions") {
        return Number(item?.price || 0) < 10000 &&
          ![4, 6].includes(Number(item?.category_id));
      }
      return false;
    })
  );


  eleventyConfig.addFilter("localeUrl", (value = "/", lang = "ar") => {
    let path = String(value || "/");
    if (!path.startsWith("/")) path = `/${path}`;
    if (lang === "en") {
      if (path === "/") return "/en/";
      return path.startsWith("/en/") ? path : `/en${path}`;
    }
    const clean = path.replace(/^\/en(?=\/|$)/, "");
    return clean || "/";
  });

  eleventyConfig.addFilter("switchLocaleUrl", (value = "/", targetLang = "ar") => {
    let path = String(value || "/");
    if (!path.startsWith("/")) path = `/${path}`;
    if (targetLang === "en") {
      if (path === "/") return "/en/";
      return path.startsWith("/en/") ? path : `/en${path}`;
    }
    const clean = path.replace(/^\/en(?=\/|$)/, "");
    return clean || "/";
  });

  // Free delivery offer: free in Cairo & Giza, and elsewhere once the order
  // reaches settings.delivery.freeFrom (below it, otherGovernorates per set).
  eleventyConfig.addFilter("freeDelivery", (settings = {}) =>
    !Number(settings?.delivery?.cairoGiza || 0) && Number(settings?.delivery?.freeFrom || 0) > 0
  );

  // "7 مقاعد + 2 بف" / "7 seats + 2 poufs"
  eleventyConfig.addFilter("seatsLabel", (product = {}, lang = "ar") => {
    const n = Number(product?.seats || 0);
    const p = Number(product?.poufs || 0);
    if (!n) return "";
    if (lang === "en") return `${n} seat${n > 1 ? "s" : ""}${p ? ` + ${p} pouf${p > 1 ? "s" : ""}` : ""}`;
    const seats = n === 1 ? "مقعد واحد" : n === 2 ? "مقعدين" : n <= 10 ? `${n} مقاعد` : `${n} مقعد`;
    return `${seats}${p ? ` + ${p > 1 ? `${p} ` : ""}بف` : ""}`;
  });

  eleventyConfig.addFilter("egp", (value) =>
    `${Number(value || 0).toLocaleString("en-US")} EGP`
  );

  eleventyConfig.addFilter("seoDesc", (value, fallback = "") => {
    const clean = String(value || fallback || "")
      .replace(/<[^>]*>/g, " ")
      .replace(/[\r\n\t]+/g, " ")
      .replace(/\s{2,}/g, " ")
      .trim();
    return clean.length > 160
      ? `${clean.slice(0, 157).trim()}...`
      : clean;
  });

  // Clean raw product copy (», *, **, line breaks) so it can be shown to
  // Google in meta tags, JSON-LD and the Merchant feed.
  const cleanProductText = (value = "") =>
    String(value || "")
      .replace(/<[^>]*>/g, " ")
      .replace(/\*+/g, "")
      .replace(/[»«•]/g, " ")
      .replace(/\s*\n+\s*/g, "، ")
      .replace(/(،\s*){2,}/g, "، ")
      .replace(/\s{2,}/g, " ")
      .replace(/^[،\s]+|[،\s]+$/g, "")
      .trim();
  eleventyConfig.addFilter("cleanProductText", cleanProductText);

  // Arabic search phrase per category (what people in Egypt actually type).
  const categoryKeywordAr = {
    "شمسيات": "شمسيات حدائق",
    "Swings": "مراجيح حدائق",
    "دوبار": "أثاث حدائق دوبار",
    "حديد": "أثاث حدائق حديد",
    "حديد-بأضافة-خشب": "أثاث حدائق حديد وخشب",
    "بين-باج": "بين باج خارجي",
    "سفر": "سفرة حدائق",
    "رتان": "أثاث حدائق راتان"
  };
  const keywordFor = (product = {}) =>
    categoryKeywordAr[product.category_slug] ||
    String(product.category_name || "أثاث حدائق").replace(/\s*Outdoor\s*/g, " ").trim();
  const firstSpec = (product = {}) =>
    cleanProductText(String(product.card_description || "").split(/[|•]/)[0])
      .replace(/\s*(outdoor|Outdoor)\s*/g, " ").trim();
  const arNum = (n) => Number(n || 0).toLocaleString("en-US");

  // <title> for Arabic product pages: name + main spec, else name + keyword.
  eleventyConfig.addFilter("productSeoTitleAr", (product = {}) => {
    if (product.meta_title_ar) return product.meta_title_ar;
    const name = String(product.name || "").trim();
    const spec = firstSpec(product);
    const kw = keywordFor(product);
    // The base layout appends " | Nestica" when the result stays <= 60 chars.
    const candidates = [
      spec && !name.includes(spec) ? `${name} ${spec} | ${kw}` : "",
      spec && !name.includes(spec) ? `${name} ${spec}` : "",
      `${name} | ${kw}`,
      name
    ].filter(Boolean);
    return candidates.find((c) => c.length <= 50) || candidates.find((c) => c.length <= 60) || name;
  });

  // Meta description for Arabic product pages (≈150 chars, no raw symbols).
  eleventyConfig.addFilter("productSeoDescAr", (product = {}, settings = {}) => {
    if (product.meta_description_ar) return product.meta_description_ar;
    const name = String(product.name || "").trim();
    const spec = firstSpec(product);
    const min = settings.leadTimeMinDays || 7;
    const max = settings.leadTimeMaxDays || 10;
    const parts = [
      `${name}${spec && !name.includes(spec) ? `: ${spec}` : ""}.`,
      `${keywordFor(product)} من نستيكا بسعر ${arNum(product.price)} جنيه،`,
      !Number(settings?.delivery?.cairoGiza || 0) && Number(settings?.delivery?.freeFrom || 0) > 0
        ? `تنفيذ ${min}–${max} أيام وتوصيل مجاني للقاهرة والجيزة.`
        : `تنفيذ ${min}–${max} أيام وتوصيل للقاهرة والجيزة.`
    ];
    let out = parts.join(" ");
    if (out.length > 160) out = [parts[0], parts[1].replace(/،$/, "."), ].join(" ");
    if (out.length > 160) out = `${out.slice(0, 157).trim()}...`;
    return out;
  });

  eleventyConfig.addFilter("jsonLdSafe", (value = "") =>
    String(value)
      .replace(/\\/g, "\\\\")
      .replace(/"/g, '\\"')
      .replace(/[\r\n]+/g, " ")
      .replace(/\s{2,}/g, " ")
      .trim()
  );

  eleventyConfig.addFilter("json", (value) => JSON.stringify(value));
  eleventyConfig.addFilter("urlencode", (value) =>
    encodeURIComponent(String(value ?? ""))
  );

  return {
    dir: {
      input: "src",
      includes: "_includes",
      data: "_data",
      output: "_site"
    },
    templateFormats: ["njk", "html"],
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk"
  };
}
