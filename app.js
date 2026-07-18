/* ============================================================
   GURU RAGHAVENDRA WATER — app logic
   All state lives in localStorage so the customer app and the
   harbor console (admin) stay in sync in the same browser.
   ============================================================ */
(() => {
  "use strict";

  const LS = {
    theme: "grws_theme",
    user: "grws_user",
    pricing: "grws_pricing",
    orders: "grws_orders",
    apiKey: "grws_api_key"
  };

  const DEFAULT_PRICING = { ankali: { 20: 15, 10: 10 }, other: { 20: 20, 10: 10 } };
  const PRODUCT_NAMES = { can_20l: "20L Pure Water Can", can_10l: "10L Pure Water Can" };
  const STAGES = ["placed", "shipped", "delivered"];
  const STAGE_LABEL = { placed: "Order placed", shipped: "Out for delivery", delivered: "Delivered", cancelled: "Cancelled" };
  const STAGE_PCT = { placed: 33, shipped: 66, delivered: 100, cancelled: 100 };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch { return fallback; }
    },
    set(key, val) { localStorage.setItem(key, JSON.stringify(val)); }
  };

  let pricing = store.get(LS.pricing, DEFAULT_PRICING);
  let user = store.get(LS.user, null);
  let orders = store.get(LS.orders, []);
  let cart = []; // {id, name, price, qty}
  let pendingOtp = false;

  /* ---------------- Theme ---------------- */
  function initTheme() {
    const saved = store.get(LS.theme, "light");
    document.documentElement.setAttribute("data-theme", saved);
  }
  $("#themeToggle").addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme");
    const next = cur === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    store.set(LS.theme, next);
  });

  /* ---------------- Clock ---------------- */
  function tickClock() {
    const now = new Date();
    const h = String(now.getHours()).padStart(2, "0");
    const m = String(now.getMinutes()).padStart(2, "0");
    $("#phoneTime").textContent = `${h}:${m}`;
  }
  tickClock();
  setInterval(tickClock, 15000);

  /* ---------------- Toast ---------------- */
  let toastTimer;
  function showToast(msg) {
    const toast = $("#mobileToast");
    $(".m-toast-message", toast).textContent = msg;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2200);
  }

  /* ---------------- Screen / tab navigation ---------------- */
  function showFlowScreen(id) {
    $$(".phone-flow-screen").forEach(s => s.classList.remove("active"));
    $(`#${id}`).classList.add("active");
  }
  function showAppShell() {
    $("#screenAuth").classList.remove("active");
    $("#screenOnboarding").classList.remove("active");
    $("#phoneHeader").style.display = "flex";
    $("#phoneBottomNav").style.display = "flex";
    switchTab("viewHome");
  }
  function switchTab(tabId) {
    $$(".phone-tab-view").forEach(v => v.classList.add("hidden"));
    $(`#${tabId}`).classList.remove("hidden");
    $$(".nav-tab-btn").forEach(b => b.classList.toggle("active", b.dataset.tab === tabId));
    if (tabId === "viewCart") renderCart();
    if (tabId === "viewOrders") renderOrders();
    if (tabId === "viewProfile") renderProfile();
  }
  $$(".nav-tab-btn").forEach(btn => btn.addEventListener("click", () => switchTab(btn.dataset.tab)));

  /* ---------------- Auth flow ---------------- */
  $("#authPhoneForm").addEventListener("submit", e => {
    e.preventDefault();
    const phone = $("#authPhone").value.trim();
    if (!/^\d{10}$/.test(phone)) return;
    pendingOtp = true;
    $("#authPhoneForm").classList.add("hidden");
    $("#authOtpForm").classList.remove("hidden");
    showToast("OTP sent — try 1234");
  });
  $("#backToPhoneBtn").addEventListener("click", () => {
    $("#authOtpForm").classList.add("hidden");
    $("#authPhoneForm").classList.remove("hidden");
  });
  $("#authOtpForm").addEventListener("submit", e => {
    e.preventDefault();
    const otp = $("#authOtp").value.trim();
    if (otp !== "1234") { showToast("Incorrect OTP — demo code is 1234"); return; }
    const phone = $("#authPhone").value.trim();
    if (user && user.phone === phone) {
      showAppShell();
      renderStorefrontPrices();
    } else {
      user = { phone, name: "", address: "", location: "ankali" };
      store.set(LS.user, user);
      showOnboarding();
    }
  });

  function showOnboarding() {
    updatePricingHint();
    showFlowScreen("screenOnboarding");
  }
  function updatePricingHint() {
    $("#pricingHintBox").textContent =
      `💡 20L can costs ₹${pricing.ankali[20]} in Ankli and ₹${pricing.other[20]} outside. 10L is ₹${pricing.ankali[10]} in Ankli and ₹${pricing.other[10]} outside.`;
  }
  $("#onboardingForm").addEventListener("submit", e => {
    e.preventDefault();
    user = {
      phone: user ? user.phone : "9999999999",
      name: $("#onboardName").value.trim(),
      address: $("#onboardAddress").value.trim(),
      location: $("#onboardLocation").value
    };
    store.set(LS.user, user);
    showAppShell();
    renderStorefrontPrices();
    showToast(`Welcome aboard, ${user.name.split(" ")[0]}!`);
  });

  /* ---------------- Storefront pricing ---------------- */
  function currentRate(size) {
    const area = user && user.location === "other" ? "other" : "ankali";
    return pricing[area][size];
  }
  function renderStorefrontPrices() {
    $("#homePrice20l").textContent = currentRate(20);
    $("#homePrice10l").textContent = currentRate(10);
    $("#userHomeLocation").textContent = user && user.location === "other" ? "Outside Ankli Village" : "Ankli Village";
    $("#userProfileName").textContent = user && user.name ? user.name : "Guest";
  }

  /* ---------------- Storefront qty + add-to-cart ---------------- */
  $$(".mobile-product-card").forEach(card => {
    const qtyVal = $(".m-qty-val", card);
    $(".m-minus", card).addEventListener("click", () => {
      qtyVal.textContent = Math.max(1, parseInt(qtyVal.textContent) - 1);
    });
    $(".m-plus", card).addEventListener("click", () => {
      qtyVal.textContent = Math.min(20, parseInt(qtyVal.textContent) + 1);
    });
    $(".btn-m-add-cart", card).addEventListener("click", (e) => {
      const id = card.dataset.productId;
      const size = id === "can_20l" ? 20 : 10;
      const qty = parseInt(qtyVal.textContent);
      const price = currentRate(size);
      const existing = cart.find(i => i.id === id);
      if (existing) existing.qty += qty; else cart.push({ id, name: PRODUCT_NAMES[id], price, qty });
      updateCartBadge();
      showToast(`${PRODUCT_NAMES[id]} added to cart!`);
      const btn = e.currentTarget;
      btn.classList.add("added"); btn.textContent = "Added ✓";
      setTimeout(() => { btn.classList.remove("added"); btn.textContent = "Add"; }, 1100);
      qtyVal.textContent = "1";
    });
  });

  function updateCartBadge() {
    const count = cart.reduce((n, i) => n + i.qty, 0);
    $("#mobileCartBadge").textContent = count;
  }

  /* ---------------- Cart view ---------------- */
  function renderCart() {
    const list = $("#mobileCartItemsList");
    const empty = $("#mCartEmptyState");
    const summary = $("#mCartSummaryBox");
    const details = $("#mCheckoutDetails");
    const placeBtn = $("#btnPlaceOrderMobile");

    list.innerHTML = "";
    if (cart.length === 0) {
      empty.classList.remove("hidden");
      summary.classList.add("hidden");
      details.classList.add("hidden");
      placeBtn.classList.add("hidden");
    } else {
      empty.classList.add("hidden");
      summary.classList.remove("hidden");
      details.classList.remove("hidden");
      placeBtn.classList.remove("hidden");
      cart.forEach(item => {
        const row = document.createElement("div");
        row.className = "m-cart-item";
        row.innerHTML = `
          <div class="ci-icon">💧</div>
          <div class="ci-info">
            <div class="ci-name">${item.name}</div>
            <div class="ci-price">₹${item.price} × ${item.qty} = ₹${item.price * item.qty}</div>
          </div>
          <div class="ci-qty">
            <button class="m-qty-btn ci-minus" aria-label="Decrease">−</button>
            <span class="m-qty-val">${item.qty}</span>
            <button class="m-qty-btn ci-plus" aria-label="Increase">+</button>
          </div>
          <button class="ci-remove">Remove</button>`;
        $(".ci-minus", row).addEventListener("click", () => { item.qty = Math.max(1, item.qty - 1); renderCart(); updateCartBadge(); });
        $(".ci-plus", row).addEventListener("click", () => { item.qty = Math.min(20, item.qty + 1); renderCart(); updateCartBadge(); });
        $(".ci-remove", row).addEventListener("click", () => { cart = cart.filter(i => i.id !== item.id); renderCart(); updateCartBadge(); });
        list.appendChild(row);
      });
    }

    const subtotal = cart.reduce((s, i) => s + i.price * i.qty, 0);
    $("#mSubtotal").textContent = `₹${subtotal}`;
    $("#mGrandTotal").textContent = `₹${subtotal}`;

    if (user) {
      $("#checkoutSummaryName").textContent = user.name || "Guest";
      $("#checkoutSummaryPhone").textContent = `📞 ${user.phone}`;
      $("#checkoutSummaryAddress").textContent = user.address || "No address on file";
      const isOther = user.location === "other";
      $("#checkoutSummaryLocBadge").textContent = isOther ? "🌊 Outside Ankli Village" : "🏡 Ankli Village";
    }
  }
  $("#btnCartEmptyShop").addEventListener("click", () => switchTab("viewHome"));
  $("#editAddressFromCart").addEventListener("click", () => showOnboarding());
  $("#btnChangeLocationOnHome").addEventListener("click", () => showOnboarding());
  $("#btnEditProfileAddress").addEventListener("click", () => showOnboarding());

  $$(".payment-option-label").forEach(label => {
    label.addEventListener("click", () => {
      $$(".payment-option-label").forEach(l => l.classList.remove("selected"));
      label.classList.add("selected");
      $("input", label).checked = true;
    });
  });

  /* ---------------- Place order ---------------- */
  $("#btnPlaceOrderMobile").addEventListener("click", () => {
    if (cart.length === 0) return;
    const paymentMethod = $("input[name='mPaymentMethod']:checked").value;
    const total = cart.reduce((s, i) => s + i.price * i.qty, 0);

    if (paymentMethod === "upi") {
      openUpiDrawer(total, () => finalizeOrder(paymentMethod, total));
    } else {
      finalizeOrder(paymentMethod, total);
    }
  });

  function finalizeOrder(paymentMethod, total) {
    const order = {
      id: "GRWS-" + Math.floor(10000 + Math.random() * 89999),
      customerName: user.name || "Guest",
      phone: user.phone,
      address: user.address,
      location: user.location === "other" ? "Outside Ankli" : "Ankli Village",
      items: cart.map(i => ({ ...i })),
      total,
      slot: $("#cartDelSlot").value,
      payment: paymentMethod,
      status: "placed",
      placedAt: Date.now()
    };
    orders.unshift(order);
    store.set(LS.orders, orders);

    $("#mSuccessOrderId").textContent = order.id;
    $("#mobileSuccessSplash").classList.add("open");
    cart = [];
    updateCartBadge();
    renderAdminOrders();
  }
  $("#btnBackToHomeFromSuccess").addEventListener("click", () => {
    $("#mobileSuccessSplash").classList.remove("open");
    switchTab("viewOrders");
  });

  /* ---------------- Orders tab ---------------- */
  function renderOrders() {
    const mine = orders.filter(o => user && o.phone === user.phone);
    const active = mine.filter(o => o.status !== "delivered" && o.status !== "cancelled");
    const past = mine.filter(o => o.status === "delivered" || o.status === "cancelled");

    const activeList = $("#mobileActiveOrdersList");
    activeList.innerHTML = "";
    if (active.length === 0) {
      activeList.innerHTML = `<p class="orders-empty-hint">No active orders right now.</p>`;
    }
    active.forEach(o => {
      const pct = STAGE_PCT[o.status] || 0;
      const card = document.createElement("div");
      card.className = "order-track-card";
      card.innerHTML = `
        <div class="otc-top">
          <span class="otc-id">${o.id}</span>
          <span class="otc-total">₹${o.total}</span>
        </div>
        <div class="otc-items">${o.items.map(i => `${i.name} ×${i.qty}`).join(", ")}</div>
        <div class="tide-status">
          <div class="tide-status-label">
            <span class="stage-current">${STAGE_LABEL[o.status]}</span>
            <span>${pct}%</span>
          </div>
          <div class="tide-vessel"><div class="tide-fill" style="width:${pct}%"></div></div>
        </div>`;
      activeList.appendChild(card);
    });

    const pastList = $("#mobilePastOrdersList");
    pastList.innerHTML = "";
    if (past.length === 0) {
      pastList.innerHTML = `<p class="orders-empty-hint">No past orders yet.</p>`;
    }
    past.forEach(o => {
      const card = document.createElement("div");
      card.className = "past-order-card";
      card.innerHTML = `
        <span class="po-id">${o.id}</span>
        <span>₹${o.total}</span>
        <span class="po-status-pill ${o.status}">${STAGE_LABEL[o.status]}</span>`;
      pastList.appendChild(card);
    });
  }

  /* ---------------- Profile tab ---------------- */
  function renderProfile() {
    if (!user) return;
    $("#profileName").textContent = user.name || "Guest";
    $("#profilePhone").textContent = `📞 ${user.phone}`;
  }
  $("#btnLogoutUser").addEventListener("click", () => {
    cart = [];
    updateCartBadge();
    $("#phoneHeader").style.display = "none";
    $("#phoneBottomNav").style.display = "none";
    $("#authPhoneForm").classList.remove("hidden");
    $("#authOtpForm").classList.add("hidden");
    $("#authPhone").value = "";
    $("#authOtp").value = "";
    showFlowScreen("screenAuth");
    showToast("You've been logged out");
  });

  /* ---------------- UPI simulator ---------------- */
  let upiResolve = null;
  function openUpiDrawer(amount, onSuccess) {
    upiResolve = onSuccess;
    $("#upiPayingAmount").textContent = amount;
    $("#upiAppsGrid").classList.remove("hidden");
    $("#upiProcessingScreen").classList.add("hidden");
    $("#upiPinPanel").classList.add("hidden");
    $("#upiSuccessScreen").classList.add("hidden");
    resetPinDots();
    $("#upiSimulatorDrawer").classList.add("open");
  }
  $("#btnCloseUPI").addEventListener("click", () => $("#upiSimulatorDrawer").classList.remove("open"));

  $$(".upi-app-option").forEach(opt => {
    opt.addEventListener("click", () => {
      $("#upiAppsGrid").classList.add("hidden");
      $("#upiProcessingScreen").classList.remove("hidden");
      setTimeout(() => {
        $("#upiProcessingScreen").classList.add("hidden");
        $("#upiPinPanel").classList.remove("hidden");
      }, 1400);
    });
  });

  let pinValue = "";
  const pinDots = () => $$(".pin-dot");
  function resetPinDots() { pinValue = ""; pinDots().forEach(d => d.value = ""); }
  $("#upiPinPanel").addEventListener("click", e => {
    const btn = e.target.closest("button");
    if (!btn) return;
    if (btn.classList.contains("btn-pin-clear")) {
      pinValue = pinValue.slice(0, -1);
    } else if (btn.classList.contains("btn-pin-submit")) {
      if (pinValue.length === 4) {
        $("#upiPinPanel").classList.add("hidden");
        $("#upiProcessingScreen").classList.remove("hidden");
        $("#upiProcessingScreen h4").textContent = "Verifying PIN…";
        setTimeout(() => {
          $("#upiProcessingScreen").classList.add("hidden");
          $("#upiSuccessScreen").classList.remove("hidden");
          $("#upiTxId").textContent = "TXN" + Math.floor(100000000 + Math.random() * 899999999);
          setTimeout(() => {
            $("#upiSimulatorDrawer").classList.remove("open");
            if (upiResolve) { upiResolve(); upiResolve = null; }
          }, 1200);
        }, 1100);
      }
      return;
    } else if (/^\d$/.test(btn.textContent) && pinValue.length < 4) {
      pinValue += btn.textContent;
    }
    pinDots().forEach((d, i) => d.value = i < pinValue.length ? "•" : "");
  });

  /* ---------------- Admin toggle ---------------- */
  function openAdmin() {
    $("#adminPortalWrapper").classList.add("open");
    renderAdminOrders();
  }
  function closeAdmin() { $("#adminPortalWrapper").classList.remove("open"); }
  $("#mobileAdminToggle").addEventListener("click", openAdmin);
  $("#btnToggleAdminFromProfile").addEventListener("click", openAdmin);
  $("#closeAdminOnMobileBtn").addEventListener("click", closeAdmin);

  $$(".admin-nav-item").forEach(btn => {
    btn.addEventListener("click", () => {
      $$(".admin-nav-item").forEach(b => b.classList.remove("active"));
      $$(".admin-tab-pane").forEach(p => p.classList.remove("active"));
      btn.classList.add("active");
      $(`#${btn.dataset.tab}`).classList.add("active");
    });
  });

  /* ---------------- Admin: orders table ---------------- */
  function renderAdminOrders() {
    const tbody = $("#adminOrdersList");
    const emptyState = $("#adminOrdersEmptyState");
    tbody.innerHTML = "";
    if (orders.length === 0) {
      emptyState.classList.remove("hidden");
      return;
    }
    emptyState.classList.add("hidden");

    orders.forEach(o => {
      const tr = document.createElement("tr");
      const itemsStr = o.items.map(i => `${i.name} ×${i.qty}`).join(", ");
      const canAdvance = o.status !== "delivered" && o.status !== "cancelled";
      const nextStage = o.status === "placed" ? "shipped" : o.status === "shipped" ? "delivered" : null;
      const nextLabel = nextStage === "shipped" ? "Mark shipped" : nextStage === "delivered" ? "Mark delivered" : "";

      tr.innerHTML = `
        <td class="order-items-cell" style="font-family:var(--font-mono);">${o.id}</td>
        <td>${o.customerName}<br><span class="order-items-cell">📞 ${o.phone}</span></td>
        <td class="order-items-cell">${o.address || "—"}</td>
        <td class="order-items-cell">${o.location}</td>
        <td class="order-items-cell">${itemsStr}</td>
        <td class="order-price-cell">₹${o.total}</td>
        <td><span class="status-pill ${o.status}">${STAGE_LABEL[o.status]}</span></td>
        <td>
          <div class="admin-row-actions">
            ${canAdvance && nextStage ? `<button class="btn-advance">${nextLabel}</button>` : ""}
            ${canAdvance ? `<button class="btn-cancel danger">Cancel</button>` : ""}
          </div>
        </td>`;

      if (canAdvance && nextStage) {
        $(".btn-advance", tr).addEventListener("click", () => {
          o.status = nextStage;
          store.set(LS.orders, orders);
          renderAdminOrders();
          renderOrders();
        });
      }
      if (canAdvance) {
        $(".btn-cancel", tr).addEventListener("click", () => {
          o.status = "cancelled";
          store.set(LS.orders, orders);
          renderAdminOrders();
          renderOrders();
        });
      }
      tbody.appendChild(tr);
    });
  }
  $("#clearAllOrdersBtn").addEventListener("click", () => {
    if (!confirm("Clear all orders? This cannot be undone.")) return;
    orders = [];
    store.set(LS.orders, orders);
    renderAdminOrders();
    renderOrders();
  });

  /* ---------------- Admin: pricing manager ---------------- */
  function fillPricingForm() {
    $("#priceAnkali20L").value = pricing.ankali[20];
    $("#priceAnkali10L").value = pricing.ankali[10];
    $("#priceOther20L").value = pricing.other[20];
    $("#priceOther10L").value = pricing.other[10];
  }
  $("#adminPricingForm").addEventListener("submit", e => {
    e.preventDefault();
    pricing = {
      ankali: { 20: Number($("#priceAnkali20L").value), 10: Number($("#priceAnkali10L").value) },
      other: { 20: Number($("#priceOther20L").value), 10: Number($("#priceOther10L").value) }
    };
    store.set(LS.pricing, pricing);
    renderStorefrontPrices();
    updatePricingHint();
    showToast("Rates updated");
  });
  $("#btnResetDefaultPricing").addEventListener("click", () => {
    pricing = JSON.parse(JSON.stringify(DEFAULT_PRICING));
    store.set(LS.pricing, pricing);
    fillPricingForm();
    renderStorefrontPrices();
    updatePricingHint();
    showToast("Rates reset to default");
  });

  /* ---------------- Admin: API panel ---------------- */
  function currentApiKey() { return store.get(LS.apiKey, "grws_live_7aefc3e809df04ba6b895a973"); }
  $("#adminApiKeyInput").value = currentApiKey();
  $("#btnRegenApiKey").addEventListener("click", () => {
    const key = "grws_live_" + Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12);
    store.set(LS.apiKey, key);
    $("#adminApiKeyInput").value = key;
    renderApiCode();
    showToast("API key regenerated");
  });
  $("#btnCopyApiKey").addEventListener("click", () => {
    navigator.clipboard?.writeText($("#adminApiKeyInput").value).then(() => showToast("Key copied"));
  });

  const API_SAMPLES = {
    js: (key) => `// Fetch current rates
const res = await fetch("https://api.gruraghavendra.example/v1/rates", {
  headers: { "Authorization": "Bearer ${key}" }
});
const rates = await res.json();

// Post a new order
await fetch("https://api.gruraghavendra.example/v1/orders", {
  method: "POST",
  headers: {
    "Authorization": "Bearer ${key}",
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    customer: "Ramesh Patil",
    items: [{ sku: "can_20l", qty: 2 }],
    location: "ankali"
  })
});`,
    python: (key) => `import requests

headers = {"Authorization": f"Bearer ${key}"}

# Fetch current rates
rates = requests.get(
    "https://api.gruraghavendra.example/v1/rates",
    headers=headers
).json()

# Post a new order
requests.post(
    "https://api.gruraghavendra.example/v1/orders",
    headers=headers,
    json={
        "customer": "Ramesh Patil",
        "items": [{"sku": "can_20l", "qty": 2}],
        "location": "ankali",
    },
)`,
    curl: (key) => `curl -X GET "https://api.gruraghavendra.example/v1/rates" \\
  -H "Authorization: Bearer ${key}"

curl -X POST "https://api.gruraghavendra.example/v1/orders" \\
  -H "Authorization: Bearer ${key}" \\
  -H "Content-Type: application/json" \\
  -d '{"customer":"Ramesh Patil","items":[{"sku":"can_20l","qty":2}],"location":"ankali"}'`
  };
  const FILE_NAMES = { js: "example_integration.js", python: "example_integration.py", curl: "example_integration.sh" };
  const LANG_LABELS = { js: "javascript", python: "python", curl: "bash" };
  let currentLang = "js";
  function renderApiCode() {
    $("#apiCodeDisplay").textContent = API_SAMPLES[currentLang](currentApiKey());
    $("#editorFilename").textContent = FILE_NAMES[currentLang];
    $("#editorLangLabel").textContent = LANG_LABELS[currentLang];
  }
  $$(".api-doc-tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      $$(".api-doc-tab-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      currentLang = btn.dataset.lang;
      renderApiCode();
    });
  });

  /* ---------------- Init ---------------- */
  function init() {
    initTheme();
    fillPricingForm();
    updateCartBadge();
    renderApiCode();
    renderAdminOrders();

    if (user && user.name) {
      showAppShell();
      renderStorefrontPrices();
    } else {
      showFlowScreen("screenAuth");
    }
  }
  init();
})();
