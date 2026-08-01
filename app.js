// ==================================================================
// AmigoOPT — логика Mini App
// ==================================================================

// Пока нет backend — адрес API оставляем пустым.
// Как только сделаем сервер (FastAPI), впишем сюда его адрес, например:
// const API_URL = "https://your-backend.up.railway.app";
const API_URL = "";

// ---------------- Telegram WebApp ----------------
const tg = window.Telegram ? window.Telegram.WebApp : null;
if (tg) {
  tg.ready();
  tg.expand();
}

// ---------------- Состояние ----------------
let PRODUCTS = [];
let CATEGORIES = [];
let DEFAULT_TIERS = [];

let state = {
  screen: "catalog",
  activeCategory: "all",
  searchQuery: "",
  currentProduct: null,
  selectedTier: null,
  selectedFlavor: null,
  qty: 1,
};

let cart = loadCart();

// ---------------- Загрузка данных ----------------
fetch("products.json")
  .then((r) => r.json())
  .then((data) => {
    PRODUCTS = data.products || [];
    CATEGORIES = data.categories || [];
    DEFAULT_TIERS = data.defaultPriceTiers || [];
    renderCategoryChips();
    renderNewRow();
    renderProductList();
    updateCartBadge();
  })
  .catch((err) => {
    console.error("Не удалось загрузить products.json", err);
    document.getElementById("productList").innerHTML =
      '<div class="empty-state">Не удалось загрузить каталог. Проверьте файл products.json.</div>';
  });

// ==================================================================
// НАВИГАЦИЯ МЕЖДУ ЭКРАНАМИ
// ==================================================================
function goToScreen(name) {
  state.screen = name;
  document.querySelectorAll(".screen").forEach((el) => {
    el.classList.toggle("screen--active", el.dataset.screen === name);
  });

  const backBtn = document.getElementById("backBtn");
  backBtn.hidden = name === "catalog";

  document.querySelectorAll(".bottomnav__item").forEach((btn) => {
    btn.classList.toggle("bottomnav__item--active", btn.dataset.nav === name);
  });

  if (name === "cart") renderCart();
  window.scrollTo(0, 0);
}

document.getElementById("backBtn").addEventListener("click", () => {
  goToScreen("catalog");
});

document.querySelectorAll(".bottomnav__item").forEach((btn) => {
  btn.addEventListener("click", () => goToScreen(btn.dataset.nav));
});

document.getElementById("successBackBtn").addEventListener("click", () => {
  goToScreen("catalog");
});

// ==================================================================
// КАТАЛОГ: категории, поиск, списки товаров
// ==================================================================
function renderCategoryChips() {
  const wrap = document.getElementById("categoryChips");
  wrap.innerHTML = "";
  CATEGORIES.forEach((cat) => {
    const chip = document.createElement("button");
    chip.className = "chip" + (cat.id === state.activeCategory ? " chip--active" : "");
    chip.textContent = cat.label;
    chip.addEventListener("click", () => {
      state.activeCategory = cat.id;
      renderCategoryChips();
      renderProductList();
    });
    wrap.appendChild(chip);
  });
}

function renderNewRow() {
  const row = document.getElementById("newRow");
  const section = document.getElementById("newSection");
  const items = PRODUCTS.filter((p) => p.isNew);
  if (items.length === 0) {
    section.hidden = true;
    return;
  }
  row.innerHTML = "";
  items.forEach((p) => {
    const card = document.createElement("div");
    card.className = "new-card";
    card.innerHTML = `
      <img src="${p.image}" alt="${escapeHtml(p.name)}" onerror="this.style.opacity=0" />
      <div class="new-card__name">${escapeHtml(p.name)}</div>
    `;
    card.addEventListener("click", () => openProduct(p.id));
    row.appendChild(card);
  });
}

function renderProductList() {
  const list = document.getElementById("productList");
  const q = state.searchQuery.trim().toLowerCase();

  const filtered = PRODUCTS.filter((p) => {
    const matchesCategory = state.activeCategory === "all" || p.category === state.activeCategory;
    const matchesSearch = !q || p.name.toLowerCase().includes(q);
    return matchesCategory && matchesSearch;
  });

  if (filtered.length === 0) {
    list.innerHTML = '<div class="empty-state">Ничего не найдено</div>';
    return;
  }

  list.innerHTML = "";
  filtered.forEach((p) => {
    const tiers = p.priceTiers || DEFAULT_TIERS;
    const minPrice = Math.min(...tiers.map((t) => t.price));
    const item = document.createElement("div");
    item.className = "list-item";
    item.innerHTML = `
      <img src="${p.image}" alt="${escapeHtml(p.name)}" onerror="this.style.opacity=0" />
      <div class="list-item__info">
        <div class="list-item__name">${escapeHtml(p.name)}</div>
        <div class="list-item__price">от ${minPrice} ₽/шт</div>
      </div>
      <button class="list-item__btn">Открыть</button>
    `;
    item.querySelector(".list-item__btn").addEventListener("click", () => openProduct(p.id));
    list.appendChild(item);
  });
}

