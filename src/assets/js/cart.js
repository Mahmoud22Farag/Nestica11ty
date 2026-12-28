function escapeCartHtml(value) { return String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char])); }
const CART_KEY = "nesticaCart";
const SITE_PREFIX = "";

function assetUrl(path) {
  if (!path) return `${SITE_PREFIX}/assets/images/products/default-product.webp`;
  if (path.startsWith("http")) return path;
  if (SITE_PREFIX && path.startsWith(SITE_PREFIX)) return path;
  if (path.startsWith("/")) return `${SITE_PREFIX}${path}`;
  return `${SITE_PREFIX}/${path}`;
}

function getCart() {
  try {
    const stored = JSON.parse(localStorage.getItem(CART_KEY)) || [];
    if (!Array.isArray(stored)) return [];
    const catalog = window.NESTICA_CATALOG;
    return stored.filter(item => item && (!catalog || catalog[String(item.id)]))
      .map(item => { const current = catalog?.[String(item.id)];
        return {...item, ...(current || {}), name: current ? (document.documentElement.lang === "en" ? current.name_en : current.name_ar) : item.name,
          quantity: Math.max(1, Math.floor(Number(item.quantity) || 1))}; });
  } catch { return []; }
}

function saveCart(cart) {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
  updateCartCount();
  renderCart();
}

function fbTrack(eventName, payload = {}) {
  if (typeof fbq === "function") fbq("track", eventName, payload);
}

function trackWhatsappLead(source = "whatsapp_click", product = window.nesticaProductMeta) {
  // Standard "Contact" event so Meta can optimise and report on WhatsApp clicks
  // (custom events need extra confirmation in Events Manager before ads can use them).
  if (typeof fbq === "function") {
    fbq("track", "Contact", {content_name: source, ...(product ? {content_ids: [String(product.id)], value: Number(product.price) || 0, currency: "EGP"} : {})});
    fbq("trackCustom", "WhatsAppClick", {source});
  }
  if (window.ttq && typeof window.ttq.track === "function") window.ttq.track("Contact", {description: source});
  nesticaTrack("whatsapp_click", {source, page_path: location.pathname,
    ...(product ? {item_id: String(product.id), item_name: product.name, value: Number(product.price) || 0, currency: "EGP"} : {})});
}

function showCartPopup() {
  const isEnglish = document.documentElement.lang === "en";
  const old = document.getElementById("cartAddedModal");
  if (old) old.remove();

  const modal = document.createElement("div");
  modal.id = "cartAddedModal";
  modal.className = "cart-added-modal";
  modal.innerHTML = `
    <div class="cart-added-box">
      <button class="cart-added-close" type="button" onclick="document.getElementById('cartAddedModal')?.remove()">×</button>
      <div class="cart-added-icon">✓</div>
      <h3>${isEnglish ? "Added to cart" : "تمت الإضافة للسلة"}</h3>
      <p>${isEnglish ? "Continue your order or send it directly on WhatsApp." : "كمل طلبك أو ابعته مباشرة على واتساب."}</p>
      <div class="cart-added-actions">
        <a class="btn btn-dark rounded-pill px-4" href="${isEnglish ? "/en/cart/" : "/cart/"}">${isEnglish ? "View Cart" : "شوف السلة"}</a>
        <button class="btn btn-outline-dark rounded-pill px-4" type="button" onclick="document.getElementById('cartAddedModal')?.remove()">${isEnglish ? "Continue shopping" : "كمل تصفح"}</button>
      </div>
    </div>`;
  document.body.appendChild(modal);
}

function addToCart(product) {
  const cart = getCart();
  const existing = cart.find((item) => String(item.id) === String(product.id) && !item.notes);
  if (existing) existing.quantity += 1;
  else cart.push({ ...product, quantity: 1, requestType: "same", notes: "" });
  saveCart(cart);
  nesticaProductEvent("AddToCart", product, 1);
  showCartPopup();
}

