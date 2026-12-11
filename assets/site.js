// Site Studio: the script every site runs. Phone menu, banner fitting,
// product filters and popups, cart and PayPal checkout, FAQ links and the
// contact form. Everything it needs is in the page's #site-data block.

(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  let DATA = {};
  try {
    DATA = JSON.parse($("#site-data")?.textContent || "{}");
  } catch {
    DATA = {};
  }
  const EDIT = !!DATA.edit;
  const STORE = DATA.store;

  // ── Phone menu ───────────────────────────────────────────
  document.addEventListener("click", (e) => {
    const toggle = e.target.closest(".menu-toggle");
    const nav = $(".site-nav");
    if (toggle && nav) {
      const open = !nav.classList.contains("open");
      nav.classList.toggle("open", open);
      toggle.setAttribute("aria-expanded", String(open));
    } else if (e.target.closest(".site-nav a") && nav) {
      nav.classList.remove("open");
    }
  });

  // ── Banners: show the slice between the trims ────────────
  const observed = new WeakSet();
  const resize = new ResizeObserver((entries) => entries.forEach((en) => fitBanner(en.target)));
  function fitBanner(box) {
    const img = $("img", box);
    const sec = box.closest(".sec-hero");
    if (!img || !sec || !img.naturalWidth) return;
    const top = Math.min(45, Math.max(0, Number(box.dataset.trimTop) || 0));
    const bottom = Math.min(45, Math.max(0, Number(box.dataset.trimBottom) || 0));
    const keep = 1 - (top + bottom) / 100;
    sec.style.setProperty("--banner-ratio", (img.naturalWidth / (img.naturalHeight * keep)).toFixed(4));
    sec.style.setProperty("--banner-scale", (1 / keep).toFixed(4));
    sec.style.setProperty("--banner-shift", `${bottom}%`);
    box.classList.toggle("is-narrow", img.getBoundingClientRect().width < box.clientWidth - 1);
  }
  function setupBanners() {
    for (const box of $$(".hero-banner")) {
      const img = $("img", box);
      if (img && !img.dataset.fitBound) {
        img.dataset.fitBound = "1";
        img.addEventListener("load", () => fitBanner(box));
      }
      if (!observed.has(box)) {
        observed.add(box);
        resize.observe(box);
      }
      fitBanner(box);
    }
  }

  // ── Money ────────────────────────────────────────────────
  const currency = STORE?.currency || "USD";
  let wholeFmt, centsFmt;
  try {
    wholeFmt = new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: 0, maximumFractionDigits: 0 });
    centsFmt = new Intl.NumberFormat("en-US", { style: "currency", currency });
  } catch {
    wholeFmt = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 0 });
    centsFmt = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  }
  const toCents = (n) => Math.round(Number(n) * 100);
  const money = (c) => (c % 100 === 0 ? wholeFmt : centsFmt).format(c / 100);
  const decimal = (c) => (c / 100).toFixed(2);

  // ── Product filters ──────────────────────────────────────
  function applyFilters(sec) {
    const type = $(".segmented [aria-pressed='true']", sec)?.dataset.type || "all";
    const category = $(".category", sec)?.value || "all";
    const query = ($(".search", sec)?.value || "").trim().toLowerCase();
    const cards = $$(".product[data-product]", sec);
    let shown = 0;
    for (const card of cards) {
      const ok =
        (type === "all" || card.dataset.kinds.split(" ").includes(type)) &&
        (category === "all" || card.dataset.category === category) &&
        (!query || card.dataset.text.includes(query));
      card.hidden = !ok;
      if (ok) shown++;
    }
    const count = $(".result-count", sec);
    const noun = cards.length === 1 ? "item" : "items";
    if (count) count.textContent = shown === cards.length ? `${cards.length} ${noun}` : `${shown} of ${cards.length} ${noun}`;
    const empty = $(".empty", sec);
    if (empty) empty.hidden = shown > 0 || !cards.length;
  }
  document.addEventListener("click", (e) => {
    const btn = e.target.closest(".sec-products .segmented button");
    if (!btn) return;
    const sec = btn.closest(".sec-products");
    $$(".segmented button", sec).forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
    applyFilters(sec);
  });
  document.addEventListener("input", (e) => {
    if (e.target.matches(".sec-products .search")) applyFilters(e.target.closest(".sec-products"));
  });
  document.addEventListener("change", (e) => {
    if (e.target.matches(".sec-products .category")) applyFilters(e.target.closest(".sec-products"));
  });

  // ── FAQ / policy links open the answer ───────────────────
  const openFromHash = () => {
    const target = location.hash ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
    if (target?.matches("details.qa")) target.open = true;
  };
  window.addEventListener("hashchange", openFromHash);
  document.addEventListener("click", (e) => {
    const link = e.target.closest('a[href^="#"]');
    const target = link && link.getAttribute("href").length > 1 ? document.getElementById(decodeURIComponent(link.getAttribute("href").slice(1))) : null;
    if (target?.matches("details.qa")) target.open = true;
  });

  // ── Contact forms ────────────────────────────────────────
  document.addEventListener("submit", async (e) => {
    const form = e.target.closest(".contact-form");
    if (!form) return;
    e.preventDefault();
    const status = $(".form-status", form);
    if (EDIT) {
      status.textContent = "Forms don't send while you're editing.";
      return;
    }
    const data = new FormData(form);
    if (DATA.formEndpoint) {
      status.textContent = "Sending…";
      try {
        const res = await fetch(DATA.formEndpoint, { method: "POST", body: data, headers: { Accept: "application/json" } });
        if (!res.ok) throw new Error(res.statusText);
        form.reset();
        status.textContent = "Thanks! We'll get back to you soon.";
      } catch {
        status.textContent = `Couldn't send that. Please email ${DATA.email} instead.`;
      }
      return;
    }
    const subject = data.get("subject") || "Message from the website";
    const body = `${data.get("message")}\n\n— ${data.get("name")} (${data.get("email")})`;
    location.href = `mailto:${DATA.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    status.textContent = "Opening your email app…";
  });

  // ── Store ────────────────────────────────────────────────
  const KINDS = ["file", "printed", "sticker"];
  const KIND_LABEL = { file: "Model file", printed: "Printed part", sticker: "Sticker" };
  const MAX_QTY = 10;
  const PRODUCTS = STORE?.products || [];
  const findProduct = (id) => PRODUCTS.find((p) => p.id === id);
  const kindDetail = (p, kind) =>
    kind === "file" ? p.file.formats || "STL" : kind === "printed" ? p.printed.material || "Printed to order" : p.sticker.details || "Vinyl sticker";

  const dialog = $(".product-dialog");
  const dialogBody = $(".product-dialog .dialog-body");
  const cartPanel = $("#cart");
  const cartBackdrop = $(".cart-backdrop");
  const pageTitle = document.title;

  const LINK_ICON =
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/></svg>';
  const partUrl = (id) => {
    const url = new URL(location.href);
    url.search = "?part=" + encodeURIComponent(id);
    url.hash = "";
    return url.href;
  };

  let openId = null;
  function openProduct(id) {
    const p = findProduct(id);
    if (!p || !dialog) return;
    openId = id;
    const media = p.photos.length
      ? `<img class="dialog-media" id="dialog-photo" src="${esc(p.photos[0])}" alt="${esc(p.name)}">`
      : `<div class="dialog-media placeholder" aria-hidden="true"><span>${esc(p.category)}</span></div>`;
    const thumbs =
      p.photos.length > 1
        ? `<div class="thumbs">${p.photos.map((src, i) => `<button type="button" class="thumb" data-photo="${esc(src)}" aria-label="Photo ${i + 1}" aria-pressed="${i === 0}"><img src="${esc(src)}" alt="" loading="lazy"></button>`).join("")}</div>`
        : "";
    const option = (kind) => `
      <div class="option">
        <div class="option-info"><strong>${KIND_LABEL[kind]}</strong><span>${esc(kindDetail(p, kind))} · ${kind === "file" ? "emailed after purchase" : esc(STORE.shipTime)}</span></div>
        <div class="option-buy"><span class="price">${money(toCents(p[kind].price))}</span>
          <button class="btn ${kind === "file" ? "btn-ghost" : "btn-primary"}" type="button" data-add="${esc(p.id)}" data-kind="${kind}" aria-label="Add ${KIND_LABEL[kind].toLowerCase()} to cart">Add to cart</button></div>
      </div>`;
    dialogBody.innerHTML = `
      <button class="icon-btn dialog-close" type="button" aria-label="Close">×</button>
      ${media}${thumbs}
      <div class="dialog-content">
        <p class="tag product-cat">${esc(p.category)}${p.fitment ? ` · ${esc(p.fitment)}` : ""}</p>
        <h2 id="dialog-title">${esc(p.name)}</h2>
        ${p.description ? `<p>${esc(p.description)}</p>` : ""}
        ${p.notes.length ? `<ul class="notes">${p.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}
        <div class="options">${KINDS.filter((k) => p[k]).map(option).join("")}</div>
        <div class="share-row"><button class="share-btn" type="button" data-copy-link>${LINK_ICON}<span>Copy link to this item</span></button></div>
      </div>`;
    history.replaceState(history.state, "", partUrl(id));
    document.title = `${p.name} · ${DATA.siteName}`;
    if (!dialog.open) dialog.showModal();
  }

  dialog?.addEventListener("close", () => {
    openId = null;
    document.title = pageTitle;
    const url = new URL(location.href);
    if (url.searchParams.has("part")) {
      url.searchParams.delete("part");
      history.replaceState(history.state, "", url.pathname + url.search + url.hash);
    }
  });

  async function copyLink(btn) {
    const p = findProduct(openId);
    if (!p) return;
    const url = partUrl(p.id);
    const label = $("span", btn);
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title: p.name, url });
        return;
      } catch (err) {
        if (err.name === "AbortError") return;
      }
    }
    let copied = false;
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
    } catch {
      const box = document.createElement("textarea");
      box.value = url;
      box.style.cssText = "position:absolute;opacity:0";
      dialogBody.append(box);
      box.select();
      try {
        copied = document.execCommand("copy");
      } catch {
        copied = false;
      }
      box.remove();
    }
    label.textContent = copied ? "Link copied" : url;
    if (copied) setTimeout(() => (label.textContent = "Copy link to this item"), 2000);
  }

  dialog?.addEventListener("click", (e) => {
    if (e.target === dialog || e.target.closest(".dialog-close") || e.target.closest('a[href^="#"]')) return dialog.close();
    const thumb = e.target.closest("[data-photo]");
    if (thumb) {
      $("#dialog-photo", dialogBody).src = thumb.dataset.photo;
      $$(".thumb", dialogBody).forEach((t) => t.setAttribute("aria-pressed", String(t === thumb)));
      return;
    }
    const share = e.target.closest("[data-copy-link]");
    if (share) return copyLink(share);
    const add = e.target.closest("[data-add]");
    if (add) {
      addToCart(add.dataset.add, add.dataset.kind);
      dialog.close();
      openCart();
    }
  });

  document.addEventListener("click", (e) => {
    if (EDIT) return; // the builder handles clicks on products
    const link = e.target.closest(".product-link");
    if (!link || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const card = link.closest("[data-product]");
    if (!card || !STORE) return;
    e.preventDefault();
    openProduct(card.dataset.product);
  });

  // Cart, saved in the visitor's browser
  const CART_KEY = `site-cart:${location.host}`;
  const lineKey = (l) => `${l.id}:${l.kind}`;
  function loadCart() {
    try {
      const saved = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
      return Array.isArray(saved)
        ? saved.filter((l) => KINDS.includes(l.kind) && findProduct(l.id)?.[l.kind] && l.qty > 0).map((l) => ({ ...l, qty: l.kind === "file" ? 1 : Math.min(l.qty, MAX_QTY) }))
        : [];
    } catch {
      return [];
    }
  }
  function saveCart() {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
      /* private browsing: the cart just won't survive a reload */
    }
  }
  let cart = STORE ? loadCart() : [];
  let lastOrderHtml = "";

  function cartTotals() {
    const lines = cart.map((l) => {
      const product = findProduct(l.id);
      const unit = toCents(product[l.kind].price);
      return { ...l, product, unit, total: unit * l.qty };
    });
    const subtotal = lines.reduce((sum, l) => sum + l.total, 0);
    const needsShipping = lines.some((l) => l.kind !== "file");
    const shipping = needsShipping ? toCents(STORE.shippingCost || 0) : 0;
    return { lines, subtotal, shipping, total: subtotal + shipping, needsShipping };
  }
  function addToCart(id, kind) {
    const line = cart.find((l) => l.id === id && l.kind === kind);
    if (!line) cart.push({ id, kind, qty: 1 });
    else if (kind !== "file") line.qty = Math.min(MAX_QTY, line.qty + 1);
    cartChanged();
  }
  function changeQty(key, delta) {
    const line = cart.find((l) => lineKey(l) === key);
    if (!line) return;
    line.qty = Math.min(MAX_QTY, line.qty + delta);
    if (line.qty < 1) cart = cart.filter((l) => l !== line);
    cartChanged();
  }
  function cartChanged() {
    saveCart();
    setNote("");
    renderCart();
  }
  const setNote = (text) => {
    const n = $(".checkout-note");
    if (n) n.textContent = text;
  };

  function renderCart() {
    if (!STORE || !cartPanel) return;
    const { lines, subtotal, shipping, total, needsShipping } = cartTotals();
    const items = lines.reduce((n, l) => n + l.qty, 0);
    $$(".cart-count").forEach((c) => {
      c.textContent = items;
      c.hidden = items === 0;
    });
    const body = $(".cart-body", cartPanel);
    const foot = $(".cart-foot", cartPanel);
    if (lastOrderHtml) {
      body.innerHTML = lastOrderHtml;
      foot.hidden = true;
      return;
    }
    if (!lines.length) {
      body.innerHTML = `<div class="cart-empty"><p>Your cart is empty.</p><button class="btn btn-ghost" type="button" data-close-cart>Keep shopping</button></div>`;
      foot.hidden = true;
      return;
    }
    body.innerHTML = `<ul class="cart-lines">${lines
      .map((l) => {
        const key = esc(lineKey(l));
        const qty =
          l.kind !== "file"
            ? `<div class="qty" role="group" aria-label="Quantity"><button type="button" data-key="${key}" data-qty="-1" aria-label="One fewer">−</button><span>${l.qty}</span><button type="button" data-key="${key}" data-qty="1" aria-label="One more"${l.qty >= MAX_QTY ? " disabled" : ""}>+</button></div>`
            : "";
        return `<li class="cart-line"><div class="cart-line-info"><strong>${esc(l.product.name)}</strong><span>${KIND_LABEL[l.kind]} · ${esc(kindDetail(l.product, l.kind))}</span><button type="button" class="link-btn" data-remove="${key}">Remove</button></div><div class="cart-line-side"><span class="cart-line-price">${money(l.total)}</span>${qty}</div></li>`;
      })
      .join("")}</ul>`;
    $(".cart-subtotal", cartPanel).textContent = money(subtotal);
    $(".cart-shipping", cartPanel).textContent = needsShipping ? (shipping ? money(shipping) : "Free") : "None — sent by email";
    $(".cart-total", cartPanel).textContent = money(total);
    foot.hidden = false;
    renderPayPalButtons();
  }

  function openCart() {
    if (!cartPanel) return;
    $(".site-nav")?.classList.remove("open");
    cartPanel.hidden = false;
    cartBackdrop.hidden = false;
    document.body.classList.add("no-scroll");
    setupCheckout();
    renderCart();
    $(".cart-close", cartPanel)?.focus();
  }
  function closeCart() {
    cartPanel.hidden = true;
    cartBackdrop.hidden = true;
    document.body.classList.remove("no-scroll");
    if (lastOrderHtml) {
      lastOrderHtml = "";
      renderCart();
    }
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest(".cart-button")) openCart();
  });
  cartBackdrop?.addEventListener("click", closeCart);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && cartPanel && !cartPanel.hidden) closeCart();
  });
  cartPanel?.addEventListener("click", (e) => {
    if (e.target.closest(".cart-close, [data-close-cart]")) return closeCart();
    const qtyBtn = e.target.closest("[data-qty]");
    if (qtyBtn) return changeQty(qtyBtn.dataset.key, Number(qtyBtn.dataset.qty));
    const removeBtn = e.target.closest("[data-remove]");
    if (removeBtn) {
      cart = cart.filter((l) => lineKey(l) !== removeBtn.dataset.remove);
      return cartChanged();
    }
    if (e.target.closest("[data-order-request]")) requestOrderByEmail();
  });

  // Checkout: PayPal (PayPal + card buttons), or an order request by email
  let checkoutReady = false;
  let paypalStatus = "idle";
  let buttonsRendered = false;
  let orderSnapshot = null;
  function setupCheckout() {
    const area = $(".checkout", cartPanel);
    if (EDIT) {
      area.innerHTML = `<p class="checkout-hint">Checkout is switched off while you're editing.</p>`;
      return;
    }
    if (checkoutReady) return;
    checkoutReady = true;
    if (!STORE.paypalClientId) {
      area.innerHTML = `<button class="btn btn-primary btn-block" type="button" data-order-request>Send order request</button><p class="checkout-hint">We'll reply with a link to pay by card or PayPal.</p>`;
      return;
    }
    area.innerHTML = `<div class="paypal-buttons"><p class="checkout-hint">Loading secure checkout…</p></div><p class="checkout-hint">Pay with PayPal or any credit/debit card.</p>`;
    loadPayPal();
  }
  function loadPayPal() {
    if (paypalStatus !== "idle") return;
    paypalStatus = "loading";
    const params = new URLSearchParams({ "client-id": STORE.paypalClientId, currency, intent: "capture", "disable-funding": "paylater" });
    const script = document.createElement("script");
    script.src = `https://www.paypal.com/sdk/js?${params}`;
    script.onload = () => {
      paypalStatus = "ready";
      renderPayPalButtons();
    };
    script.onerror = () => {
      script.remove();
      paypalStatus = "idle";
      checkoutReady = false;
      $(".paypal-buttons", cartPanel).innerHTML = `<p class="checkout-hint">Checkout couldn't load. Check your connection and reopen the cart, or email ${esc(DATA.email)}.</p>`;
    };
    document.head.append(script);
  }
  function buildOrder(t) {
    const currency_code = currency;
    return {
      intent: "CAPTURE",
      purchase_units: [
        {
          description: `${DATA.siteName} order`.slice(0, 127),
          amount: {
            currency_code,
            value: decimal(t.total),
            breakdown: { item_total: { currency_code, value: decimal(t.subtotal) }, shipping: { currency_code, value: decimal(t.shipping) } },
          },
          items: t.lines.map((l) => ({
            name: `${l.product.name} (${KIND_LABEL[l.kind]})`.slice(0, 127),
            sku: `${l.id}-${l.kind}`.slice(0, 127),
            unit_amount: { currency_code, value: decimal(l.unit) },
            quantity: String(l.qty),
            category: l.kind === "file" ? "DIGITAL_GOODS" : "PHYSICAL_GOODS",
          })),
        },
      ],
      application_context: { brand_name: DATA.siteName.slice(0, 127), shipping_preference: t.needsShipping ? "GET_FROM_FILE" : "NO_SHIPPING" },
    };
  }
  function renderPayPalButtons() {
    const foot = $(".cart-foot", cartPanel);
    if (buttonsRendered || paypalStatus !== "ready" || cartPanel.hidden || foot.hidden) return;
    buttonsRendered = true;
    const container = $(".paypal-buttons", cartPanel);
    container.innerHTML = "";
    window.paypal
      .Buttons({
        style: { layout: "vertical", shape: "rect", color: "gold", label: "pay" },
        createOrder: (data, actions) => {
          setNote("");
          orderSnapshot = cartTotals();
          if (!orderSnapshot.lines.length) throw new Error("Cart is empty");
          return actions.order.create(buildOrder(orderSnapshot));
        },
        onApprove: async (data, actions) => {
          const result = await actions.order.capture();
          const problem = Array.isArray(result?.details) && result.details[0];
          if (problem?.issue === "INSTRUMENT_DECLINED") return actions.restart();
          if (problem || result?.status !== "COMPLETED") return setNote(`The payment didn't go through. Please try again, or email ${DATA.email}.`);
          showThanks(result, orderSnapshot);
        },
        onCancel: () => setNote("Payment cancelled — your cart is still here."),
        onError: (err) => {
          console.error(err);
          setNote(`The payment didn't go through. Please try again, or email ${DATA.email}.`);
        },
      })
      .render(container)
      .catch((err) => {
        console.error(err);
        buttonsRendered = false;
        container.innerHTML = `<p class="checkout-hint">Checkout couldn't load. Please email ${esc(DATA.email)} to order.</p>`;
      });
  }
  function showThanks(result, snapshot) {
    const name = result.payer?.name?.given_name;
    const email = result.payer?.email_address;
    const hasFiles = snapshot.lines.some((l) => l.kind === "file");
    lastOrderHtml = `<div class="cart-done"><h3>Thanks${name ? `, ${esc(name)}` : ""}! Your order is paid.</h3><p class="muted">Order <code>${esc(result.id)}</code> · ${money(snapshot.total)}</p>${hasFiles ? `<p>Your files will be emailed to ${email ? `<strong>${esc(email)}</strong>` : "you"} shortly. They're for your own use, so thanks for keeping them to yourself.</p>` : ""}${snapshot.needsShipping ? `<p>Your order is made to order and ${esc(STORE.shipTime)}. We'll email tracking once it's on the way.</p>` : ""}<p class="muted">Questions? Email <a href="mailto:${esc(DATA.email)}">${esc(DATA.email)}</a>.</p></div>`;
    cart = [];
    saveCart();
    setNote("");
    renderCart();
  }
  function requestOrderByEmail() {
    const t = cartTotals();
    const list = t.lines.map((l) => `- ${l.qty} × ${l.product.name} (${KIND_LABEL[l.kind]}) — ${money(l.total)}`).join("\n");
    const shippingLine = t.needsShipping ? `\nShipping: ${t.shipping ? money(t.shipping) : "Free"}` : "";
    const form = $(".contact-form");
    if (form) {
      form.elements.subject.value = "Order request";
      form.elements.message.value = `I'd like to order:\n${list}\n${shippingLine}\nTotal: ${money(t.total)}`;
      closeCart();
      form.scrollIntoView({ behavior: "smooth", block: "center" });
      form.elements.name.focus({ preventScroll: true });
    } else {
      location.href = `mailto:${DATA.email}?subject=${encodeURIComponent("Order request")}&body=${encodeURIComponent(`I'd like to order:\n${list}\n${shippingLine}\nTotal: ${money(t.total)}`)}`;
    }
  }

  // ── Start ────────────────────────────────────────────────
  function refresh() {
    setupBanners();
    $$(".sec-products").forEach(applyFilters);
  }
  window.SiteRuntime = { refresh };
  refresh();
  renderCart();
  openFromHash();
  const shared = new URLSearchParams(location.search).get("part");
  if (shared && !EDIT) {
    if (findProduct(shared)) openProduct(shared);
    else dialog?.dispatchEvent(new Event("close"));
  }
})();
