const byID = (id) => document.getElementById(id);
const shopSelect = byID('shop');
const productList = byID('products');
const categoryBar = byID('categories');
const search = byID('search');
const status = byID('catalogue-status');
const showMore = byID('show-more');
const dialog = byID('product-dialog');
const money = new Intl.NumberFormat('nl-BE', { style: 'currency', currency: 'EUR' });
const pageSize = 8;

let sample = null;
let catalogue = null;
let activeCategory = '';
let visibleCount = pageSize;
let requestSequence = 0;

function node(tag, content, className) {
  const item = document.createElement(tag);
  if (content) item.textContent = content;
  if (className) item.className = className;
  return item;
}

function safeURL(value, base) {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const url = new URL(value, base || window.location.href);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

function photo(img, primary, fallback, base) {
  const first = safeURL(primary, base);
  const second = safeURL(fallback, base);
  img.onerror = () => {
    if (second && img.src !== second) {
      img.src = second;
      return;
    }
    img.hidden = true;
  };
  const source = first || second;
  img.hidden = !source;
  if (source) img.src = source;
  else img.removeAttribute('src');
}

async function getJSON(url) {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(6500),
  });
  if (!response.ok) throw Error('Request failed');
  return response.json();
}

function setText(id, value) {
  const item = byID(id);
  item.textContent = value || '';
  item.hidden = !value;
}

function setLink(id, target) {
  const link = byID(id);
  link.hidden = !target;
  if (target) link.href = target;
  else link.removeAttribute('href');
}

function showShop() {
  const { merchant, operations } = catalogue;
  setText('shop-name', merchant.name);
  setText('shop-address', merchant.address);
  setText('shop-description', merchant.description);
  setText('pickup-instructions', merchant.pickupInstructions);
  photo(byID('shop-logo'), merchant.logoUrl, null, merchant.websiteUrl);
  photo(byID('shop-cover'), merchant.heroImageUrl, null, merchant.websiteUrl);
  setLink('shop-website', safeURL(merchant.websiteUrl));
  const phone = (merchant.phone || '').trim().replace(/[^+0-9]/g, '');
  const email = merchant.email || '';
  setLink('shop-phone', /^\+?[0-9]{5,17}$/.test(phone) ? `tel:${phone}` : '');
  setLink('shop-email', /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? `mailto:${encodeURIComponent(email).replace('%40', '@')}` : '');

  const hours = (operations?.planning?.openingHours || merchant.openingHours || [])
    .filter((item) => item.day && item.hours);
  byID('hours').replaceChildren(...hours.flatMap(({ day, hours: value }) => [node('dt', day), node('dd', value)]));
  byID('shop-hours').hidden = hours.length === 0;
  byID('shop-card').hidden = false;
  byID('catalogue-tools').hidden = false;
}

function price(product) {
  return Number.isInteger(product.priceCents) ? money.format(product.priceCents / 100) : 'Prijs op aanvraag';
}

function unavailable(product) {
  return product.availabilityLabel?.toLocaleLowerCase('nl-BE').includes('uitverkocht')
    || catalogue.operations?.unavailableProductIDs?.includes(product.id);
}

function showProduct(product) {
  setText('detail-name', product.name);
  setText('detail-category', product.category);
  setText('detail-price', price(product));
  setText('detail-description', product.description);
  byID('detail-availability').hidden = !unavailable(product);
  photo(byID('detail-image'), product.imageUrl, product.imageFallbackUrl, catalogue.merchant.websiteUrl);
  dialog.showModal();
}

function productCard(product) {
  const button = node('button', '', 'product-card');
  button.type = 'button';
  const frame = node('div', '', 'product-photo');
  const img = document.createElement('img');
  img.alt = '';
  img.loading = 'lazy';
  img.decoding = 'async';
  photo(img, product.imageUrl, product.imageFallbackUrl, catalogue.merchant.websiteUrl);
  frame.append(img);
  const content = node('div', '', 'product-info');
  content.append(node('strong', product.name), node('span', price(product), 'price'));
  if (unavailable(product)) content.append(node('span', 'Tijdelijk uitverkocht', 'unavailable'));
  button.append(frame, content);
  button.addEventListener('click', () => showProduct(product));
  const listItem = node('li');
  listItem.append(button);
  return listItem;
}

function showCategories() {
  const names = [...new Set(catalogue.products.map((product) => product.category).filter(Boolean))];
  const chips = ['', ...names].map((name) => {
    const button = node('button', name || 'Alles', 'chip');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(activeCategory === name));
    button.addEventListener('click', () => {
      if (activeCategory === name) return;
      activeCategory = name;
      visibleCount = pageSize;
      for (const chip of categoryBar.children) chip.setAttribute('aria-pressed', String(chip === button));
      showProducts();
    });
    return button;
  });
  categoryBar.replaceChildren(...chips);
}

function normal(value) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('nl-BE');
}