document.getElementById("searchInput").addEventListener("input", (e) => {
  state.searchQuery = e.target.value;
  renderProductList();
});

// ==================================================================
// КАРТОЧКА ТОВАРА
// ==================================================================
function openProduct(id) {
  const product = PRODUCTS.find((p) => p.id === id);
  if (!product) return;

  state.currentProduct = product;
  state.selectedTier = null;
  state.selectedFlavor = null;
  state.qty = 1;

  document.getElementById("productImage").src = product.image;
  document.getElementById("productImage").alt = product.name;
  document.getElementById("productTitle").textContent = product.name;
  document.getElementById("qtyValue").textContent = "1";
  document.getElementById("flavorStep").hidden = true;
  document.getElementById("qtyStep").hidden = true;
  document.getElementById("addToCartBtn").disabled = true;

  renderTierList(product);
  renderFlavorList(product);
  updateProductTotal();

  goToScreen("product");
}

function renderTierList(product) {
  const tiers = product.priceTiers || DEFAULT_TIERS;
  const wrap = document.getElementById("tierList");
  wrap.innerHTML = "";
  tiers.forEach((tier) => {
    const btn = document.createElement("button");
    btn.className = "tier-btn";
    const label = tier.max
      ? `${formatNum(tier.min)} - ${formatNum(tier.max)} ₽`
      : `${formatNum(tier.min)}+ ₽`;
    btn.innerHTML = `<span>${label}</span><span class="tier-btn__price">${tier.price}₽/шт</span>`;
    btn.addEventListener("click", () => {
      state.selectedTier = tier;
      document.querySelectorAll("#tierList .tier-btn").forEach((b) => b.classList.remove("tier-btn--active"));
      btn.classList.add("tier-btn--active");
      document.getElementById("flavorStep").hidden = false;
      updateProductTotal();
      checkCanAdd();
    });
    wrap.appendChild(btn);
  });
}

function renderFlavorList(product) {
  const wrap = document.getElementById("flavorList");
  wrap.innerHTML = "";
  (product.flavors || []).forEach((flavor) => {
    const chip = document.createElement("button");
    chip.className = "chip";
    chip.textContent = flavor;
    chip.addEventListener("click", () => {
      state.selectedFlavor = flavor;
      document.querySelectorAll("#flavorList .chip").forEach((c) => c.classList.remove("chip--active"));
      chip.classList.add("chip--active");
      document.getElementById("qtyStep").hidden = false;
      checkCanAdd();
    });
    wrap.appendChild(chip);
  });
}

document.getElementById("qtyMinus").addEventListener("click", () => {
  if (state.qty > 1) {
    state.qty--;
    document.getElementById("qtyValue").textContent = state.qty;
    updateProductTotal();
  }
});
document.getElementById("qtyPlus").addEventListener("click", () => {
  state.qty++;
  document.getElementById("qtyValue").textContent = state.qty;
  updateProductTotal();
});

function updateProductTotal() {
  const price = state.selectedTier ? state.selectedTier.price : 0;
  const total = price * state.qty;
  document.getElementById("productTotal").textContent = `Итого: ${total} ₽`;
}

function checkCanAdd() {
  const ok = state.selectedTier && state.selectedFlavor;
  document.getElementById("addToCartBtn").disabled = !ok;
}

document.getElementById("addToCartBtn").addEventListener("click", () => {
  const product = state.currentProduct;
  if (!product || !state.selectedTier || !state.selectedFlavor) return;

  cart.push({
    cartId: Date.now() + "-" + Math.random().toString(36).slice(2, 7),
    productId: product.id,
    name: product.name,
    flavor: state.selectedFlavor,
    tierLabel: state.selectedTier.max
      ? `${formatNum(state.selectedTier.min)} - ${formatNum(state.selectedTier.max)} ₽`
      : `${formatNum(state.selectedTier.min)}+ ₽`,
    unitPrice: state.selectedTier.price,
    qty: state.qty,
  });
  saveCart();
  updateCartBadge();
  goToScreen("cart");
});

// ==================================================================
// КОРЗИНА
// ==================================================================
function cartTotal() {
  return cart.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);
}

function cartRangeLabel() {
  const total = cartTotal();
  const tiers = DEFAULT_TIERS;
  const tier = tiers.find((t) => total >= t.min && (t.max === null || total < t.max));
  if (!tier) return tiers.length ? `до ${formatNum(tiers[0].min)} ₽` : "";
  return tier.max ? `${formatNum(tier.min)} - ${formatNum(tier.max)} ₽` : `${formatNum(tier.min)}+ ₽`;
}