function addProductDetailsToCart(product) {
  const quantity = Math.max(1, Math.floor(Number(document.getElementById("quantity")?.value) || 1));
  const requestType = document.querySelector('input[name="requestType"]:checked')?.value || "same";
  const notes = document.getElementById("notes")?.value || "";
  const cart = getCart();
  cart.push({ ...product, quantity, requestType, notes });
  saveCart(cart);
  nesticaProductEvent("AddToCart", product, quantity);
  showCartPopup();
}

function updateCartCount() {
  const count = getCart().reduce((sum, item) => sum + Number(item.quantity || 1), 0);
  const el = document.getElementById("cartCount");
  if (el) el.textContent = count;
}

function updateQty(index, qty) {
  const cart = getCart();
  if (!cart[index]) return;
  cart[index].quantity = Math.max(1, Math.floor(Number(qty) || 1));
  saveCart(cart);
}

function removeCartItem(index) {
  const cart = getCart();
  cart.splice(index, 1);
  saveCart(cart);
}

function clearCart() {
  localStorage.removeItem(CART_KEY);
  updateCartCount();
  renderCart();
}

// data-free-from: an order at or above it ships free to that area.
function getDeliveryChoice(subtotal) {
  const select = document.getElementById("deliveryArea");
  const option = select?.selectedOptions?.[0];
  if (!select || !option || !select.value) return null;
  const freeFrom = Number(option.dataset.freeFrom || 0);
  const fee = freeFrom && subtotal >= freeFrom ? 0 : Number(option.dataset.fee || 0);
  return { value: select.value, fee, label: option.textContent.split(" — ")[0].trim() };
}

function cartSetCount(cart = getCart()) {
  return cart.reduce((count, item) => count + Math.max(1, Number(item.quantity || 1)), 0);
}

// Delivery is priced per set: fee x number of sets in the cart.
function deliveryTotal(delivery, sets) {
  return delivery ? delivery.fee * sets : 0;
}

function updateCartTotals(subtotal) {
  const isEnglish = document.documentElement.lang === "en";
  const delivery = getDeliveryChoice(subtotal);
  const sets = cartSetCount();
  const fee = deliveryTotal(delivery, sets);
  const deliveryEl = document.getElementById("cartDelivery");
  const grandEl = document.getElementById("cartGrandTotal");
  if (deliveryEl) {
    deliveryEl.textContent = !delivery
      ? (isEnglish ? "Choose area" : "اختار المنطقة")
      : !delivery.fee
        ? (isEnglish ? "Free" : "مجاني")
      : sets > 1
        ? `${delivery.fee.toLocaleString("en-US")} × ${sets} = ${fee.toLocaleString("en-US")} EGP`
        : `${fee.toLocaleString("en-US")} EGP`;
    deliveryEl.classList.toggle("text-muted", !delivery);
  }
  if (grandEl) grandEl.textContent = `${(subtotal + fee).toLocaleString("en-US")} EGP`;
  const depositEl = document.getElementById("cartDeposit");
  if (depositEl) depositEl.textContent = `${depositAmount(subtotal).toLocaleString("en-US")} EGP`;
}

// Deposit is a percentage of the products subtotal (delivery is paid on receipt).
function depositPercent() {
  const raw = Number(document.getElementById("cartDeposit")?.dataset.percent);
  return Number.isFinite(raw) && raw > 0 ? raw : 25;
}
function depositAmount(subtotal) {
  return Math.round((Number(subtotal) || 0) * depositPercent() / 100);
}

