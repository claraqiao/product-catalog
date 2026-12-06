(async () => {
  const $ = id => document.getElementById(id);
  const view = new URLSearchParams(location.search).get('view');
  if (view === 'sale' || view === 'preorder' || location.pathname.startsWith('/admin')) return;
  const dialog = $('cart-dialog');
  const orderForm = $('cart-order');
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
  }
  function update() {
    save(cartKey, lines);
    const count = lines.reduce((n, line) => n + line.quantity, 0);
    $('cart-count').textContent = count ? '(' + count + ')' : '';
    const subtotal = lines.reduce((n, line) => n + line.quantity * line.price, 0);
    $('cart-total').textContent = money(subtotal + (count ? fees[orderForm.shipping.value] : 0));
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
  let config;
  try { config = await api('config'); } catch { return; }
  if (!config.enabled) return;
  fees = config.fees;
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
  orderForm.addEventListener('change', update);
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
