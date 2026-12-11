(async () => {
  const $ = id => document.getElementById(id);
  const view = new URLSearchParams(location.search).get('view');
  if (view === 'preorder' || location.pathname.startsWith('/admin')) return;
  const dialog = $('cart-dialog');
  const orderForm = $('cart-order');
  const shipping = orderForm.elements.shipping;
  const cartKey = 'yati-cart-v1';
  const pendingKey = 'yati-order-token-v1';
  const receiptKey = 'yati-order-receipt-v1';
  const newToken = () => crypto.randomUUID();
  function read(key, fallback) {
    try { return JSON.parse(sessionStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  }
  function save(key, value) {
    try { sessionStorage.setItem(key, JSON.stringify(value)); } catch {}
  }
  let lines = read(cartKey, []);
  if (!Array.isArray(lines)) lines = [];
  let token = read(pendingKey, null) || newToken();
  let order = read(receiptKey, null);
  let product;
  let fees;
  const money = amount => 'NT$ ' + amount.toLocaleString('zh-TW');
  async function api(path, payload) {
    const options = payload ? {method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(payload)} : {};
    const response = await fetch('/api/checkout/' + path, options);
    const data = await response.json();
    if (!response.ok) throw Error(data.error || '訂單服務暫時無法使用');
    return data;
  }
  function show(id) {
    for (const panel of ['cart-add','cart-checkout','cart-receipt']) $(panel).hidden = panel !== id;
    $('cart-status').textContent = '';
    if (!dialog.open) dialog.showModal();
    if (id === 'cart-checkout' && lines.length && shipping.value !== 'postal') loadPickupStores();
  }
  function update() {
    save(cartKey, lines);
    const count = lines.reduce((n, line) => n + line.quantity, 0);
    $('cart-count').textContent = count ? String(count) : '';
    const subtotal = lines.reduce((n, line) => n + line.quantity * line.price, 0);
    $('cart-total').textContent = money(subtotal + (count ? fees[shipping.value] : 0));
    orderForm.hidden = !count;
    $('cart-lines').replaceChildren(...lines.map((line, index) => {
      const item = document.createElement('li');
      const description = document.createElement('span');
      description.textContent = `${line.sku} ${line.name} · ${line.variant} × ${line.quantity} · ${money(line.price * line.quantity)}`;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '移除';
      remove.addEventListener('click', () => { lines.splice(index, 1); update(); });
      item.append(description, remove);
      return item;
    }));
    if (!count) $('cart-lines').textContent = '購物車目前沒有商品。';
  }
  function showReceipt() {
    $('cart-receipt-number').textContent = '訂單編號 ' + order.number;
    $('cart-receipt-total').textContent = '應匯總額 ' + money(order.total);
    $('cart-receipt-bank').textContent = order.bank + '　' + order.account;
    $('cart-transfer').hidden = !!order.reported;
    show('cart-receipt');
    if (order.reported) $('cart-status').textContent = '已回報匯款，待店家核對。';
  }
  const sizeOrder = ['XS', 'S', 'M', 'L', 'XL', '2L', '3L', '4L'];
  function options(text) {
    return [...new Set(String(text ?? '').split(/[\r\n,，、;；\/／]+/).map(value => value.trim()).filter(Boolean))];
  }
  function sizes(text) {
    return [...new Set(options(text).flatMap(value => {
      const match = /^([A-Z0-9]+)\s*[-–—~～至到]\s*([A-Z0-9]+)$/i.exec(value);
      if (!match) return [value];
      const start = sizeOrder.indexOf(match[1].toUpperCase());
      const end = sizeOrder.indexOf(match[2].toUpperCase());
      return start >= 0 && end >= start ? sizeOrder.slice(start, end + 1) : [value];
    }))];
  }
  function setOptions(id, values, placeholder) {
    const select = $(id);
    select.replaceChildren();
    select.required = values.length > 0;
    if (values.length > 1) select.add(new Option(placeholder, ''));
    if (!values.length) select.add(new Option('未標示', ''));
    for (const value of values) select.add(new Option(value, value));
    select.disabled = !values.length;
  }
  const pickupCity = $('pickup-city');
  const pickupDistrict = $('pickup-district');
  const pickupQuery = $('pickup-query');
  const pickupStore = $('pickup-store');
  const pickupInput = orderForm.elements.store;
  const pickupMap = $('pickup-map');
  const addressMap = $('pickup-address-map');
  const collator = new Intl.Collator('zh-TW');
  const storeMapLinks = {
    seven: ['7‑ELEVEN', 'https://emap.pcsc.com.tw/'],
    family: ['全家', 'https://www.family.com.tw/Marketing/storemap/'],
  };
  let pickupDirectory;
  let loadingPickupStores = false;
  let selectedStoreText = '';

  function fillPickupOptions(select, choices, placeholder) {
    select.replaceChildren(new Option(placeholder, ''));
    for (const [value, label] of choices) select.add(new Option(label, value));
    select.disabled = !choices.length;
  }

  function clearSelectedStore() {
    if (selectedStoreText && pickupInput.value === selectedStoreText) pickupInput.value = '';
    selectedStoreText = '';
    addressMap.hidden = true;
  }

  function pickupAreas() {
    return pickupDirectory?.[shipping.value]?.[pickupCity.value] ?? {};
  }

  function listPickupStores() {
    const stores = pickupAreas()[pickupDistrict.value] ?? [];
    const normalize = value => value.normalize('NFKC').replace(/台/g, '臺').replace(/\s+/g, '');
    const query = normalize(pickupQuery.value);
    const choices = stores.filter(row => normalize(row.join(' ')).includes(query))
      .sort((a, b) => collator.compare(a[1], b[1]))
      .map(([id, name, address]) => [id, `${name}｜${address}（${id}）`]);
    const current = pickupStore.value;
    fillPickupOptions(pickupStore, choices, pickupDistrict.value && !choices.length ? '找不到符合的門市' : '請選門市');
    if (choices.some(([id]) => id === current)) pickupStore.value = current;
    pickupQuery.disabled = !stores.length;
  }

  function listPickupDistricts() {
    const options = Object.keys(pickupAreas()).sort(collator.compare).map(value => [value, value]);
    fillPickupOptions(pickupDistrict, options, '請選鄉鎮市區');
    pickupQuery.value = '';
    listPickupStores();
  }

  function listPickupCities() {
    const cities = pickupDirectory?.[shipping.value] ?? {};
    const options = Object.keys(cities).sort(collator.compare).map(value => [value, value]);
    fillPickupOptions(pickupCity, options, '請選縣市');
    listPickupDistricts();
  }

  async function loadPickupStores() {
    if (pickupDirectory || loadingPickupStores) return;
    loadingPickupStores = true;
    const status = $('pickup-status');
    status.hidden = false;
    status.textContent = '載入門市清單中…';
    try {
      const response = await fetch('/assets/pickup-stores.json', {signal: AbortSignal.timeout(8000)});
      if (!response.ok) throw Error('Unable to load pickup stores');
      const data = await response.json();
      if (!data.seven || !data.family) throw Error('Invalid pickup store directory');
      pickupDirectory = data;
      listPickupCities();
      $('pickup-filters').hidden = false;
      $('pickup-source').hidden = false;
      status.hidden = true;
    } catch {
      status.textContent = '門市清單暫時無法載入，可查詢官方地圖並填入店名或店號。';
    } finally {
      loadingPickupStores = false;
    }
  }

  pickupCity.addEventListener('change', () => {
    clearSelectedStore();
    listPickupDistricts();
  });
  pickupDistrict.addEventListener('change', () => {
    clearSelectedStore();
    pickupQuery.value = '';
    pickupStore.value = '';
    listPickupStores();
  });
  pickupQuery.addEventListener('input', listPickupStores);
  pickupStore.addEventListener('change', () => {
    clearSelectedStore();
    const row = pickupAreas()[pickupDistrict.value]?.find(([id]) => id === pickupStore.value);
    if (!row) return;
    const [id, name, address] = row;
    selectedStoreText = `${name}（${id}）${address}`;
    pickupInput.value = selectedStoreText;
    addressMap.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(address);
    addressMap.hidden = false;
  });
  pickupInput.addEventListener('input', () => {
    selectedStoreText = '';
    pickupStore.value = '';
    addressMap.hidden = true;
  });
  shipping.addEventListener('change', () => {
    clearSelectedStore();
    pickupInput.value = '';
    const postal = shipping.value === 'postal';
    $('pickup-picker').hidden = postal;
    $('pickup-picker').disabled = postal;
    $('postal-address').hidden = !postal;
    orderForm.elements.address.disabled = !postal;
    if (!postal) {
      const [label, url] = storeMapLinks[shipping.value];
      pickupMap.href = url;
      pickupMap.textContent = `查看 ${label} 官方門市地圖`;
      listPickupCities();
      loadPickupStores();
    }
    update();
  });

  let config;
  try { config = await api('config'); } catch { return; }
  if (!config.enabled) return;
  fees = config.fees;
  const postalOption = shipping.querySelector('[value="postal"]');
  postalOption.hidden = postalOption.disabled = !Object.hasOwn(fees, 'postal');
  $('open-cart').hidden = false;
  const reveal = () => {
    for (const button of document.querySelectorAll('.add-cart[hidden]')) button.hidden = false;
  };
  new MutationObserver(reveal).observe($('grid'), {childList:true, subtree:true});
  reveal();
  $('open-cart').addEventListener('click', () => order ? showReceipt() : show('cart-checkout'));
  document.addEventListener('catalog:add-cart', event => {
    if (order) { showReceipt(); return; }
    product = event.detail;
    $('cart-product').textContent = product.sku === product.name ? product.sku : product.sku + ' ' + product.name;
    $('cart-add').reset();
    setOptions('cart-size', sizes(product.series), '請選尺寸');
    setOptions('cart-color', options(product.specification), '請選顏色');
    show('cart-add');
  });
  $('cart-add').addEventListener('submit', event => {
    event.preventDefault();
    if (!product) return;
    const data = new FormData(event.currentTarget);
    const variant = [data.get('size'), data.get('color')].filter(Boolean).join('／') || '規格未標示';
    const quantity = Number(data.get('quantity'));
    const existing = lines.find(line => line.sku === product.sku && line.variant === variant);
    if (!variant || quantity + (existing?.quantity || 0) > 20 || (!existing && lines.length >= 20)) {
      $('cart-status').textContent = '每筆最多 20 項，每項最多 20 件，請確認規格和數量。';
      return;
    }
    if (existing) existing.quantity += quantity;
    else lines.push({sku:product.sku, name:product.name, price:Number(product.price), variant, quantity});
    update();
    show('cart-checkout');
  });
  orderForm.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = event.submitter;
    if (submit.disabled || order) return;
    submit.disabled = true;
    save(pendingKey, token);
    try {
      order = await api('orders', {...Object.fromEntries(new FormData(orderForm)), token, lines});
      save(receiptKey, order);
      lines = [];
      update();
      showReceipt();
    } catch (error) { $('cart-status').textContent = error.message; }
    finally { submit.disabled = false; }
  });
  $('cart-transfer').addEventListener('submit', async event => {
    event.preventDefault();
    const submit = event.submitter;
    submit.disabled = true;
    try {
      await api('transfer', {token, suffix: new FormData(event.currentTarget).get('suffix')});
      order.reported = true;
      save(receiptKey, order);
      showReceipt();
    } catch (error) { $('cart-status').textContent = error.message; }
    finally { submit.disabled = false; }
  });
  $('cart-new').addEventListener('click', () => {
    order = null;
    token = newToken();
    save(receiptKey, null);
    save(pendingKey, token);
    show('cart-checkout');
  });
  update();
})();