function renderCart() {
  const isEnglish = document.documentElement.lang === "en";
  const holder = document.getElementById("cartItems");
  if (!holder) return;
  const empty = document.getElementById("emptyCart");
  const totalEl = document.getElementById("cartTotal");
  const cart = getCart();
  holder.innerHTML = "";
  document.body.classList.toggle("cart-is-empty", !cart.length);
  if (!cart.length) {
    empty?.classList.remove("d-none");
    if (totalEl) totalEl.textContent = "0 EGP";
    updateCartTotals(0);
    return;
  }
  empty?.classList.add("d-none");
  let total = 0;
  cart.forEach((item, index) => {
    const lineTotal = Number(item.price || 0) * Number(item.quantity || 1);
    total += lineTotal;
    const div = document.createElement("div");
    div.className = "cart-item card border-0 shadow-sm rounded-4 p-3 mb-3";
    const removeLabel = isEnglish ? "Remove" : "حذف";
    const displayName = isEnglish ? (item.name_en || item.name) : (item.name_ar || item.name);
    div.innerHTML = `
      <div class="d-flex gap-3 align-items-center">
        <img src="${escapeCartHtml(assetUrl(item.image || item.main_image || "/assets/images/products/default-product.webp"))}" alt="${escapeCartHtml(displayName || "")}" class="cart-item-img rounded-3" onerror="this.onerror=null;this.src='${assetUrl("/assets/images/products/default-product.webp")}';">
        <div class="flex-grow-1">
          <h4 class="fw-bold mb-1">${escapeCartHtml(displayName || "")}</h4>
          <p class="mb-2">${Number(item.price || 0).toLocaleString("en-US")} EGP</p>
          ${item.notes ? `<p class="small text-muted mb-2">${escapeCartHtml(item.notes)}</p>` : ""}
          <div class="d-flex align-items-center gap-2">
            <input type="number" min="1" value="${item.quantity || 1}" class="form-control form-control-sm" style="width:90px" onchange="updateQty(${index}, this.value)">
            <button type="button" class="btn btn-sm btn-outline-danger" aria-label="${removeLabel}" onclick="removeCartItem(${index})">🗑</button>
          </div>
        </div>
        <strong>${lineTotal.toLocaleString("en-US")} EGP</strong>
      </div>`;
    holder.appendChild(div);
  });
  if (totalEl) totalEl.textContent = `${total.toLocaleString("en-US")} EGP`;
  updateCartTotals(total);
}