function showProducts() {
  if (!catalogue) return;
  const terms = normal(search.value.trim()).split(/\s+/).filter(Boolean);
  const products = catalogue.products.filter((product) => {
    if (activeCategory && product.category !== activeCategory) return false;
    const searchable = normal([product.name, product.description, product.subcategory].filter(Boolean).join(' '));
    return terms.every((term) => searchable.includes(term));
  });
  productList.replaceChildren(...products.slice(0, visibleCount).map(productCard));
  showMore.hidden = products.length <= visibleCount;
  const count = products.length === 1 ? '1 gerecht' : `${products.length} gerechten`;
  const note = sample ? ' · Voorbeeldmenu' : '';
  status.textContent = (products.length ? count : 'Geen gerechten gevonden') + note;
}

async function selectShop(id) {
  const sequence = ++requestSequence;
  catalogue = null;
  byID('shop-card').hidden = true;
  byID('catalogue-tools').hidden = true;
  productList.replaceChildren();
  showMore.hidden = true;
  status.textContent = 'We laden het menu…';
  try {
    const data = sample || await getJSON(`/api/merchants/${encodeURIComponent(id)}`);
    if (!data.merchant?.id || !Array.isArray(data.products)) throw Error('Missing catalogue');
    if (sequence !== requestSequence) return;
    catalogue = data;
    activeCategory = '';
    search.value = '';
    visibleCount = pageSize;
    showShop();
    showCategories();
    showProducts();
  } catch {
    if (sequence === requestSequence) status.textContent = 'Dit menu is tijdelijk niet bereikbaar.';
  }
}

async function loadShops() {
  let shops;
  try {
    const directory = await getJSON('/api/merchants');
    if (!Array.isArray(directory.merchants)) throw Error('Missing directory');
    shops = directory.merchants;
    byID('owner-link').hidden = false;
  } catch {
    byID('owner-preview').hidden = false;
    try {
      sample = await getJSON('/catalogue.json');
      shops = sample.merchant?.id ? [sample.merchant] : [];
    } catch {
      status.textContent = 'De afhaalzaken zijn tijdelijk niet bereikbaar.';
      return;
    }
  }
  if (!shops.length) {
    status.textContent = 'Er staan nog geen afhaalzaken online.';
    return;
  }
  shopSelect.replaceChildren(...shops.map((shop) => {
    const option = node('option', shop.name);
    option.value = shop.id;
    return option;
  }));
  shopSelect.parentElement.hidden = shops.length < 2;
  const requested = new URLSearchParams(location.search).get('zaak');
  if (shops.some((shop) => shop.id === requested)) shopSelect.value = requested;
  await selectShop(shopSelect.value);
}

search.addEventListener('input', () => {
  visibleCount = pageSize;
  showProducts();
});
shopSelect.addEventListener('change', () => selectShop(shopSelect.value));
showMore.addEventListener('click', () => {
  const previous = visibleCount;
  visibleCount += pageSize;
  showProducts();
  productList.children[previous]?.firstElementChild?.focus();
});
loadShops();

