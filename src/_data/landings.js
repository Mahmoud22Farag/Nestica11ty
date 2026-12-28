// Arabic landing pages for high-intent Google searches.
// Every price, count and range is computed from products.json / deliveries.json /
// settings.json at build time, so the pages never drift from the catalog.
import { readFileSync } from "node:fs";

const read = (file) =>
  JSON.parse(readFileSync(new URL(`./${file}`, import.meta.url), "utf8"));

const fmt = (n) => Number(n || 0).toLocaleString("en-US");

export default function () {
  const settings = read("settings.json");
  const products = read("products.json").filter((p) => p.is_active !== false);
  const deliveries = read("deliveries.json");

  const lead = `${settings.leadTimeMinDays}–${settings.leadTimeMaxDays}`;
  const cairoGiza = fmt(settings.delivery.cairoGiza);
  const other = fmt(settings.delivery.otherGovernorates);
  const free = !Number(settings.delivery.cairoGiza) && Number(settings.delivery.freeFrom || 0) > 0;
  const freeFrom = fmt(settings.delivery.freeFrom || 0);
  const deposit = settings.payment.depositPercent;
  const warrantyYears = Number(settings.warranty.years) || 0;
  const warranty = warrantyYears === 1 ? "سنة" : warrantyYears === 2 ? "سنتين" : `${warrantyYears} سنين`;
  const promo = settings.promo && settings.promo.active
    ? `الأسعار المعروضة بعد خصم ${settings.promo.percent}% ساري لحد ${new Date(settings.promo.endsAt).toLocaleDateString("ar-EG", { day: "numeric", month: "long", timeZone: "Africa/Cairo" })}.`
    : "";

  const range = (items) => {
    const prices = items.map((p) => Number(p.price) || 0).filter(Boolean);
    return prices.length
      ? { min: Math.min(...prices), max: Math.max(...prices), minText: fmt(Math.min(...prices)), maxText: fmt(Math.max(...prices)), count: prices.length }
      : { min: 0, max: 0, minText: "0", maxText: "0", count: 0 };
  };
  const seatsOf = (p) => {
    const m = `${p.name} ${p.card_description || ""}`.match(/(\d+)\s*(أفراد|فرد|كرسي|مقاعد|مقعد)/);
    return m ? Number(m[1]) : 0;
  };
  const byPrice = (a, b) => (Number(a.price) || 0) - (Number(b.price) || 0);
  const ids = (items) => items.map((p) => p.id);

  // ---------- 1) Garden dining sets (4 / 6 / 8 people) ----------
  const dining = products
    .filter((p) => p.name.startsWith("سفرة") || p.category_slug === "سفر")
    .filter((p) => seatsOf(p) > 0)
    .sort(byPrice);
  const diningRows = [4, 6, 8]
    .map((seats) => {
      const items = dining.filter((p) => seatsOf(p) === seats);
      const r = range(items);
      return { label: `سفرة ${seats} أفراد`, anchor: `seats-${seats}`, seats, ...r, product_ids: ids(items) };
    })
    .filter((row) => row.count);
  const diningAll = range(dining);
  const rowText = (seats) => {
    const row = diningRows.find((x) => x.seats === seats);
    return row ? `من ${row.minText} لـ ${row.maxText} جنيه (${row.count} موديل)` : "حسب الطلب";
  };

  // ---------- 2) Umbrellas for cafes & restaurants ----------
  const umbrellas = products.filter((p) => p.category_slug === "شمسيات").sort(byPrice);
  const sideUmbrellas = umbrellas.filter((p) => /كانتيليفر|جانبية|Ultra/i.test(`${p.name} ${p.card_description}`));
  const centerUmbrellas = umbrellas.filter((p) => !sideUmbrellas.includes(p));
  const cafeSets = products
    .filter((p) => (p.spaces || []).includes("cafe-and-restaurant") && p.category_slug !== "شمسيات")
    .sort(byPrice);
  const umbAll = range(umbrellas);
  const umbSide = range(sideUmbrellas);
  const umbCenter = range(centerUmbrellas);
  const cafeRange = range(cafeSets);

  // ---------- 3) L-shaped garden corners ----------
  const corners = products
    .filter((p) => /ركنة|L-shape|L شكل|ركنة L|^L |\bL \(/.test(`${p.name} ${p.card_description || ""}`))
    .sort(byPrice);
  const cornerRange = range(corners);

  // ---------- 4) Region pages from real deliveries ----------
  const regionDeliveries = (slug) => deliveries.filter((d) => d.location_slug === slug);
  const productsFromDeliveries = (list) => {
    const wanted = new Set(list.map((d) => d.product_id).filter(Boolean).map(String));
    return products.filter((p) => wanted.has(String(p.id))).sort(byPrice);
  };
  const northCoast = regionDeliveries("north-coast");
  const heliopolis = regionDeliveries("heliopolis");

  // ---------- 5) Facts page ----------
  const categoryFacts = read("categories.json")
    .filter((c) => c.is_active !== false)
    .map((c) => {
      const items = products.filter((p) => p.category_slug === c.slug);
      const r = range(items);
      return { name: c.name_ar || c.name, slug: c.slug, ...r };
    })
    .filter((c) => c.count);

  const commonFaqs = [
    { q: "مدة التنفيذ كام يوم؟", a: `كل منتجات نستيكا بتتعمل بالطلب، ومدة التنفيذ ${lead} أيام من تأكيد الطلب ودفع العربون.` },
    { q: "التوصيل بكام؟", a: free ? `التوصيل مجاني للقاهرة والجيزة على أي أوردر، ولباقي المحافظات لو الأوردر ${freeFrom} جنيه أو أكتر. الأوردر الأقل من كده توصيله ${other} جنيه للطقم بره القاهرة والجيزة.` : `التوصيل ${cairoGiza} جنيه للطقم داخل القاهرة والجيزة، و${other} جنيه لباقي المحافظات. سعر التوصيل مش داخل في سعر المنتج.` },
    { q: "إزاي أطلب وأدفع؟", a: `بتبعت المنتج والمقاس واللون على واتساب، وبعد تأكيد التفاصيل بتدفع عربون ${deposit}% ويبدأ التنفيذ، والباقي عند الاستلام.` },
    { q: "فيه ضمان؟", a: `أيوه، ضمان ${warranty} على المنتجات حسب شروط صفحة الضمان.` }
  ];

  // ---------- 6) Ramadan gatherings (seasonal) ----------
  // Ramadan 1448 is expected around 8 February 2027. The order-by line only
  // shows while there is still time for made-to-order delivery.
  const ramadanStart = Date.parse("2027-02-08T00:00:00+02:00");
  const orderBy = ramadanStart - (Number(settings.leadTimeMaxDays) + 1) * 86400000;
  const orderByText = new Date(orderBy).toLocaleDateString("ar-EG", { day: "numeric", month: "long", timeZone: "Africa/Cairo" });
  const ramadanSoon = Date.now() < orderBy;
  const bigSets = products
    .filter((p) => !p.name.startsWith("سفرة") && p.category_slug !== "سفر" && p.category_slug !== "شمسيات")
    .filter((p) => seatsOf(p) >= 6 || /ركنة|L-shape|L شكل|\bL\b/.test(`${p.name} ${p.card_description || ""}`))
    .sort(byPrice);
  const bigDining = dining.filter((p) => seatsOf(p) >= 6);
  const ramadanAll = range([...bigSets, ...bigDining]);

  return [
    {
      slug: "سفرة-جاردن",
      kicker: "سفرة حدائق",
      seo_title: "سفرة جاردن 4 و6 و8 أفراد بأسعار مصر",
      h1: "سفرة جاردن 4 و6 و8 أفراد",
      meta_description: `سفرة جاردن وطقم سفرة خارجي للحديقة والروف من نستيكا: 4 أفراد ${rowText(4).split(" (")[0]}، 6 و8 أفراد. تنفيذ ${lead} أيام ${free ? "وتوصيل مجاني للقاهرة والجيزة" : "وتوصيل القاهرة والجيزة"}.`.slice(0, 158),
      image: (dining[0] || {}).main_image,
      answer: `سعر سفرة الجاردن عند نستيكا بيبدأ من ${diningAll.minText} جنيه ويوصل لـ ${diningAll.maxText} جنيه حسب عدد الأفراد والخامة. سفرة 4 أفراد ${rowText(4)}، و6 أفراد ${rowText(6)}، و8 أفراد ${rowText(8)}. ${promo}`.trim(),
      intro: [
        "السفرة الخارجية هي أكتر قطعة بتتستخدم في الجاردن والروف والساحل، لأنها المكان اللي العيلة بتتجمع عليه في الأكل والسهر. علشان كده الاختيار الصح بيبدأ من عدد الأفراد اللي هيقعدوا عليها فعلاً، مش من الشكل بس.",
        "سفر نستيكا معمولة لاستخدام خارجي: هيكل معدن مدهون إلكتروستاتيك أو معدن مجلفن ضد الصدا، وكراسي دوبار أو راتان أو معدن، وأسطح ترابيزات تقدر تغيرها لخشب أو زجاج أو رخام حسب الموديل. الألوان والمقاسات قابلة للتعديل، والسعر النهائي بيتأكد قبل التنفيذ.",
        `لو مساحتك صغيرة (بلكونة أو تراس) سفرة 4 أفراد كفاية. للجاردن العادي أو الروف العائلي سفرة 6 أفراد هي الاختيار الأشهر. ولو عندك فيلا أو شاليه في الساحل وبتستقبل ضيوف كتير، سفرة 8 أفراد بتوفر مساحة أكل حقيقية. ولو هتحط شمسية فوق السفرة، اختار ترابيزة فيها فتحة شمسية أو شمسية جانبية.`
      ],
      table: { caption: "أسعار سفرة الجاردن حسب عدد الأفراد", head: ["المقاس", "السعر يبدأ من", "لحد", "عدد الموديلات"], rows: diningRows },
      groups: diningRows.map((row) => ({ title: row.label, anchor: row.anchor, product_ids: row.product_ids })),
      related: [
        { label: "كل السفر", href: "/categories/سفر/" },
        { label: "شمسيات حدائق", href: "/categories/شمسيات/" },
        { label: "أثاث روف", href: "/spaces/roof/" },
        { label: "تسليمات حقيقية", href: "/real-deliveries/" }
      ],
      faqs: [
        { q: "سعر سفرة جاردن 6 أفراد كام؟", a: `سفرة 6 أفراد ${rowText(6)}. السعر بيختلف حسب الخامة (معدن، دوبار، راتان) ونوع سطح الترابيزة.` },
        { q: "أنهي أحسن للسفرة الخارجية: دوبار ولا راتان ولا معدن؟", a: "المعدن المجلفن أو المدهون إلكتروستاتيك هو الأقوى قدام الشمس والرطوبة. الدوبار خفيف ومريح وشكله هادي، والراتان مناسب للأماكن المغطاة جزئيًا. في الساحل الأفضل معدن مجلفن مع قماش ووتر بروف." },
        { q: "ينفع أغير مقاس الترابيزة أو اللون؟", a: "أيوه، أغلب الموديلات ينفع يتغير فيها اللون وسطح الترابيزة، وبعض المقاسات قابلة للتعديل. التعديل بيتسعّر ويتأكد معاك قبل التنفيذ." },
        ...commonFaqs
      ],
      whatsapp: "عاوز أسعار سفرة جاردن، عدد الأفراد:"
    },
    {
      slug: "شمسيات-كافيهات-ومطاعم",
      kicker: "شمسيات تجارية",
      seo_title: "شمسيات كافيهات ومطاعم وأثاث كافيهات خارجي",
      h1: "شمسيات كافيهات ومطاعم",
      meta_description: `شمسيات كافيهات ومطاعم جانبية ووسطية من ${umbAll.minText} جنيه، وأطقم كافيهات خارجية. خصم كمية لـ3 شماسي أو أكتر ومعاينة مجانية. تنفيذ ${lead} أيام.`.slice(0, 158),
      image: (sideUmbrellas[0] || umbrellas[0] || {}).main_image,
      answer: `أسعار شمسيات الكافيهات عند نستيكا من ${umbAll.minText} لـ ${umbAll.maxText} جنيه للشمسية: الشمسية الوسطية (سنتر) من ${umbCenter.minText} جنيه، والجانبية (كانتيليفر) من ${umbSide.minText} جنيه. ولو طلبت 3 شماسي أو أكتر ليك خصم كمية ومعاينة مجانية للمكان. ${promo}`.trim(),
      intro: [
        "في الكافيه أو المطعم، الشمسية مش ديكور بس: هي اللي بتخلّي الترابيزات الخارجية تشتغل في عز الضهر، وبتفرق في عدد الزباين اللي يقعدوا برة. علشان كده محتاجة هيكل يستحمل الفتح والقفل كل يوم والهوا.",
        "عندنا نوعين أساسيين. الشمسية الوسطية (سنتر) بتتحط في نص الترابيزة أو على قاعدة مستقلة، أرخص ومناسبة لترابيزة 4 أفراد. والشمسية الجانبية (كانتيليفر) عمودها على الجنب، فبتغطي ترابيزة كاملة أو جلسة من غير عمود في النص، وبتتلف وتميل حسب اتجاه الشمس، ودي الأنسب للتراسات الكبيرة والكافيهات.",
        `لتجهيز كافيه كامل، اختار الشماسي مع أطقم الكراسي والترابيزات من نفس الخامة علشان الشكل يبقى موحد. أطقم الكافيهات الخارجية عندنا من ${cafeRange.minText} جنيه. ابعت صورة أو مخطط المكان وعدد الترابيزات، والفريق هيقترح التوزيع والعدد ويبعتلك عرض سعر للكمية.`
      ],
      table: {
        caption: "أسعار الشمسيات حسب النوع",
        head: ["النوع", "السعر يبدأ من", "لحد", "عدد الموديلات"],
        rows: [
          { label: "شمسية وسطية (سنتر)", anchor: "center", ...umbCenter },
          { label: "شمسية جانبية (كانتيليفر)", anchor: "side", ...umbSide }
        ].filter((r) => r.count)
      },
      groups: [
        { title: "شمسيات جانبية (كانتيليفر)", anchor: "side", product_ids: ids(sideUmbrellas) },
        { title: "شمسيات وسطية (سنتر)", anchor: "center", product_ids: ids(centerUmbrellas) },
        { title: "أطقم كافيهات ومطاعم خارجية", anchor: "cafe-sets", product_ids: ids(cafeSets) }
      ].filter((g) => g.product_ids.length),
      related: [
        { label: "أثاث كافيهات ومطاعم", href: "/spaces/cafe-and-restaurant/" },
        { label: "دليل اختيار الشمسية", href: "/guides/how-to-choose-outdoor-umbrella/" },
        { label: "العروض", href: "/offers/" },
        { label: "تسليمات حقيقية", href: "/real-deliveries/" }
      ],
      faqs: [
        { q: "إيه الفرق بين الشمسية الجانبية والوسطية؟", a: `الوسطية عمودها في النص وسعرها أقل (من ${umbCenter.minText} جنيه). الجانبية عمودها على الجنب فبتغطي الترابيزة كلها من غير ما العمود يضايق القاعدين، وبتتلف وتميل، وسعرها من ${umbSide.minText} جنيه.` },
        { q: "فيه خصم لو طلبت كذا شمسية للكافيه؟", a: "أيوه، 3 شماسي أو أكتر ليهم خصم كمية، ومعاها معاينة مجانية للمكان علشان نحدد العدد والمقاس الصح." },
        { q: "الشمسية بتستحمل الهوا؟", a: "الهيكل معدن والقماش ووتر بروف، بس أي شمسية لازم تتقفل وقت الهوا الشديد، ومحتاجة قاعدة تقيلة مناسبة لمقاسها. الفريق بيحدد القاعدة المناسبة للمكان." },
        ...commonFaqs
      ],
      whatsapp: "عندي كافيه/مطعم وعاوز عرض سعر شماسي وأثاث خارجي، عدد الترابيزات:"
    },
    {
      slug: "ركنة-حديقة",
      kicker: "ركنات L",
      seo_title: "ركنة حديقة L-shape وجلسات جاردن خارجية",
      h1: "ركنة حديقة L-shape",
      meta_description: `ركنة حديقة وجلسة L-shape خارجية حديد وخشب وراتان من ${cornerRange.minText} جنيه. مناسبة للجاردن والروف والتراس. تنفيذ ${lead} أيام ${free ? "وتوصيل مجاني للقاهرة والجيزة" : "وتوصيل القاهرة والجيزة"}.`.slice(0, 158),
      image: (corners[corners.length - 1] || {}).main_image,
      answer: `أسعار ركنة الحديقة L-shape عند نستيكا من ${cornerRange.minText} لـ ${cornerRange.maxText} جنيه (${cornerRange.count} موديل)، حسب عدد المقاعد والخامة: حديد، حديد وخشب، أو راتان. ${promo}`.trim(),
      intro: [
        "الركنة على شكل L هي أكتر جلسة بتستغل زاوية الجاردن أو الروف، لأنها بتقعد عدد أكبر في مساحة أقل من الكنب والكراسي المنفصلة، وبتسيب نص المكان فاضي للحركة.",
        "ركنات نستيكا متاحة بهيكل حديد مدهون إلكتروستاتيك، أو حديد مع خشب، أو راتان، مع مراتب إسفنج بقماش ووتر بروف. أغلب الموديلات ينفع يتغير فيها لون القماش والدهان، وبعضها ينفع يتكبر طوله حسب الزاوية عندك.",
        "قبل ما تختار، قيس ضلعين الزاوية وسيب حوالي 80 سم قدام الجلسة للحركة. لو عاوز ظل، اختار ركنة معاها شمسية جانبية، لأنها بتغطي الجلسة من غير عمود في النص."
      ],
      table: null,
      groups: [{ title: "ركنات وجلسات L", anchor: "corners", product_ids: ids(corners) }],
      related: [
        { label: "أثاث حدائق حديد وخشب", href: "/categories/حديد-بأضافة-خشب/" },
        { label: "أثاث روف", href: "/spaces/roof/" },
        { label: "شمسيات جانبية", href: "/شمسيات-كافيهات-ومطاعم/" },
        { label: "تسليمات حقيقية", href: "/real-deliveries/" }
      ],
      faqs: [
        { q: "سعر ركنة الحديقة كام؟", a: `من ${cornerRange.minText} لـ ${cornerRange.maxText} جنيه حسب عدد المقاعد والخامة.` },
        { q: "ينفع أعمل الركنة على مقاس الزاوية عندي؟", a: "في موديلات كتير ينفع يتعدل طول الضلعين. ابعت مقاسات الزاوية وصورة على واتساب والفريق يأكدلك الممكن والسعر." },
        ...commonFaqs
      ],
      whatsapp: "عاوز ركنة حديقة L، مقاس الزاوية تقريبًا:"
    },
    {
      slug: "اثاث-حدائق-الساحل-الشمالي",
      kicker: "الساحل الشمالي",
      seo_title: "أثاث حدائق وشاليهات الساحل الشمالي",
      h1: "أثاث حدائق وشاليهات الساحل الشمالي",
      meta_description: `أثاث خارجي لشاليهات وفيلات الساحل الشمالي من نستيكا: ${northCoast.length} تسليم حقيقي في الساحل، خامات مقاومة للرطوبة والملح، ${free ? `وتوصيل مجاني من ${freeFrom} جنيه` : `وتوصيل ${other} جنيه للطقم`}.`.slice(0, 158),
      image: (northCoast[0] || {}).image,
      answer: `نستيكا سلمت ${northCoast.length} طقم أثاث خارجي في الساحل الشمالي (جلسات وسفر وشماسي). التنفيذ ${lead} أيام، ${free ? `والتوصيل للساحل مجاني للأوردر من ${freeFrom} جنيه` : `والتوصيل للساحل ${other} جنيه للطقم`}، والأنسب للساحل معدن مجلفن أو مدهون إلكتروستاتيك مع قماش ووتر بروف.`,
      intro: [
        "جو الساحل الشمالي صعب على الأثاث: رطوبة عالية، ملح في الهوا، وشمس قوية طول الصيف. أي حديد مش متعالج كويس هيصدّي في موسم واحد، وأي قماش عادي هيبهت ويتعفن.",
        "علشان كده أغلب تسليماتنا في الساحل بتبقى بهيكل حديد مدهون إلكتروستاتيك أو معدن مجلفن، ومراتب بقماش ووتر بروف (صن بيتش)، وخشب معالج للأسطح. وبننصح دايمًا بغطا للجلسة في الشتا لما الشاليه بيتقفل.",
        "الصور تحت من تسليمات حقيقية في الساحل. لو عجبك طقم منهم، تقدر تطلب نفسه أو تعدّل المقاس واللون. ابدأ الطلب بدري قبل الموسم علشان الطقم يوصل قبل ما تفتح الشاليه."
      ],
      table: null,
      delivery_location: "north-coast",
      groups: [{ title: "منتجات اتسلمت في الساحل", anchor: "products", product_ids: ids(productsFromDeliveries(northCoast)) }].filter((g) => g.product_ids.length),
      related: [
        { label: "العناية بالأثاث في الساحل", href: "/guides/" },
        { label: "سفرة جاردن", href: "/سفرة-جاردن/" },
        { label: "شمسيات", href: "/categories/شمسيات/" },
        { label: "التوصيل", href: "/shipping-delivery/" }
      ],
      faqs: [
        { q: "بتوصلوا الساحل الشمالي؟", a: `أيوه، ${free ? `التوصيل للساحل مجاني لو الأوردر ${freeFrom} جنيه أو أكتر، وأقل من كده ${other} جنيه للطقم` : `التوصيل للساحل ${other} جنيه للطقم`}، وبيتنسق معاك المعاد ودخول القرية.` },
        { q: "أنهي خامة أحسن للساحل؟", a: "معدن مجلفن أو حديد مدهون إلكتروستاتيك مع قماش ووتر بروف. ابعد عن الحديد العادي غير المعالج والقماش القطن." },
        ...commonFaqs.filter((f) => !f.q.startsWith("التوصيل"))
      ],
      whatsapp: "عاوز أثاث خارجي لشاليه في الساحل الشمالي"
    },
    {
      slug: "اثاث-خارجي-مصر-الجديدة",
      kicker: "مصر الجديدة",
      seo_title: "أثاث خارجي وروف وبلكونات في مصر الجديدة",
      h1: "أثاث خارجي وروف وبلكونات في مصر الجديدة",
      meta_description: `أثاث روف وبلكونات وتراسات في مصر الجديدة من نستيكا: ${heliopolis.length} تسليم حقيقي في المنطقة، تنفيذ ${lead} أيام ${free ? "وتوصيل مجاني" : `وتوصيل ${cairoGiza} جنيه للطقم`}.`.slice(0, 158),
      image: (heliopolis[0] || {}).image,
      answer: `نستيكا سلمت ${heliopolis.length} طقم أثاث خارجي في مصر الجديدة، أغلبها للروف والتراس والبلكونات. التنفيذ ${lead} أيام ${free ? "والتوصيل مجاني" : `والتوصيل ${cairoGiza} جنيه للطقم داخل القاهرة`}.`,
      intro: [
        "أغلب البيوت في مصر الجديدة فيها روف أو تراس أو بلكونة واسعة، ودي مساحات محتاجة أثاث خفيف يتطلع على السلم بسهولة، ويستحمل الشمس والتراب.",
        "اللي بيتطلب أكتر في المنطقة: أطقم دوبار كومباكت للبلكونات، وجلسات حديد وخشب للروف، وسفر 4 أو 6 أفراد للتراسات. كل الأطقم بتتعمل بالطلب، فتقدر تختار المقاس اللي يدخل من الباب والسلم.",
        "الصور تحت من تسليمات حقيقية في مصر الجديدة. ابعت صورة المكان ومقاساته على واتساب والفريق يقترح الأنسب."
      ],
      table: null,
      delivery_location: "heliopolis",
      groups: [{ title: "منتجات اتسلمت في مصر الجديدة", anchor: "products", product_ids: ids(productsFromDeliveries(heliopolis)) }].filter((g) => g.product_ids.length),
      related: [
        { label: "أثاث روف", href: "/spaces/roof/" },
        { label: "أثاث بلكونة", href: "/spaces/balcony/" },
        { label: "أثاث تراس", href: "/spaces/terrace/" },
        { label: "سفرة جاردن", href: "/سفرة-جاردن/" }
      ],
      faqs: [
        { q: "الطقم هيدخل من السلم؟", a: "ابعت عرض الباب والسلم مع صورة، والفريق يأكد إن المقاس هيدخل قبل التنفيذ." },
        ...commonFaqs
      ],
      whatsapp: "عاوز أثاث روف/بلكونة في مصر الجديدة"
    },
    {
      slug: "جلسات-رمضان",
      kicker: "رمضان",
      seo_title: "جلسات رمضان في الجاردن والروف: ركنات وسفر 6 و8 أفراد",
      h1: "جلسات رمضان في الجاردن والروف",
      meta_description: `جهّز جلسة رمضان والعزومات في الجاردن أو الروف: ركنات L وأطقم كبيرة وسفر 6 و8 أفراد من ${ramadanAll.minText} جنيه. تنفيذ ${lead} أيام ${free ? "وتوصيل مجاني للقاهرة والجيزة" : "وتوصيل القاهرة والجيزة"}.`.slice(0, 158),
      image: (bigSets[bigSets.length - 1] || bigDining[0] || {}).main_image,
      answer: `${ramadanSoon ? `علشان الطقم يوصلك قبل رمضان، اطلب قبل ${orderByText}: كل منتجات نستيكا بتتعمل بالطلب في ${lead} أيام. ` : ""}جلسات وسفر العزومات عند نستيكا من ${ramadanAll.minText} لـ ${ramadanAll.maxText} جنيه: ركنات L وأطقم 6 مقاعد أو أكتر، وسفر 6 و8 أفراد.`,
      intro: [
        "في رمضان القعدة بتطلع برة: فطار على الروف، وسحور في الجاردن، وعزومات العيلة والأصحاب. والجلسة المناسبة هي اللي بتقعد عدد كبير براحة وتستحمل الاستخدام اليومي طول الشهر.",
        "للعزومات الكبيرة، السفرة 8 أفراد أو ركنة L مع ترابيزة وسط بيوفروا مكان لكل الناس من غير كراسي إضافية. ولو المساحة روف أو تراس، الأطقم الدوبار والحديد الخفيف بتتحرك بسهولة وتتشال بعد العزومة.",
        "كل الأطقم بتتعمل بالطلب، فتقدر تختار المقاس واللون وقماش المراتب. ولو عايز ظل للفطار في الجاردن، ضيف شمسية جانبية تغطي الجلسة كلها."
      ],
      table: null,
      groups: [
        { title: "ركنات وجلسات كبيرة للعزومات", anchor: "big-sets", product_ids: ids(bigSets) },
        { title: "سفر 6 و8 أفراد", anchor: "dining", product_ids: ids(bigDining) }
      ].filter((g) => g.product_ids.length),
      related: [
        { label: "سفرة جاردن", href: "/سفرة-جاردن/" },
        { label: "ركنة حديقة", href: "/ركنة-حديقة/" },
        { label: "شمسيات جانبية", href: "/شمسيات-كافيهات-ومطاعم/" },
        { label: "أثاث روف", href: "/spaces/roof/" }
      ],
      faqs: [
        { q: "لو طلبت دلوقتي هيوصل قبل رمضان؟", a: `التنفيذ ${lead} أيام من تأكيد الطلب ودفع العربون${ramadanSoon ? `، فلو طلبت قبل ${orderByText} الطقم بيوصلك قبل أول رمضان` : ""}.` },
        { q: "أنهي جلسة تناسب عزومة 10 أفراد؟", a: "ركنة L كبيرة مع ترابيزة وسط وكرسيين، أو سفرة 8 أفراد مع بف إضافي. ابعت مقاسات المكان والفريق يرشحلك." },
        ...commonFaqs
      ],
      whatsapp: "عاوز جلسة لرمضان، عدد الأفراد تقريبًا:"
    },
    {
      slug: "نستيكا-في-سطور",
      kicker: "معلومات سريعة",
      seo_title: "نستيكا في سطور: أسعار ومدة تنفيذ وتوصيل",
      h1: "نستيكا في سطور",
      meta_description: `نستيكا بتصنع أثاث خارجي وأثاث حدائق في مصر بالطلب: تنفيذ ${lead} أيام، عربون ${deposit}%، ضمان ${warranty}، ${free ? "وتوصيل مجاني للقاهرة والجيزة" : `وتوصيل ${cairoGiza} جنيه للقاهرة والجيزة`}.`.slice(0, 158),
      image: settings.ogImage,
      answer: `نستيكا (Nestica) براند مصري بيصنع أثاث خارجي وأثاث حدائق بالطلب: جلسات وركنات وسفر وشمسيات ومراجيح، للحدائق والروف والتراس والبلكونات والكافيهات. التنفيذ ${lead} أيام، العربون ${deposit}%، الضمان ${warranty}، ${free ? `والتوصيل مجاني للقاهرة والجيزة، ولباقي المحافظات من ${freeFrom} جنيه` : `والتوصيل ${cairoGiza} جنيه للطقم في القاهرة والجيزة و${other} جنيه لباقي المحافظات`}.`,
      intro: [],
      facts: [
        { k: "الاسم", v: "نستيكا Nestica" },
        { k: "بنعمل إيه", v: "أثاث خارجي (Outdoor) وأثاث حدائق بالطلب" },
        { k: "المنتجات", v: "جلسات، ركنات L، سفر، شمسيات جانبية ووسطية، مراجيح" },
        { k: "الخامات", v: "حديد مدهون إلكتروستاتيك، معدن مجلفن، خشب، دوبار، راتان، قماش ووتر بروف" },
        { k: "لمين", v: "حدائق، روف، تراس، بلكونات، شاليهات، كافيهات ومطاعم" },
        { k: "بنخدم فين", v: "كل محافظات مصر، وأكتر التسليمات في القاهرة والجيزة والساحل الشمالي" },
        { k: "مدة التنفيذ", v: `${lead} أيام من تأكيد الطلب` },
        { k: "التوصيل", v: free ? `مجاني (القاهرة والجيزة)، ومجاني لباقي المحافظات من ${freeFrom} جنيه` : `${cairoGiza} جنيه للطقم (القاهرة والجيزة)، ${other} جنيه (باقي المحافظات)` },
        { k: "الدفع", v: `عربون ${deposit}% والباقي عند الاستلام` },
        { k: "الضمان", v: warranty },
        { k: "عدد المنتجات", v: `${products.length} منتج` },
        { k: "تسليمات حقيقية منشورة", v: `${deliveries.length} تسليم بالصور` },
        { k: "التواصل", v: `واتساب وتليفون ${settings.phone}` }
      ],
      table: {
        caption: "الأسعار حسب القسم",
        head: ["القسم", "السعر يبدأ من", "لحد", "عدد المنتجات"],
        rows: categoryFacts.map((c) => ({ label: c.name, href: `/categories/${c.slug}/`, ...c }))
      },
      groups: [],
      related: [
        { label: "كل المنتجات", href: "/products/" },
        { label: "التسليمات", href: "/real-deliveries/" },
        { label: "الضمان", href: "/warranty/" },
        { label: "التوصيل", href: "/shipping-delivery/" }
      ],
      faqs: commonFaqs,
      whatsapp: "عاوز أستفسر عن منتجات نستيكا"
    }
  ];
}