function sendCartToWhatsApp(phone) {
  const cart = getCart();
  const isEnglish = document.documentElement.lang === "en";
  if (!cart.length) { alert(isEnglish ? "Cart is empty" : "السلة فارغة"); return; }
  const nameInput = document.getElementById("customerName");
  const phoneInput = document.getElementById("customerPhone");
  const addressInput = document.getElementById("customerAddress");
  const name = nameInput?.value.trim() || "";
  const customerPhone = phoneInput?.value.trim() || "";
  const address = addressInput?.value.trim() || "";
  if (!name || !customerPhone || !address) {
    alert(isEnglish ? "Please fill in your name, phone number, and address before sending your order." : "من فضلك اكتب الاسم ورقم الهاتف والعنوان قبل إرسال الطلب على واتساب.");
    if (!name) nameInput?.focus(); else if (!customerPhone) phoneInput?.focus(); else addressInput?.focus();
    return;
  }
  const subtotal = cart.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1), 0);
  const delivery = getDeliveryChoice(subtotal);
  if (!delivery) {
    alert(isEnglish ? "Please choose your delivery area." : "من فضلك اختار منطقة التوصيل.");
    document.getElementById("deliveryArea")?.focus();
    return;
  }
  const normalizedPhone = customerPhone.replace(/[٠-٩۰-۹]/g, char => String('٠١٢٣٤٥٦٧٨٩'.includes(char) ? '٠١٢٣٤٥٦٧٨٩'.indexOf(char) : '۰۱۲۳۴۵۶۷۸۹'.indexOf(char)));
  const digitsOnly = normalizedPhone.replace(/\D/g, "");
  if (digitsOnly.length < 8 || digitsOnly.length > 15) { alert(isEnglish ? "Please enter a valid phone number." : "من فضلك اكتب رقم هاتف صحيح."); phoneInput?.focus(); return; }
  let message = isEnglish
    ? `New Nestica Order\nName: ${name}\nPhone: ${customerPhone}\nDelivery area: ${delivery.label}\nAddress: ${address}\n\n`
    : `طلب جديد من نستيكا\nالاسم: ${name}\nرقم الهاتف: ${customerPhone}\nمنطقة التوصيل: ${delivery.label}\nالعنوان: ${address}\n\n`;
  let total = 0;
  cart.forEach((item, i) => {
    const line = Number(item.price || 0) * Number(item.quantity || 1);
    total += line;
    const displayName = isEnglish ? (item.name_en || item.name) : (item.name_ar || item.name);
    const requestLabel = item.requestType === "custom"
      ? (isEnglish ? "Custom request" : "تعديل خاص")
      : (isEnglish ? "Same product" : "نفس المنتج");
    message += isEnglish
      ? `${i + 1}) ${displayName}\nQty: ${item.quantity}\nPrice: ${Number(item.price || 0).toLocaleString("en-US")} EGP\nRequest: ${requestLabel}\nNotes: ${item.notes || "-"}\n\n`
      : `${i + 1}) ${displayName}\nالكمية: ${item.quantity}\nالسعر: ${Number(item.price || 0).toLocaleString("en-US")} جنيه\nنوع الطلب: ${requestLabel}\nالملاحظات: ${item.notes || "-"}\n\n`;
  });
  const sets = cartSetCount(cart);
  const deliveryFee = deliveryTotal(delivery, sets);
  const grandTotal = total + deliveryFee;
  const deliveryLine = !delivery.fee
    ? (isEnglish ? "Free" : "مجاني")
    : sets > 1
    ? `${delivery.fee.toLocaleString("en-US")} × ${sets} = ${deliveryFee.toLocaleString("en-US")}`
    : deliveryFee.toLocaleString("en-US");
  message += isEnglish
    ? `Products: ${total.toLocaleString("en-US")} EGP\nDelivery: ${deliveryLine}${delivery.fee ? " EGP" : ""}\nTotal: ${grandTotal.toLocaleString("en-US")} EGP`
    : `المنتجات: ${total.toLocaleString("en-US")} جنيه\nالتوصيل: ${deliveryLine}${delivery.fee ? " جنيه" : ""}\nالإجمالي: ${grandTotal.toLocaleString("en-US")} جنيه`;
  const deposit = depositAmount(total);
  message += isEnglish
    ? `\nDeposit (${depositPercent()}%): ${deposit.toLocaleString("en-US")} EGP\nBalance on delivery after inspection: ${(grandTotal - deposit).toLocaleString("en-US")} EGP\nAny customization to be confirmed with the team.`
    : `\nالعربون (${depositPercent()}%): ${deposit.toLocaleString("en-US")} جنيه\nالباقي عند الاستلام بعد المعاينة: ${(grandTotal - deposit).toLocaleString("en-US")} جنيه\nأي تخصيص يتم تأكيده مع الفريق.`;
  nesticaTrack("whatsapp_order_handoff", {value: total, currency: "EGP", num_items: cart.length});
  const itemCount = cart.reduce((count, item) => count + Number(item.quantity || 1), 0);
  fbTrack("InitiateCheckout", { value: total, currency: "EGP", num_items: itemCount });
  if (window.ttq && typeof window.ttq.track === "function") window.ttq.track("InitiateCheckout", {value: total, currency: "EGP", contents: cart.map(item => ({content_id: String(item.id), content_type: "product", quantity: item.quantity, price: item.price}))});
  nesticaTrack("begin_checkout", {ecommerce: {currency: "EGP", value: total, items: cart.map(item => ({item_id: String(item.id), item_name: item.name, price: item.price, quantity: item.quantity}))}});
  window.open(`https://wa.me/${String(phone).replace("+", "")}?text=${encodeURIComponent(message)}`, "_blank");
}