// This demo keeps its own state in this page. It never calls account or order APIs.
function setupDemo() {
  const menu = [
    { id: 'club', name: 'Broodje club', priceCents: 520, available: true },
    { id: 'kip', name: 'Broodje kip curry', priceCents: 495, available: true },
    { id: 'veggie', name: 'Broodje hummus en groentjes', priceCents: 550, available: true },
  ];
  const stages = [
    { label: 'Ontvangen', action: 'Start de bereiding' },
    { label: 'In bereiding', action: 'Zet klaar voor afhaling' },
    { label: 'Klaar om af te halen', action: 'Markeer als afgehaald' },
    { label: 'Afgehaald' },
  ];
  const orders = [];
  const clock = new Intl.DateTimeFormat('nl-BE', {
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Brussels',
  });
  const date = new Intl.DateTimeFormat('nl-BE', { dateStyle: 'short', timeZone: 'Europe/Brussels' });
  const roles = [...document.querySelectorAll('[data-demo-role]')];
  const customer = byID('demo-customer');
  const owner = byID('demo-owner');
  const cart = byID('demo-cart');
  const menuForm = byID('demo-menu');
  const product = byID('demo-product');
  const pickup = byID('demo-pickup');
  const quantity = byID('demo-quantity');
  const menuProduct = byID('demo-menu-product');
  const menuPrice = byID('demo-menu-price');
  const menuAvailable = menuForm.elements.namedItem('available');
  const placeOrder = cart.querySelector('button[type="submit"]');
  const productFor = (select) => menu.find((item) => item.id === select.value);
  const announce = (message) => { byID('demo-feedback').textContent = message; };

  function options(select, items, value, label) {
    const current = select.value;
    select.replaceChildren(...items.map((item) => {
      const option = node('option', label(item));
      option.value = value(item);
      return option;
    }));
    if (Array.from(select.options).some((option) => option.value === current)) select.value = current;
  }

  function updateTotal() {
    const item = productFor(product);
    placeOrder.disabled = !item || !quantity.validity.valid;
    byID('demo-total').textContent = placeOrder.disabled ? '' : money.format(item.priceCents * quantity.valueAsNumber / 100);
  }

  function updateMenu() {
    options(product, menu.filter((item) => item.available), (item) => item.id, (item) => item.name + ' · ' + price(item));
    byID('demo-no-products').hidden = product.options.length > 0;
    product.disabled = !product.options.length;
    updateTotal();
  }

  function updatePickup() {
    const minute = 60 * 1000;
    const now = Date.now();
    const today = date.format(now);
    options(pickup, [15, 30, 45].map((offset) => now + offset * minute), String, (time) => {
      const day = date.format(time) === today ? 'Vandaag' : 'Morgen';
      return day + ' om ' + clock.format(time);
    });
  }

  function loadMenuItem() {
    const item = productFor(menuProduct);
    menuPrice.value = (item.priceCents / 100).toFixed(2);
    menuAvailable.checked = item.available;
  }

  function orderCard(order, isOwner, animatedOrder) {
    const card = node('article', '', 'demo-order');
    const stage = stages[order.stage];
    const title = node('strong', '#' + order.number + ' · ' + order.quantity + '× ' + order.product);
    const details = [order.pickup, money.format(order.totalCents / 100)];
    if (isOwner) details.unshift('Alex Demo');
    if (order.omitTomato) details.push('zonder tomaat');
    const state = node('span', stage.label, 'demo-status-label');
    state.tabIndex = -1;
    const progress = node('progress');
    progress.max = stages.length;
    progress.value = order.stage + 1;
    progress.setAttribute('aria-label', 'Bestelling ' + order.number + ' · ' + stage.label);
    const previous = order === animatedOrder ? order.stage / (order.stage + 1) : 1;
    progress.style.setProperty('--demo-previous', String(previous));
    card.append(title, node('p', details.join(' · ')), state, progress);
    if (isOwner && stage.action) {
      const next = node('button', stage.action, 'button subtle');
      next.type = 'button';
      next.addEventListener('click', () => {
        order.stage += 1;
        showOrders(order);
        announce('Testbestelling #' + order.number + ' staat op ' + stages[order.stage].label.toLocaleLowerCase('nl-BE') + '.');
      });
      card.append(next);
    }
    return card;
  }

  function showOrders(animatedOrder) {
    for (const [id, isOwner] of [['demo-tracking', false], ['demo-queue', true]]) {
      const list = byID(id);
      const cards = orders.map((order) => orderCard(order, isOwner, animatedOrder));
      list.replaceChildren(...(cards.length ? cards : [node('p', 'Hier verschijnen je testbestellingen.')]));
      if (animatedOrder && isOwner) {
        const card = cards[orders.indexOf(animatedOrder)];
        (card.querySelector('button') || card.querySelector('.demo-status-label')).focus({ preventScroll: true });
      }
    }
  }

  function openRole(role) {
    customer.hidden = role !== 'customer';
    owner.hidden = role !== 'owner';
    for (const button of roles) button.setAttribute('aria-pressed', String(button.dataset.demoRole === role));
    if (!customer.hidden && Number(pickup.value) <= Date.now()) updatePickup();
    const panel = customer.hidden ? owner : customer;
    panel.querySelector('h3').focus({ preventScroll: true });
    announce('');
  }

  for (const button of roles) button.addEventListener('click', () => openRole(button.dataset.demoRole));
  document.querySelector('.owner-demo-link').addEventListener('click', () => openRole('owner'));
  product.addEventListener('change', updateTotal);
  quantity.addEventListener('input', updateTotal);
  menuProduct.addEventListener('change', loadMenuItem);

  menuForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const item = productFor(menuProduct);
    if (!item || !menuPrice.validity.valid) return;
    item.priceCents = Math.round(menuPrice.valueAsNumber * 100);
    item.available = menuAvailable.checked;
    updateMenu();
    announce(item.name + ' is bijgewerkt in het demomenu.');
  });

  cart.addEventListener('submit', (event) => {
    event.preventDefault();
    const item = productFor(product);
    if (!item?.available || !quantity.validity.valid) return;
    if (Number(pickup.value) <= Date.now()) {
      updatePickup();
      pickup.focus();
      announce('Kies een nieuw afhaalmoment voor je testbestelling.');
      return;
    }
    const count = quantity.valueAsNumber;
    const order = {
      number: orders.length + 1,
      product: item.name,
      quantity: count,
      totalCents: item.priceCents * count,
      omitTomato: cart.elements.namedItem('omitTomato').checked,
      pickup: pickup.selectedOptions[0].textContent,
      stage: 0,
    };
    orders.unshift(order);
    announce('Testbestelling #' + order.number + ' staat in de eigenaarsdemo.');
    showOrders();
  });

  updateMenu();
  updatePickup();
  options(menuProduct, menu, (item) => item.id, (item) => item.name);
  loadMenuItem();
  showOrders();
}

setupDemo();