function renderCart() {
  const wrap = document.getElementById("cartWrap");

  if (cart.length === 0) {
    wrap.innerHTML = `
      <div class="empty">
        <div class="empty__icon">🛒</div>
        <h2>Корзина пуста</h2>
        <p>Добавьте товары из каталога, чтобы оформить заказ.</p>
      </div>`;
    return;
  }

  let html = `
    <div class="cart-summary">
      <span>📊 Текущий ценовой диапазон корзины: <strong>${cartRangeLabel()}</strong></span>
      <span>💰 Сумма корзины: <strong>${cartTotal()} ₽</strong></span>
    </div>
  `;

  cart.forEach((item) => {
    html += `
      <div class="cart-item" data-id="${item.cartId}">
        <div class="cart-item__top">
          <div class="cart-item__name">${escapeHtml(item.name)}</div>
          <button class="cart-item__remove" data-remove="${item.cartId}" aria-label="Удалить">✕</button>
        </div>
        <div class="cart-item__meta">
          ${item.unitPrice}₽ × ${item.qty} = ${item.unitPrice * item.qty}₽<br/>
          Диапазон: ${item.tierLabel}<br/>
          🍬 ${escapeHtml(item.flavor)}
        </div>
        <div class="cart-item__bottom">
          <div class="stepper">
            <button data-dec="${item.cartId}">−</button>
            <span>${item.qty}</span>
            <button data-inc="${item.cartId}">+</button>
          </div>
        </div>
      </div>
    `;
  });

  html += `
    <div class="cart-total"><span>Итого:</span><span>${cartTotal()} ₽</span></div>
    <button class="btn btn--gold btn--full" id="checkoutBtn">✅ Оформить заказ</button>
  `;

  wrap.innerHTML = html;

  wrap.querySelectorAll("[data-remove]").forEach((btn) => {
    btn.addEventListener("click", () => {
      cart = cart.filter((i) => i.cartId !== btn.dataset.remove);
      saveCart();
      updateCartBadge();
      renderCart();
    });
  });
  wrap.querySelectorAll("[data-inc]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = cart.find((i) => i.cartId === btn.dataset.inc);
      if (item) item.qty++;
      saveCart();
      renderCart();
    });
  });
  wrap.querySelectorAll("[data-dec]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = cart.find((i) => i.cartId === btn.dataset.dec);
      if (item && item.qty > 1) item.qty--;
      saveCart();
      renderCart();
    });
  });

  const checkoutBtn = document.getElementById("checkoutBtn");
  if (checkoutBtn) {
    checkoutBtn.addEventListener("click", () => goToScreen("checkout"));
  }
}

function updateCartBadge() {
  const count = cart.reduce((sum, i) => sum + i.qty, 0);
  const badge = document.getElementById("cartBadge");
  if (count > 0) {
    badge.hidden = false;
    badge.textContent = count;
  } else {
    badge.hidden = true;
  }
}

function saveCart() {
  localStorage.setItem("amigoopt_cart", JSON.stringify(cart));
}
function loadCart() {
  try {
    return JSON.parse(localStorage.getItem("amigoopt_cart")) || [];
  } catch {
    return [];
  }
}

// ==================================================================
// ОФОРМЛЕНИЕ ЗАКАЗА
// ==================================================================
document.getElementById("checkoutForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  const submitBtn = form.querySelector('button[type="submit"]');

  const order = {
    customer: {
      fio: form.fio.value.trim(),
      city: form.city.value.trim(),
      address: form.address.value.trim(),
      phone: form.phone.value.trim(),
      comment: form.comment.value.trim(),
    },
    items: cart,
    total: cartTotal(),
    // initData нужен backend'у, чтобы проверить подпись Telegram
    // и достать telegram id/username пользователя
    initData: tg ? tg.initData : null,
  };

  submitBtn.disabled = true;
  submitBtn.textContent = "Отправка…";

  try {
    if (API_URL) {
      // Когда backend будет готов — заказ уйдёт туда,
      // и уже backend отправит уведомление админу в Telegram.
      const res = await fetch(`${API_URL}/api/order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(order),
      });
      if (!res.ok) throw new Error("Ошибка сервера");
    } else {
      // Пока нет backend — просто временная заглушка,
      // чтобы можно было проверить весь путь целиком.
      console.log("Заказ (backend ещё не подключен):", order);
      await new Promise((r) => setTimeout(r, 500));
    }

    cart = [];
    saveCart();
    updateCartBadge();
    form.reset();
    goToScreen("success");

    if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred("success");
  } catch (err) {
    console.error(err);
    alert("Не удалось отправить заказ. Попробуйте ещё раз.");
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M4 12L10 18L20 6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg> Подтвердить заказ';
  }
});

// ==================================================================
// УТИЛИТЫ
// ==================================================================
function formatNum(n) {
  return n.toLocaleString("ru-RU");
}
function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}
