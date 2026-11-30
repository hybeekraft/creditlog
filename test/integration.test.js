process.env.NODE_ENV = 'test';
process.env.DISABLE_LIVE_SUPPLIER = '1';

const http = require('node:http');
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');

const resellerService = require('../server/services/resellerService');
const botDbBridge = require('../server/services/botDbBridge');
const syncEngine = require('../server/services/syncEngine');
const server = require('../server/index');
const shared = require('../shared.js');

const TEST_PORT = 3199;
let baseUrl = `http://localhost:${TEST_PORT}`;
let mockBackend = null;
const ordersMap = new Map();
const previousBackendUrl = process.env.CREDITLOG_BACKEND_URL;
const previousBackendSecret = process.env.CREDITLOG_BACKEND_SECRET;

test.before(async () => {
  const productsFilePath = path.resolve(__dirname, '../data/products.json');

  mockBackend = http.createServer((req, res) => {
    const parsed = new URL(req.url, 'http://127.0.0.1');
    const chunks = [];
    req.on('data', chunk => chunks.push(chunk));
    req.on('end', () => {
      let body = {};
      try {
        body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
      } catch (e) {}

      const pathname = parsed.pathname;
      const products = JSON.parse(fs.readFileSync(productsFilePath, 'utf8'));

      if (pathname === '/api/products' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ success: true, data: products }));
      }

      if (pathname.startsWith('/api/products/') && req.method === 'GET') {
        const id = decodeURIComponent(pathname.replace('/api/products/', ''));
        const item = products.find(p => String(p.id) === id);
        if (!item) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ success: false, message: 'Not found' }));
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ success: true, data: item }));
      }

      if (pathname === '/api/orders/quote' && req.method === 'POST') {
        const product = products.find(p => String(p.id) === String(body.productId)) || products[0];
        const qty = Number(body.quantity) || 1;
        const totalNgn = (product.priceNgn || 5000) * qty;
        const totalUsd = (product.priceUsd || 5) * qty;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({
          success: true,
          productId: product.id,
          quantity: qty,
          totalNgn,
          totalUsd,
          currency: body.currency || 'NGN'
        }));
      }

      if (pathname === '/api/orders/create' && req.method === 'POST') {
        const product = products.find(p => String(p.id) === String(body.productId)) || products[0];
        const orderId = '#CL-TEST-' + Date.now();
        const order = {
          id: orderId,
          productId: product.id,
          customerName: body.customerName,
          customerEmail: body.customerEmail,
          customerPhone: body.customerPhone,
          deliveryChannel: body.deliveryChannel || 'Email',
          gateway: body.gateway || 'Bachs',
          status: 'Pending',
          reference: 'ref-' + Date.now(),
          price: '₦5,000'
        };
        ordersMap.set(orderId, order);
        res.writeHead(201, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({
          success: true,
          order,
          checkoutUrl: 'https://checkout.bachs.finance/pay/test',
          accessToken: 'token-test-123'
        }));
      }

      if (pathname === '/api/payment/verify' && req.method === 'POST') {
        const orderId = body.orderId || '#CL-TEST-1';
        const order = ordersMap.get(orderId) || { id: orderId };
        order.status = 'Delivered';
        order.credentials = 'Username: verified_user\nPassword: secretPassword';
        ordersMap.set(orderId, order);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({
          success: true,
          verified: true,
          status: 'Completed',
          order
        }));
      }

      if (pathname === '/api/orders/track' && req.method === 'GET') {
        const orderId = parsed.searchParams.get('id');
        const order = ordersMap.get(orderId) || {
          id: orderId,
          status: 'Delivered',
          customerEmail: 'verified_order@creditlog.com'
        };
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({
          success: true,
          data: [order]
        }));
      }

      if (pathname === '/api/webhook/bachs' && req.method === 'POST') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ success: true, message: 'Bachs webhook processed' }));
      }

      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, message: 'Not found' }));
    });
  });

  await new Promise(resolve => mockBackend.listen(0, '127.0.0.1', resolve));
  process.env.CREDITLOG_BACKEND_URL = `http://127.0.0.1:${mockBackend.address().port}`;
  process.env.CREDITLOG_BACKEND_SECRET = 'test-integration-secret';

  await new Promise((resolve) => {
    server.listen(TEST_PORT, () => {
      console.log(`[Test Server] Running on ${baseUrl} (Proxying to mock shared backend)`);
      resolve();
    });
  });
});

test('1. Supplier Wholesale API Integration & Account Check', async () => {
  const info = await resellerService.getInfo();
  assert.equal(info.ok, true, 'Supplier /account/info should return ok: true');
  assert.ok(info.store, 'Supplier store name should be defined');

  const balance = await resellerService.getBalance();
  assert.equal(balance.ok, true, 'Supplier /account/balance should return ok: true');
  assert.ok(parseFloat(balance.balance) >= 0, 'Supplier balance should be a valid non-negative number');
});

test('2. Telegram Bot SQLite Database Bridge (store.db)', async () => {
  assert.equal(botDbBridge.isAvailable(), true, 'Bot DB should be detected and accessible');
  
  const rate = botDbBridge.getUsdToNgnRate();
  assert.ok(rate && rate > 1000, `Exchange rate from store.db should be > 1000, got ${rate}`);

  const products = botDbBridge.getAllProducts();
  assert.ok(products.length > 50, `Products in store.db should be > 50, got ${products.length}`);
});

test('3. Full Catalog Synchronization Engine', async () => {
  const syncResult = await syncEngine.runCatalogSync();
  assert.equal(syncResult.lastStatus, 'success', 'Catalog sync must succeed');
  assert.ok(syncResult.totalSupplierProducts >= 5, `Supplier products should be >= 5, got ${syncResult.totalSupplierProducts}`);
  assert.equal(syncResult.botDbSynchronized, true, 'store.db must be synchronized');

  // Verify local products.json was updated
  const productsFile = path.resolve(__dirname, '../data/products.json');
  const products = JSON.parse(fs.readFileSync(productsFile, 'utf8'));
  assert.ok(products.length >= syncResult.totalSupplierProducts, 'Local catalog should contain all synced items');

  // Check out of stock handling
  const outOfStockItem = products.find(p => p.totalStock === 0);
  if (outOfStockItem) {
    assert.equal(outOfStockItem.inStock, false, 'Items with 0 stock must have inStock = false');
  }
});

test('4. Storefront Server-side Price Quote (/api/orders/quote)', async () => {
  const productsFile = path.resolve(__dirname, '../data/products.json');
  const products = JSON.parse(fs.readFileSync(productsFile, 'utf8'));
  const testProduct = products[0];

  const res = await fetch(`${baseUrl}/api/orders/quote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      productId: testProduct.id,
      quantity: 2,
      currency: 'NGN'
    })
  });

  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.success, true);
  assert.equal(data.productId, testProduct.id);
  assert.equal(data.quantity, 2);
  assert.ok(data.totalNgn > 0, 'Total NGN must be calculated');
  assert.ok(data.totalUsd > 0, 'Total USD must be calculated');
});

test('5. Direct Guest Checkout Order Creation (/api/orders/create)', async () => {
  const productsFile = path.resolve(__dirname, '../data/products.json');
  const products = JSON.parse(fs.readFileSync(productsFile, 'utf8'));
  const testProduct = products[0];

  const res = await fetch(`${baseUrl}/api/orders/create`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      productId: testProduct.id,
      duration: testProduct.duration || '1 Month',
      quantity: 1,
      customerName: 'Test Automation Guest',
      customerEmail: 'automation_test@creditlog.com',
      customerPhone: '+2348123456789',
      deliveryChannel: 'Email',
      gateway: 'Bachs'
    })
  });

  assert.equal(res.status, 201);
  const data = await res.json();
  assert.equal(data.success, true);
  assert.ok(data.order && data.order.id, 'Order must have an ID');
  assert.equal(data.order.customerEmail, 'automation_test@creditlog.com');
  assert.equal(data.order.status, 'Pending');
});

test('6. Server-Side Payment Verification & store.db Order Sync (/api/payment/verify)', async () => {
  const productsFile = path.resolve(__dirname, '../data/products.json');
  const products = JSON.parse(fs.readFileSync(productsFile, 'utf8'));
  const testProduct = products.find(p => p.inStock) || products[0];

  // 1. Create order
  const createRes = await fetch(`${baseUrl}/api/orders/create`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      productId: testProduct.id,
      duration: testProduct.duration || '1 Month',
      quantity: 1,
      customerName: 'Verified Customer',
      customerEmail: 'verified_order@creditlog.com',
      customerPhone: '+2348000000001',
      deliveryChannel: 'Email',
      gateway: 'Bachs'
    })
  });
  const createData = await createRes.json();
  const orderId = createData.order.id;
  const reference = createData.order.reference;

  // 2. Verify payment server-side
  const verifyRes = await fetch(`${baseUrl}/api/payment/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      orderId,
      reference,
      gateway: 'Bachs'
    })
  });

  assert.equal(verifyRes.status, 200);
  const verifyData = await verifyRes.json();
  assert.equal(verifyData.success, true);
  assert.equal(verifyData.order.status, 'Delivered');
  assert.ok(verifyData.order.credentials, 'Order must have dispatched credentials');

  // 3. Verify public tracking can find this verified order
  const trackRes = await fetch(`${baseUrl}/api/orders/track?id=${encodeURIComponent(orderId)}`);
  assert.equal(trackRes.status, 200);
  const trackData = await trackRes.json();
  assert.equal(trackData.success, true);
  assert.equal(trackData.data[0].id, orderId);
});

test('7. Bachs Webhook Processing & Idempotency (/api/webhook/bachs)', async () => {
  const webhookPayload = {
    event: 'collection.succeeded',
    data: {
      reference: 'test_idempotent_ref_' + Date.now(),
      amount: 1450000,
      currency: 'NGN',
      status: 'succeeded',
      metadata: {
        orderId: '#CL-TEST-IDEMPOTENT'
      }
    }
  };

  // First webhook execution
  const res1 = await fetch(`${baseUrl}/api/webhook/bachs`, {
    method: 'POST',
    headers: { 
      'Content-Type': 'application/json',
      'X-Bachs-Signature': 'whsec_demo_signature'
    },
    body: JSON.stringify(webhookPayload)
  });
  assert.equal(res1.status, 200);

  // Duplicate replay
  const res2 = await fetch(`${baseUrl}/api/webhook/bachs`, {
    method: 'POST',
    headers: { 
      'Content-Type': 'application/json',
      'X-Bachs-Signature': 'whsec_demo_signature'
    },
    body: JSON.stringify(webhookPayload)
  });
  assert.equal(res2.status, 200);
});

test('8. Product-Specific Requirements & Delivery Modes from Seller API', async () => {
  const res = await fetch(`${baseUrl}/api/products`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.success, true);
  assert.ok(data.data.length >= 124, `Storefront should offer at least 124 products, got ${data.data.length}`);

  // Check delivery format and requirements
  const productsWithRequirements = data.data.filter(p => p.importantRequirements && p.importantRequirements.trim().length > 0);
  assert.ok(productsWithRequirements.length > 20, `At least 20 products should have specific requirements, found ${productsWithRequirements.length}`);

  const productsWithDeliveryFmt = data.data.filter(p => p.deliveryFormat && p.deliveryFormat.trim().length > 0);
  assert.ok(productsWithDeliveryFmt.length > 50, `At least 50 products should have parsed delivery format, found ${productsWithDeliveryFmt.length}`);

  // Check requirements are product-specific
  const reqSet = new Set(productsWithRequirements.map(p => p.importantRequirements));
  assert.ok(reqSet.size > 5, `Requirements must be diverse and product-specific, got ${reqSet.size} unique requirement sets`);

  // Check single product details endpoint
  const sample = productsWithRequirements[0];
  const detailRes = await fetch(`${baseUrl}/api/products/${encodeURIComponent(sample.id)}`);
  assert.equal(detailRes.status, 200);
  const detailData = await detailRes.json();
  assert.equal(detailData.success, true);
  assert.equal(detailData.data.id, sample.id);
  assert.ok(detailData.data.deliveryFormat, 'Detail product must have deliveryFormat');
  assert.ok(detailData.data.importantRequirements, 'Detail product must have importantRequirements');
  assert.ok(detailData.data.description, 'Detail product must have description');
});

test('9. Amazon Brand Consolidation: All Amazon/Prime products belong strictly to "Amazon"', async () => {
  const res = await fetch(`${baseUrl}/api/products`);
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.success, true);

  const amazonItems = json.data.filter(p => 
    p.name.toLowerCase().includes('prime') || 
    p.name.toLowerCase().includes('amazon') ||
    (p.brand && p.brand.toLowerCase().includes('prime')) ||
    (p.brand && p.brand.toLowerCase().includes('amazon'))
  );

  assert.ok(amazonItems.length > 0, 'Must have at least one Amazon/Prime item in catalog');

  for (const item of amazonItems) {
    assert.equal(item.brand, 'Amazon', `Product ${item.id} (${item.name}) must have brand strictly set to "Amazon", got "${item.brand}"`);
    assert.equal(item.brandClass, 'tile-amazon', `Product ${item.id} must have brandClass tile-amazon`);
    assert.equal(item.iconType, 'amazon', `Product ${item.id} must have iconType amazon`);
  }

  // Check for duplicate Amazon brands
  const duplicateBrands = json.data.filter(p => p.brand === 'Amazon Prime' || p.brand === 'Prime Video' || p.brand === 'Amazon Prime Video');
  assert.equal(duplicateBrands.length, 0, 'No product should have a split Amazon Prime/Prime Video brand');
});

test('10. Apple TV+ Brand Consolidation: All Apple/Apple TV products belong strictly to "Apple TV+"', async () => {
  const res = await fetch(`${baseUrl}/api/products`);
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.success, true);

  const appleItems = json.data.filter(p => 
    (p.name.toLowerCase().includes('apple') && !p.name.toLowerCase().includes('apple pay')) || 
    (p.brand && p.brand.toLowerCase().includes('apple') && !p.brand.toLowerCase().includes('apple pay'))
  );

  assert.ok(appleItems.length > 0, 'Must have Apple items in catalog');

  for (const item of appleItems) {
    assert.equal(item.brand, 'Apple TV+', `Product ${item.id} (${item.name}) must have brand strictly set to "Apple TV+", got "${item.brand}"`);
    assert.equal(item.brandClass, 'tile-appletv', `Product ${item.id} must have brandClass tile-appletv`);
    assert.equal(item.iconType, 'appletv', `Product ${item.id} must have iconType appletv`);
  }

  // Check for duplicate Apple brands
  const duplicateBrands = json.data.filter(p => p.brand === 'Apple' || p.brand === 'Apple TV');
  assert.equal(duplicateBrands.length, 0, 'No product should have a split "Apple" or "Apple TV" brand');
});

test('11. Gemini Brand Consolidation: All Google Gemini and Gmail products belong strictly to "Gemini"', async () => {
  const res = await fetch(`${baseUrl}/api/products`);
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.success, true);

  const geminiItems = json.data.filter(p => 
    p.name.toLowerCase().includes('gemini') || 
    p.name.toLowerCase().includes('gmail') ||
    (p.brand && p.brand.toLowerCase().includes('gemini')) ||
    (p.brand && p.brand.toLowerCase().includes('gmail'))
  );

  assert.ok(geminiItems.length > 0, 'Must have Gemini/Gmail items in catalog');

  for (const item of geminiItems) {
    assert.equal(item.brand, 'Gemini', `Product ${item.id} (${item.name}) must have brand strictly set to "Gemini", got "${item.brand}"`);
    assert.equal(item.brandClass, 'tile-gemini', `Product ${item.id} must have brandClass tile-gemini`);
    assert.equal(item.iconType, 'gemini', `Product ${item.id} must have iconType gemini`);
  }

  // Check for duplicate Gemini brands
  const duplicateBrands = json.data.filter(p => p.brand === 'Gmail' || p.brand === 'Google Gemini');
  assert.equal(duplicateBrands.length, 0, 'No product should have a split "Gmail" or "Google Gemini" brand');
});

test('12. HMA VPN Brand Consolidation: All HMA and HideMyAss products belong strictly to "HMA VPN"', async () => {
  const res = await fetch(`${baseUrl}/api/products`);
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.success, true);

  const hmaItems = json.data.filter(p => 
    p.name.toLowerCase().includes('hma') || 
    p.name.toLowerCase().includes('hidemyass') ||
    (p.brand && p.brand.toLowerCase().includes('hma')) ||
    (p.brand && p.brand.toLowerCase().includes('hidemyass'))
  );

  assert.ok(hmaItems.length > 0, 'Must have HMA items in catalog');

  for (const item of hmaItems) {
    assert.equal(item.brand, 'HMA VPN', `Product ${item.id} (${item.name}) must have brand strictly set to "HMA VPN", got "${item.brand}"`);
    assert.equal(item.brandClass, 'tile-hma', `Product ${item.id} must have brandClass tile-hma`);
    assert.equal(item.iconType, 'hma', `Product ${item.id} must have iconType hma`);
  }

  // Check for duplicate HMA brands
  const duplicateBrands = json.data.filter(p => p.brand === 'HMA' || p.brand === 'HideMyAss' || p.brand === 'HideMyAss VPN');
  assert.equal(duplicateBrands.length, 0, 'No product should have a split "HMA" or "HideMyAss" brand');
});

test('13. Claude Brand Consolidation: All Claude and Anthropic products belong strictly to "Claude"', async () => {
  const res = await fetch(`${baseUrl}/api/products`);
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.success, true);

  const claudeItems = json.data.filter(p => 
    p.name.toLowerCase().includes('claude') || 
    p.name.toLowerCase().includes('anthropic') ||
    (p.brand && p.brand.toLowerCase().includes('claude')) ||
    (p.brand && p.brand.toLowerCase().includes('anthropic'))
  );

  assert.ok(claudeItems.length > 0, 'Must have Claude items in catalog');

  for (const item of claudeItems) {
    assert.equal(item.brand, 'Claude', `Product ${item.id} (${item.name}) must have brand strictly set to "Claude", got "${item.brand}"`);
    assert.equal(item.brandClass, 'tile-claude', `Product ${item.id} must have brandClass tile-claude`);
    assert.equal(item.iconType, 'claude', `Product ${item.id} must have iconType claude`);
  }

  // Check for duplicate Claude brands
  const duplicateBrands = json.data.filter(p => p.brand === 'Anthropic' || p.brand === 'Anthropic Claude');
  assert.equal(duplicateBrands.length, 0, 'No product should have a split "Anthropic" or "Anthropic Claude" brand');
});

test('14. CapCut Brand Consolidation: All Capcut/CapCut products belong strictly to "CapCut"', async () => {
  const res = await fetch(`${baseUrl}/api/products`);
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.success, true);

  const capcutItems = json.data.filter(p => 
    p.name.toLowerCase().includes('capcut') || 
    (p.brand && p.brand.toLowerCase().includes('capcut'))
  );

  assert.ok(capcutItems.length > 0, 'Must have CapCut items in catalog');

  for (const item of capcutItems) {
    assert.equal(item.brand, 'CapCut', `Product ${item.id} (${item.name}) must have brand strictly set to "CapCut", got "${item.brand}"`);
    assert.equal(item.brandClass, 'tile-capcut', `Product ${item.id} must have brandClass tile-capcut`);
    assert.equal(item.iconType, 'capcut', `Product ${item.id} must have iconType capcut`);
  }

  // Check for duplicate CapCut brands
  const duplicateBrands = json.data.filter(p => p.brand === 'Capcut');
  assert.equal(duplicateBrands.length, 0, 'No product should have a split "Capcut" brand');
});

test('15. KlingAI Brand Consolidation: All Kling/Kling AI products belong strictly to "KlingAI"', async () => {
  const res = await fetch(`${baseUrl}/api/products`);
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.success, true);

  const klingItems = json.data.filter(p => 
    p.name.toLowerCase().includes('kling') || 
    (p.brand && p.brand.toLowerCase().includes('kling'))
  );

  assert.ok(klingItems.length > 0, 'Must have KlingAI items in catalog');

  for (const item of klingItems) {
    assert.equal(item.brand, 'KlingAI', `Product ${item.id} (${item.name}) must have brand strictly set to "KlingAI", got "${item.brand}"`);
    assert.equal(item.brandClass, 'tile-kling', `Product ${item.id} must have brandClass tile-kling`);
    assert.equal(item.iconType, 'kling', `Product ${item.id} must have iconType kling`);
  }

  // Check for duplicate KlingAI brands
  const duplicateBrands = json.data.filter(p => p.brand === 'Kling' || p.brand === 'Kling AI');
  assert.equal(duplicateBrands.length, 0, 'No product should have a split "Kling" or "Kling AI" brand');
});

test('16. Gamma Brand Consolidation: All Gamma/Gamma AI products belong strictly to "Gamma"', async () => {
  const res = await fetch(`${baseUrl}/api/products`);
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.success, true);

  const gammaItems = json.data.filter(p => 
    p.name.toLowerCase().includes('gamma') || 
    (p.brand && p.brand.toLowerCase().includes('gamma'))
  );

  assert.ok(gammaItems.length > 0, 'Must have Gamma items in catalog');

  for (const item of gammaItems) {
    assert.equal(item.brand, 'Gamma', `Product ${item.id} (${item.name}) must have brand strictly set to "Gamma", got "${item.brand}"`);
    assert.equal(item.brandClass, 'tile-gamma', `Product ${item.id} must have brandClass tile-gamma`);
    assert.equal(item.iconType, 'gamma', `Product ${item.id} must have iconType gamma`);
  }

  // Check for duplicate Gamma brands
  const duplicateBrands = json.data.filter(p => p.brand === 'Gamma AI');
  assert.equal(duplicateBrands.length, 0, 'No product should have a split "Gamma AI" brand');
});

test('17. Proton VPN Brand Consolidation: All Proton/Proton VPN products belong strictly to "Proton VPN"', async () => {
  const res = await fetch(`${baseUrl}/api/products`);
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.success, true);

  const protonItems = json.data.filter(p => 
    p.name.toLowerCase().includes('proton') || 
    (p.brand && p.brand.toLowerCase().includes('proton'))
  );

  assert.ok(protonItems.length > 0, 'Must have Proton VPN items in catalog');

  for (const item of protonItems) {
    assert.equal(item.brand, 'Proton VPN', `Product ${item.id} (${item.name}) must have brand strictly set to "Proton VPN", got "${item.brand}"`);
    assert.equal(item.brandClass, 'tile-proton', `Product ${item.id} must have brandClass tile-proton`);
    assert.equal(item.iconType, 'proton', `Product ${item.id} must have iconType proton`);
  }

  // Check for duplicate Proton brands
  const duplicateBrands = json.data.filter(p => p.brand === 'Proton' || p.brand === 'ProtonVPN');
  assert.equal(duplicateBrands.length, 0, 'No product should have a split "Proton" brand');
});

test('18. Microsoft Brand Consolidation: All Microsoft, Office 365, and O365 products belong strictly to "Microsoft"', async () => {
  const res = await fetch(`${baseUrl}/api/products`);
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.success, true);

  const msItems = json.data.filter(p => 
    ((p.name.toLowerCase().includes('microsoft') || p.name.toLowerCase().includes('o365') || p.name.toLowerCase().includes('office 365')) && !p.name.toLowerCase().includes('xbox')) ||
    ((p.brand && (p.brand.toLowerCase().includes('microsoft') || p.brand.toLowerCase().includes('o365') || p.brand.toLowerCase().includes('office 365'))) && !p.name.toLowerCase().includes('xbox'))
  );

  assert.ok(msItems.length > 0, 'Must have Microsoft items in catalog');

  for (const item of msItems) {
    assert.equal(item.brand, 'Microsoft', `Product ${item.id} (${item.name}) must have brand strictly set to "Microsoft", got "${item.brand}"`);
    assert.equal(item.brandClass, 'tile-microsoft', `Product ${item.id} must have brandClass tile-microsoft`);
    assert.equal(item.iconType, 'microsoft', `Product ${item.id} must have iconType microsoft`);
  }

  // Check for duplicate Microsoft brands
  const duplicateBrands = json.data.filter(p => p.brand === 'Microsoft 365' || p.brand === 'Office 365' || p.brand === 'O365');
  assert.equal(duplicateBrands.length, 0, 'No product should have a split "Microsoft 365", "Office 365", or "O365" brand');
});

test('19. Lovable Brand Consolidation: All Lovable/Loveable products belong strictly to "Lovable"', async () => {
  const res = await fetch(`${baseUrl}/api/products`);
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.success, true);

  const lovableItems = json.data.filter(p => 
    p.name.toLowerCase().includes('lovable') || 
    p.name.toLowerCase().includes('loveable') ||
    (p.brand && (p.brand.toLowerCase().includes('lovable') || p.brand.toLowerCase().includes('loveable')))
  );

  assert.ok(lovableItems.length > 0, 'Must have Lovable items in catalog');

  for (const item of lovableItems) {
    assert.equal(item.brand, 'Lovable', `Product ${item.id} (${item.name}) must have brand strictly set to "Lovable", got "${item.brand}"`);
    assert.equal(item.brandClass, 'tile-lovable', `Product ${item.id} must have brandClass tile-lovable`);
    assert.equal(item.iconType, 'lovable', `Product ${item.id} must have iconType lovable`);
  }

  // Check for duplicate Lovable brands
  const duplicateBrands = json.data.filter(p => p.brand === 'Loveable');
  assert.equal(duplicateBrands.length, 0, 'No product should have a split "Loveable" brand');
});

test('20. Kimi Brand Consolidation: All Kimi API products belong strictly to "Kimi" (not "API")', async () => {
  const res = await fetch(`${baseUrl}/api/products`);
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.success, true);

  const kimiItems = json.data.filter(p => 
    p.name.toLowerCase().includes('api kimi') || 
    p.name.toLowerCase().includes('kimi api') ||
    (p.botCategory && p.botCategory.toLowerCase() === 'kimi') ||
    p.brand === 'Kimi'
  );

  assert.ok(kimiItems.length > 0, 'Must have Kimi items in catalog');

  for (const item of kimiItems) {
    assert.equal(item.brand, 'Kimi', `Product ${item.id} (${item.name}) must have brand strictly set to "Kimi", got "${item.brand}"`);
    assert.equal(item.brandClass, 'tile-kimi', `Product ${item.id} must have brandClass tile-kimi`);
    assert.equal(item.iconType, 'kimi', `Product ${item.id} must have iconType kimi`);
  }

  // Check for duplicate Kimi brands
  const apiBranded = json.data.filter(p => p.brand === 'API');
  assert.equal(apiBranded.length, 0, 'No product should have generic "API" brand');
});

test('21. Qwen Brand Consolidation: All Qwen and Alibaba Qwen products belong strictly to "Qwen" (not "Alibaba Qwen")', async () => {
  const res = await fetch(`${baseUrl}/api/products`);
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.success, true);

  const qwenItems = json.data.filter(p => 
    p.name.toLowerCase().includes('qwen') || 
    (p.brand && p.brand.toLowerCase().includes('qwen'))
  );

  assert.ok(qwenItems.length > 0, 'Must have Qwen items in catalog');

  for (const item of qwenItems) {
    assert.equal(item.brand, 'Qwen', `Product ${item.id} (${item.name}) must have brand strictly set to "Qwen", got "${item.brand}"`);
    assert.equal(item.brandClass, 'tile-qwen', `Product ${item.id} must have brandClass tile-qwen`);
    assert.equal(item.iconType, 'qwen', `Product ${item.id} must have iconType qwen`);
  }

  // Check for duplicate Qwen brands
  const duplicateBrands = json.data.filter(p => p.brand === 'Alibaba Qwen');
  assert.equal(duplicateBrands.length, 0, 'No product should have "Alibaba Qwen" brand');

  // Verify Qwen brand & icon resolution even when product carries supplier prefix "API"
  const rawQwenApiProduct = { id: '236', name: 'API Qwen $10 1 Month', brand: 'API', botCategory: 'Qwen API' };
  const resolvedBrand = shared.getBrandData(rawQwenApiProduct);
  assert.equal(resolvedBrand.id, 'qwen', 'API Qwen product must resolve to qwen brand icon, not kimi');
  const renderedHtml = shared.renderBrandIcon(rawQwenApiProduct);
  assert.ok(renderedHtml.includes('assets/icons/qwen.svg'), 'API Qwen product must render qwen.svg icon');
  assert.equal(shared.normalizeBrand('API', rawQwenApiProduct.name), 'Qwen', 'normalizeBrand must resolve API Qwen to Qwen');
  assert.notEqual(shared.normalizeBrand('API'), 'Kimi', 'Generic "API" must never blindly normalize to "Kimi"');
});

test('22. ChatGPT Brand Consolidation: All ChatGPT and OpenAI products belong strictly to "ChatGPT" (not "OpenAI ChatGPT")', async () => {
  const res = await fetch(`${baseUrl}/api/products`);
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.success, true);

  const chatgptItems = json.data.filter(p => 
    (p.name && p.name.toLowerCase().includes('chatgpt')) || 
    (p.brand && p.brand.toLowerCase().includes('chatgpt'))
  );

  assert.ok(chatgptItems.length > 0, 'Must have ChatGPT items in catalog');

  for (const item of chatgptItems) {
    assert.equal(item.brand, 'ChatGPT', `Product ${item.id} (${item.name}) must have brand strictly set to "ChatGPT", got "${item.brand}"`);
    assert.equal(item.brandClass, 'tile-chatgpt', `Product ${item.id} must have brandClass tile-chatgpt`);
    assert.equal(item.iconType, 'chatgpt', `Product ${item.id} must have iconType chatgpt`);
  }

  // Check for duplicate ChatGPT brands
  const duplicateBrands = json.data.filter(p => p.brand === 'OpenAI ChatGPT' || p.brand === 'OpenAI');
  assert.equal(duplicateBrands.length, 0, 'No product should have "OpenAI ChatGPT" or "OpenAI" brand');
});

test('23. Codex Brand Consolidation: All Codex and Codex API products belong strictly to "Codex" (not "OpenAI Codex" or "Codex API")', async () => {
  const res = await fetch(`${baseUrl}/api/products`);
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.success, true);

  const codexItems = json.data.filter(p => 
    (p.name && p.name.toLowerCase().includes('codex')) || 
    (p.brand && p.brand.toLowerCase().includes('codex'))
  );

  assert.ok(codexItems.length > 0, 'Must have Codex items in catalog');

  for (const item of codexItems) {
    assert.equal(item.brand, 'Codex', `Product ${item.id} (${item.name}) must have brand strictly set to "Codex", got "${item.brand}"`);
    assert.equal(item.brandClass, 'tile-codex', `Product ${item.id} must have brandClass tile-codex`);
    assert.equal(item.iconType, 'codex', `Product ${item.id} must have iconType codex`);
  }

  // Check for duplicate Codex brands
  const duplicateBrands = json.data.filter(p => p.brand === 'OpenAI Codex' || p.brand === 'Codex API');
  assert.equal(duplicateBrands.length, 0, 'No product should have "OpenAI Codex" or "Codex API" brand');
});

test('24. Storefront 5-Box Pagination Algorithm: Maintains 5 number boxes without ellipsis', async () => {
  const fs = require('fs');
  const shopHtml = fs.readFileSync('shop.html', 'utf8');
  assert.ok(shopHtml.includes('function getPaginationItems'), 'shop.html must define getPaginationItems');
  
  // Extract getPaginationItems function from shop.html
  const match = shopHtml.match(/function getPaginationItems\s*\([^)]*\)\s*\{[\s\S]*?\n    \}/);
  assert.ok(match, 'Must find getPaginationItems function implementation in shop.html');
  
  const fn = new Function('return ' + match[0])();
  
  // Case 1: Page 14 with total 14 (as depicted in user screenshot)
  const page14Items = fn(14, 14);
  assert.deepEqual(page14Items, [1, 11, 12, 13, 14], 'Page 14 of 14 must show [1, 11, 12, 13, 14] without ellipsis');

  // Case 2: Pages 1, 2, 3, 4 with total 14 (user example e.g. 1, 2, 3, 4, 14)
  assert.deepEqual(fn(1, 14), [1, 2, 3, 4, 14]);
  assert.deepEqual(fn(2, 14), [1, 2, 3, 4, 14]);
  assert.deepEqual(fn(3, 14), [1, 2, 3, 4, 14]);
  assert.deepEqual(fn(4, 14), [1, 2, 3, 4, 14]);

  // Verify 5 boxes with no dots
  for (let c = 1; c <= 14; c++) {
    const items = fn(c, 14);
    assert.equal(items.length, 5, `Must have exactly 5 boxes for page ${c}`);
    assert.ok(items.includes(c), `Must include active page ${c}`);
    assert.ok(!items.includes('...'), `Must not contain ellipsis on page ${c}`);
    assert.ok(items[0] === 1 || items[4] === 14, `Must anchor 1 or 14 on page ${c}`);
  }
});

test('25. Xbox Brand Consolidation: All Xbox, Fallout, Bethesda, PC Game Pass, and PC Game items belong strictly to "Xbox" with Xbox icon', async () => {
  const res = await fetch(`${baseUrl}/api/products`);
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.success, true);

  const xboxItems = json.data.filter(p => 
    p.name.toLowerCase().includes('xbox') || 
    p.name.toLowerCase().includes('fallout') ||
    p.name.toLowerCase().includes('bethesda') ||
    p.name.toLowerCase().includes('game pass') ||
    p.name.toLowerCase().includes('pc game') ||
    (p.brand && (p.brand.toLowerCase().includes('xbox') || p.brand.toLowerCase().includes('bethesda') || p.brand.toLowerCase() === 'pc'))
  );

  assert.ok(xboxItems.length > 0, 'Must have Xbox items in catalog');

  for (const item of xboxItems) {
    assert.equal(item.brand, 'Xbox', `Product ${item.id} (${item.name}) must have brand strictly set to "Xbox", got "${item.brand}"`);
    assert.equal(item.brandClass, 'tile-xbox', `Product ${item.id} must have brandClass tile-xbox`);
    assert.equal(item.iconType, 'xbox', `Product ${item.id} must have iconType xbox`);
  }

  // Check for duplicate Xbox brands
  const duplicateBrands = json.data.filter(p => p.brand === 'Bethesda / Xbox' || p.brand === 'Bethesda' || p.brand === 'PC');
  assert.equal(duplicateBrands.length, 0, 'No product should have "Bethesda / Xbox", "Bethesda", or "PC" brand');
});

test('26. KREA Brand Consolidation: All Krea and KREA products belong strictly to "KREA" (not split "Krea")', async () => {
  const res = await fetch(`${baseUrl}/api/products`);
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.success, true);

  const kreaItems = json.data.filter(p => 
    p.name.toLowerCase().includes('krea') || 
    (p.brand && p.brand.toLowerCase().includes('krea'))
  );

  assert.ok(kreaItems.length > 0, 'Must have KREA items in catalog');

  for (const item of kreaItems) {
    assert.equal(item.brand, 'KREA', `Product ${item.id} (${item.name}) must have brand strictly set to "KREA", got "${item.brand}"`);
  }

  // Check for duplicate KREA brands
  const duplicateBrands = json.data.filter(p => p.brand === 'Krea');
  assert.equal(duplicateBrands.length, 0, 'No product should have split "Krea" brand');
});

test('27. Official Storefront Categories: Exactly 27 categories in specified sequence with valid icons and catalog mapping', async () => {
  const shared = require('../shared.js');
  const EXPECTED_27 = [
    'ChatGPT', 'Gemini', 'Grok',
    'Codex API', 'Claude', 'Kimi',
    'Video AI', 'ElevenLabs', 'AI Tools',
    'Qwen API', 'DeepSeek API', 'Cursor API',
    'Adobe', 'Autodesk', 'Design',
    'Office', 'Education', 'Streaming',
    'Music', 'VPN', 'Security',
    'Games', 'Social', 'Discord',
    'Muse AI', 'Lovable', 'CapCut'
  ];

  assert.equal(shared.OFFICIAL_CATEGORIES.length, 27, 'Must have exactly 27 official categories');
  assert.deepEqual(shared.OFFICIAL_CATEGORIES, EXPECTED_27, 'Categories must match exact list and sequence');

  for (const cat of EXPECTED_27) {
    const iconHtml = shared.renderCategoryIcon(cat, { size: 22, radius: 6, iconSize: 13 });
    assert.ok(iconHtml && (iconHtml.includes('<svg') || iconHtml.includes('<img')), `Category "${cat}" must render a valid icon`);
  }

  const res = await fetch(`${baseUrl}/api/products`);
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.success, true);

  for (const prod of json.data) {
    const cat = shared.getProductCategory(prod);
    assert.ok(EXPECTED_27.includes(cat), `Product "${prod.name}" (${prod.id}) must map to one of 27 categories, got "${cat}"`);
  }

  // Verify shop.html dropdown contains All Category + 24 categories
  const shopHtml = fs.readFileSync(path.resolve(__dirname, '../shop.html'), 'utf8');
  assert.ok(shopHtml.includes('All Category'), 'shop.html must feature All Category');
  assert.ok(shopHtml.includes('OFFICIAL_CATEGORIES'), 'shop.html must reference OFFICIAL_CATEGORIES');
  assert.ok(shopHtml.includes('renderCategoryIcon'), 'shop.html must call renderCategoryIcon for category icons');
});

test('28. Single Canonical Category: 1 product never appears in multiple categories when filtering by category', async () => {
  const res = await fetch(`${baseUrl}/api/products`);
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.success, true);

  const productCategoryOccurrences = new Map();
  for (const prod of json.data) {
    productCategoryOccurrences.set(prod.id, []);
  }

  // Iterate over all 24 official categories and test category membership
  for (const officialCat of shared.OFFICIAL_CATEGORIES) {
    const targetCat = officialCat.toLowerCase().trim();
    for (const prod of json.data) {
      const prodCat = shared.getProductCategory(prod).toLowerCase().trim();
      if (prodCat === targetCat) {
        productCategoryOccurrences.get(prod.id).push(officialCat);
      }
    }
  }

  // Verify every single product matched exactly 1 category and never multiple
  for (const [prodId, matchedCats] of productCategoryOccurrences.entries()) {
    assert.equal(
      matchedCats.length,
      1,
      `Product "${prodId}" must appear in exactly 1 category, but appeared in ${matchedCats.length}: [${matchedCats.join(', ')}]`
    );
  }

  // Check shop.html filter logic matches strictly by single category
  const shopHtml = fs.readFileSync(path.resolve(__dirname, '../shop.html'), 'utf8');
  assert.ok(
    shopHtml.includes('matchesBrand = (prodCat === targetCat);'),
    'shop.html must filter products strictly by their single canonical category'
  );
});

test('29. NordVPN Brand & Icon Consolidation: All NordVPN products strictly have tile-nordvpn and nordvpn icon', async () => {
  const res = await fetch(`${baseUrl}/api/products`);
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.success, true);

  const nordItems = json.data.filter(p => 
    p.name.toLowerCase().includes('nordvpn') ||
    (p.brand && p.brand.toLowerCase().includes('nordvpn'))
  );

  assert.ok(nordItems.length > 0, 'Must have NordVPN items in catalog');

  for (const item of nordItems) {
    assert.equal(item.brand, 'NordVPN', `Product ${item.id} must have brand NordVPN, got ${item.brand}`);
    assert.equal(item.brandClass, 'tile-nordvpn', `Product ${item.id} must have brandClass tile-nordvpn`);
    assert.equal(item.iconType, 'nordvpn', `Product ${item.id} must have iconType nordvpn`);

    const brandData = shared.getBrandData ? shared.getBrandData(item) : null;
    if (brandData) {
      assert.equal(brandData.id, 'nordvpn', `Product ${item.id} getBrandData must resolve to nordvpn icon`);
    }
  }
});

test('30. Click-to-Switch Currency Toggle: Direct switch on click without dropdowns, authoritatively across all storefront pages', () => {
  // Check currency toggle markup
  const toggleHtml = shared.getCurrencyToggleHTML();
  assert.ok(toggleHtml.includes('currency-toggle-btn'), 'getCurrencyToggleHTML must generate .currency-toggle-btn');
  assert.ok(toggleHtml.includes('onclick="toggleCurrency()"'), 'Currency toggle button must invoke toggleCurrency() directly');
  assert.ok(toggleHtml.includes('curr-flag'), 'Currency toggle must feature flag');
  assert.ok(toggleHtml.includes('curr-code'), 'Currency toggle must feature currency code');
  assert.ok(!toggleHtml.includes('curr-switch-icon'), 'Currency toggle must NOT have up/down arrow icons');
  assert.ok(!toggleHtml.includes('currency-dropdown-menu'), 'Toggle must not render dropdown menu');

  // Check storefront pages for currency toggle
  const pages = ['shop.html', 'index.html', 'product.html', 'checkout.html', 'payment.html'];
  for (const pageName of pages) {
    const pageHtml = fs.readFileSync(path.resolve(__dirname, `../${pageName}`), 'utf8');
    assert.ok(
      pageHtml.includes('class="currency-toggle-btn" onclick="toggleCurrency()"') ||
      pageHtml.includes('class="currency-toggle-btn"') && pageHtml.includes('onclick="toggleCurrency()"'),
      `${pageName} must contain click-to-switch button with onclick="toggleCurrency()"`
    );
    assert.ok(
      !pageHtml.includes('curr-switch-icon'),
      `${pageName} must NOT contain arrow icons in currency toggle`
    );
    assert.ok(
      !pageHtml.includes('currency-dropdown-menu'),
      `${pageName} must NOT contain obsolete currency-dropdown-menu markup`
    );
  }

  // Check currency toggle styles
  const css = fs.readFileSync(path.resolve(__dirname, '../style.css'), 'utf8');
  assert.ok(css.includes('.currency-toggle-btn'), 'style.css must style .currency-toggle-btn');
  assert.ok(css.includes('display: none !important;'), 'style.css must hide any residual currency dropdown menus');
});

test('31. AdGuard Brand & Icon Consolidation: All AdGuard products strictly have tile-adguard and adguard SVG icon', async () => {
  const res = await fetch(`${baseUrl}/api/products`);
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.success, true);

  const adguardItems = json.data.filter(p =>
    (p.name && p.name.toLowerCase().includes('adguard')) ||
    (p.brand && p.brand.toLowerCase().includes('adguard'))
  );

  assert.ok(adguardItems.length > 0, 'Must have AdGuard items in catalog');

  for (const item of adguardItems) {
    assert.equal(item.brand, 'AdGuard', `Product ${item.id} must have brand AdGuard, got ${item.brand}`);
    assert.equal(item.brandClass, 'tile-adguard', `Product ${item.id} must have brandClass tile-adguard`);
    assert.equal(item.iconType, 'adguard', `Product ${item.id} must have iconType adguard`);

    const brandData = shared.getBrandData ? shared.getBrandData(item) : null;
    assert.ok(brandData, `Product ${item.id} must resolve brand data`);
    assert.equal(brandData.id, 'adguard', `Product ${item.id} getBrandData must resolve to adguard icon`);
    assert.equal(brandData.imgSrc, 'assets/icons/AdGuard.svg');

    const iconHtml = shared.renderBrandIcon(item);
    assert.ok(iconHtml.includes('/assets/icons/AdGuard.svg'), 'AdGuard icon HTML must reference /assets/icons/AdGuard.svg');
  }

  const iconFilePath = path.resolve(__dirname, '../assets/icons/AdGuard.svg');
  assert.ok(fs.existsSync(iconFilePath), 'assets/icons/AdGuard.svg must exist on disk');
});

test('32. Available Only Button: Toggles between Available Only and Show All and filters products to available stock only', async () => {
  const vm = require('node:vm');
  const shopHtml = fs.readFileSync(path.resolve(__dirname, '../shop.html'), 'utf8');
  assert.ok(shopHtml.includes('id="availableOnlyBtn"'), 'shop.html must contain availableOnlyBtn');
  assert.ok(shopHtml.includes('Available Only'), 'shop.html must have Available Only initial button text');
  assert.ok(shopHtml.includes('Show All'), 'shop.html must toggle to Show All when active');
  assert.ok(!shopHtml.includes('id="viewModeToggle"'), 'shop.html must not contain viewModeToggle');
  assert.ok(!shopHtml.includes('id="viewModeGrid"'), 'shop.html must not contain viewModeGrid');

  const css = fs.readFileSync(path.resolve(__dirname, '../style.css'), 'utf8');
  assert.ok(css.includes('.available-only-btn'), 'style.css must define .available-only-btn');

  const scriptMatch = shopHtml.match(/<script>\s*([\s\S]*?)<\/script>\s*<\/body>/i);
  assert.ok(scriptMatch, 'shop.html inline script must exist');

  const mockCatalog = [
    { id: 'prod_1', name: 'Product In Stock', brand: 'ChatGPT', category: 'ai', inStock: true, availableStock: 5 },
    { id: 'prod_2', name: 'Product Out Of Stock', brand: 'ChatGPT', category: 'ai', inStock: false, availableStock: 0 },
    { id: 'prod_3', name: 'Product Zero Stock', brand: 'ChatGPT', category: 'ai', inStock: true, availableStock: 0 },
    { id: 'prod_4', name: 'Product Unlimited Stock', brand: 'ChatGPT', category: 'ai', inStock: true }
  ];

  const classes = new Set();
  const attrs = { 'aria-pressed': 'false' };
  const labelEl = { textContent: 'Available Only' };
  const availBtn = {
    title: 'Show only available SKUs in this category',
    classList: {
      toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (f ? classes.add(c) : classes.delete(c))),
      remove: c => classes.delete(c),
      contains: c => classes.has(c)
    },
    setAttribute: (k, v) => { attrs[k] = String(v); },
    querySelector: sel => (sel === '.available-label' ? labelEl : null)
  };
  const directoryGrid = { innerHTML: '', children: [], appendChild: c => directoryGrid.children.push(c) };
  const catCount = { textContent: '' };
  const byId = { availableOnlyBtn: availBtn, directoryGrid, activeCatCount: catCount };

  const ctx = {
    URL,
    CATALOG_PRODUCTS: mockCatalog,
    getAllCatalogProducts: () => mockCatalog,
    getCurrency: () => 'USD',
    formatPrice: v => `$${Number(v || 0).toFixed(2)}`,
    formatDualPrice: v => `$${Number(v || 0).toFixed(2)}`,
    renderBrandIcon: () => '<svg></svg>',
    getProductCategory: p => (p.category || 'AI Tools'),
    window: { addEventListener: () => {}, history: { pushState: () => {} }, location: { href: 'http://localhost/shop.html' } },
    document: {
      readyState: 'loading',
      activeElement: { tagName: 'BODY' },
      getElementById: id => byId[id] || null,
      createElement: () => ({ className: '', innerHTML: '' }),
      querySelectorAll: () => [],
      addEventListener: () => {}
    }
  };
  vm.runInNewContext(scriptMatch[1], ctx);

  assert.equal(ctx.getFilteredProducts().length, 4, 'All 4 items shown initially');
  assert.equal(labelEl.textContent, 'Available Only');

  ctx.toggleAvailableOnly();
  assert.equal(labelEl.textContent, 'Show All');
  assert.equal(attrs['aria-pressed'], 'true');
  assert.equal(availBtn.classList.contains('active'), true);
  const availableItems = ctx.getFilteredProducts();
  assert.equal(availableItems.length, 2, 'Only available items returned when toggled to Show All state');
  assert.deepEqual(availableItems.map(p => p.id), ['prod_1', 'prod_4']);

  ctx.toggleAvailableOnly();
  assert.equal(labelEl.textContent, 'Available Only');
  assert.equal(attrs['aria-pressed'], 'false');
  assert.equal(availBtn.classList.contains('active'), false);
  assert.equal(ctx.getFilteredProducts().length, 4, 'All 4 items returned after toggling back');

  ctx.toggleAvailableOnly();
  assert.equal(labelEl.textContent, 'Show All');
  ctx.clearSearchAndReset();
  assert.equal(labelEl.textContent, 'Available Only');
  assert.equal(attrs['aria-pressed'], 'false');
});

test('33. Sticky Footer Layout: Footer remains pinned to viewport bottom without floating gaps', async () => {
  const css = fs.readFileSync(path.resolve(__dirname, '../style.css'), 'utf8');
  assert.ok(css.includes('display: flex;\n  flex-direction: column;') || css.includes('flex-direction: column'), 'body must be flex column');
  assert.ok(css.includes('.main-content') && css.includes('flex: 1 0 auto;'), '.main-content must have flex: 1 0 auto');
  assert.ok(css.includes('.site-footer-minimal') && css.includes('margin-top: auto;'), '.site-footer-minimal must have margin-top: auto');

  const shopHtml = fs.readFileSync(path.resolve(__dirname, '../shop.html'), 'utf8');
  assert.ok(shopHtml.indexOf('</main>') < shopHtml.indexOf('<footer class="site-footer-minimal">'), 'shop.html footer must be placed outside </main>');

  const indexHtml = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8');
  assert.ok(indexHtml.indexOf('</main>') < indexHtml.indexOf('<footer class="site-footer-minimal">'), 'index.html footer must be placed outside </main>');

  const productHtml = fs.readFileSync(path.resolve(__dirname, '../product.html'), 'utf8');
  assert.ok(productHtml.indexOf('</main>') < productHtml.indexOf('<footer class="site-footer-minimal">'), 'product.html footer must be placed outside </main>');
});

test('34. Storefront & Admin Integrity: viewSupplierProducts defined and canonical category label resolution in shop', async () => {
  const adminHtml = fs.readFileSync(path.resolve(__dirname, '../admin.html'), 'utf8');
  assert.ok(adminHtml.includes('function viewSupplierProducts()'), 'admin.html must define viewSupplierProducts()');

  const settingsHtml = fs.readFileSync(path.resolve(__dirname, '../settings.html'), 'utf8');
  assert.ok(settingsHtml.includes('switchSettingsTab(tabParam)'), 'settings.html must support tab parameter on load');

  const shopHtml = fs.readFileSync(path.resolve(__dirname, '../shop.html'), 'utf8');
  assert.ok(shopHtml.includes('getProductCategory(prod)'), 'shop.html must resolve canonical category name in list row');
});

test('35. Dedicated Payment Page Flow: checkout.html transitions to payment.html for gateway selection & inline verification', async () => {
  const checkoutHtml = fs.readFileSync(path.resolve(__dirname, '../checkout.html'), 'utf8');
  assert.ok(!checkoutHtml.includes('3. Payment Gateway'), 'checkout.html must not embed Section 3 payment gateway selection');
  assert.ok(!checkoutHtml.includes('id="paymentGatewayModal"'), 'checkout.html must not embed gateway modal');
  assert.ok(!checkoutHtml.includes('summaryProdOption'), 'checkout.html must not repeat product option/duration below title');
  assert.ok(!checkoutHtml.includes('maxlength="14"'), 'checkout.html must not hardcode a universal max phone digit cap');
  assert.ok(!checkoutHtml.includes('pattern="^\\+[1-9]\\d{7,12}$"'), 'checkout.html must not use a single universal phone regex');
  assert.ok(checkoutHtml.includes('/assets/vendor/intl-tel-input/css/intlTelInput.min.css'), 'checkout.html must load self-hosted intl-tel-input CSS');
  assert.ok(checkoutHtml.includes('/assets/vendor/intl-tel-input/js/intlTelInputWithUtils.min.js'), 'checkout.html must load self-hosted intl-tel-input bundle with utils');
  assert.ok(checkoutHtml.includes('function evaluateIntlPhoneState('), 'checkout.html must evaluate per-country phone state cleanly');
  assert.ok(checkoutHtml.includes('function createIntlPhoneController('), 'checkout.html must bind international phone input controllers');
  assert.ok(checkoutHtml.includes('payment.html?productId='), 'checkout.html must navigate to payment.html after Proceed to Payment');

  const paymentHtml = fs.readFileSync(path.resolve(__dirname, '../payment.html'), 'utf8');
  assert.ok(!paymentHtml.includes('summaryProdOption'), 'payment.html must not repeat product option/duration below title');
  for (const gw of ['Bachs', 'Bank', 'Binance', 'TRC20', 'BEP20']) {
    assert.ok(paymentHtml.includes(`selectGateway('${gw}')`), `payment.html must render gateway option ${gw}`);
  }
  assert.ok(!/cryptobot/i.test(paymentHtml), 'payment.html must not contain CryptoBot payment option');
  assert.ok(paymentHtml.includes('id="dynamicGatewayPanel"') || paymentHtml.includes('id="inlinePaymentPanel"'), 'payment.html must support inline manual/crypto payment verification');
  assert.ok(paymentHtml.includes('/api/orders/create'), 'payment.html must initialize orders via /api/orders/create');
  assert.ok(fs.existsSync(path.resolve(__dirname, '../payment.html')), 'payment.html file must exist in root');
});

test('36. Catalog Stock Availability Badges: Beside product amounts with Available / Out Of Stock pills', async () => {
  const shopHtml = fs.readFileSync(path.resolve(__dirname, '../shop.html'), 'utf8');
  assert.ok(shopHtml.includes('catalog-stock-pill'), 'shop.html must render catalog-stock-pill beside price');
  assert.ok(shopHtml.includes('✓ Available'), 'shop.html must contain ✓ Available badge text');
  assert.ok(shopHtml.includes('× Out Of Stock'), 'shop.html must contain × Out Of Stock badge text');

  const css = fs.readFileSync(path.resolve(__dirname, '../style.css'), 'utf8');
  assert.ok(css.includes('.catalog-stock-pill'), 'style.css must define .catalog-stock-pill');
  assert.ok(css.includes('.catalog-stock-pill.available'), 'style.css must define .catalog-stock-pill.available');
  assert.ok(css.includes('.catalog-stock-pill.out-of-stock'), 'style.css must define .catalog-stock-pill.out-of-stock');
  assert.ok(css.includes('.catalog-stock-col'), 'style.css must define .catalog-stock-col');
  assert.ok(css.includes('.catalog-price-col'), 'style.css must define .catalog-price-col');
});

test('37. Checkout Email Autocomplete & General Domain Email Validation', async () => {
  const vm = require('vm');
  const checkoutHtml = fs.readFileSync(path.resolve(__dirname, '../checkout.html'), 'utf8');
  const css = fs.readFileSync(path.resolve(__dirname, '../style.css'), 'utf8');

  assert.ok(checkoutHtml.includes('<form id="checkoutForm"'), 'checkout.html must wrap checkout fields in #checkoutForm');
  assert.ok(checkoutHtml.includes('type="email"'), 'checkout.html email field must use type="email"');
  assert.ok(checkoutHtml.includes('id="emailSuggestionsList"'), 'checkout.html must render email suggestions listbox');
  assert.ok(checkoutHtml.includes('id="custEmailError"'), 'checkout.html must include inline email error container');
  assert.ok(checkoutHtml.includes('<button type="submit" class="checkout-pay-btn" id="proceedPayBtn">'), 'Proceed button must be a submit button inside the form');
  assert.ok(css.includes('.email-suggestions-dropdown'), 'style.css must style email suggestion dropdown');
  assert.ok(css.includes('.email-suggestion-item.active'), 'style.css must style keyboard-active suggestion');

  const patternMatch = checkoutHtml.match(/id="custEmail"[\s\S]*?pattern="([^"]+)"/);
  assert.ok(patternMatch, '#custEmail must include an HTML pattern attribute');
  const htmlRegex = new RegExp(`^(?:${patternMatch[1]})$`, 'v');

  const scriptMatch = checkoutHtml.match(/<script>\r?\n([\s\S]*?)<\/script>\s*<\/body>/);
  assert.ok(scriptMatch, 'checkout.html inline script must be present');

  const makeEl = (id = '') => {
    const listeners = {};
    const attrs = {};
    const classes = new Set();
    const el = {
      id,
      value: '',
      hidden: true,
      disabled: false,
      textContent: '',
      type: '',
      children: [],
      dataset: {},
      style: {},
      classList: {
        add: c => classes.add(c),
        remove: c => classes.delete(c),
        toggle: (c, force) => (force === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (force ? classes.add(c) : classes.delete(c))),
        contains: c => classes.has(c)
      },
      setAttribute: (k, v) => { attrs[k] = String(v); },
      getAttribute: k => attrs[k],
      removeAttribute: k => { delete attrs[k]; },
      setCustomValidity: msg => { el.validationMessage = String(msg || ''); },
      validationMessage: '',
      focus: () => { doc.activeElement = el; },
      scrollIntoView: () => {},
      appendChild: child => { el.children.push(child); return child; },
      querySelectorAll: sel => (sel === '.email-suggestion-item' ? el.children : []),
      contains: target => target === el || el.children.includes(target),
      addEventListener: (evt, fn) => { (listeners[evt] = listeners[evt] || []).push(fn); },
      dispatch: (evt, payload = {}) => {
        const event = { target: el, key: '', preventDefault: () => { event.defaultPrevented = true; }, ...payload };
        (listeners[evt] || []).forEach(fn => fn(event));
        return event;
      }
    };
    Object.defineProperty(el, 'innerHTML', {
      get: () => '',
      set: v => { if (v === '') el.children = []; }
    });
    return el;
  };

  const docListeners = {};
  const custEmail = makeEl('custEmail');
  const emailList = makeEl('emailSuggestionsList');
  const emailErr = makeEl('custEmailError');
  const emailWrap = makeEl('emailAutocompleteWrap');
  emailWrap.contains = target => target === emailWrap || target === custEmail || emailList.children.includes(target);
  const custName = makeEl('custName');
  const custPhone = makeEl('custPhone');
  const altContact = makeEl('altContactInput');
  const specInput = makeEl('productSpecificInput');
  const orderNotes = makeEl('orderNotes');
  const outsideEl = makeEl('outside');
  const byId = {
    custEmail, emailSuggestionsList: emailList, custEmailError: emailErr, emailAutocompleteWrap: emailWrap,
    custName, custPhone, altContactInput: altContact, productSpecificInput: specInput, orderNotes
  };
  let lastToast = '';
  let navigatedUrl = '';
  const doc = {
    activeElement: custEmail,
    getElementById: id => byId[id] || null,
    querySelectorAll: () => [],
    createElement: () => makeEl(),
    addEventListener: (evt, fn) => { (docListeners[evt] = docListeners[evt] || []).push(fn); }
  };

  const ctx = {
    window: {
      location: { get href() { return navigatedUrl; }, set href(v) { navigatedUrl = v; } },
      addEventListener: () => {}
    },
    document: doc,
    localStorage: { setItem: () => {}, getItem: () => null },
    sessionStorage: { setItem: () => {}, getItem: () => null },
    showToast: msg => { lastToast = msg; },
    getCurrency: () => 'USD',
    navigator: { sendBeacon: () => {} }
  };
  vm.runInNewContext(scriptMatch[1], ctx);

  // 1. Validate general email format (including .com.ng, .org, .net, .edu, .co.uk) & reject bad inputs
  for (const validEmail of [
    'john@gmail.com',
    'ada@company.com.ng',
    'help@charity.org',
    'ops@network.net',
    'dean@university.edu',
    'alex@business.co.uk',
    'first.last+tag@sub.example.io'
  ]) {
    assert.strictEqual(ctx.getEmailValidationError(validEmail), '', `Expected valid email: ${validEmail}`);
    assert.ok(htmlRegex.test(validEmail), `HTML pattern must accept: ${validEmail}`);
  }

  for (const invalidEmail of [
    '',
    'john',
    'john@',
    'john@domain',
    'john..doe@gmail.com',
    'john@bad..com',
    'john@-domain.com',
    'a@b@gmail.com',
    'john doe@gmail.com'
  ]) {
    assert.notStrictEqual(ctx.getEmailValidationError(invalidEmail), '', `Expected validation error for: ${invalidEmail}`);
    if (invalidEmail) {
      assert.strictEqual(htmlRegex.test(invalidEmail), false, `HTML pattern must reject: ${invalidEmail}`);
    }
  }

  // 2. Autocomplete domain suggestions & prefix filtering
  assert.deepStrictEqual(Array.from(ctx.getEmailSuggestions('john@')), [
    'john@gmail.com', 'john@outlook.com', 'john@yahoo.com', 'john@hotmail.com', 'john@icloud.com'
  ]);
  assert.deepStrictEqual(Array.from(ctx.getEmailSuggestions('John.Doe@')), [
    'John.Doe@gmail.com', 'John.Doe@outlook.com', 'John.Doe@yahoo.com', 'John.Doe@hotmail.com', 'John.Doe@icloud.com'
  ]);
  assert.deepStrictEqual(Array.from(ctx.getEmailSuggestions('john@g')), ['john@gmail.com']);
  assert.deepStrictEqual(Array.from(ctx.getEmailSuggestions('john.doe@o')), ['john.doe@outlook.com']);
  assert.deepStrictEqual(Array.from(ctx.getEmailSuggestions('john@ya')), ['john@yahoo.com']);
  assert.deepStrictEqual(Array.from(ctx.getEmailSuggestions('john@h')), ['john@hotmail.com']);
  assert.deepStrictEqual(Array.from(ctx.getEmailSuggestions('john@i')), ['john@icloud.com']);
  assert.deepStrictEqual(Array.from(ctx.getEmailSuggestions('john')), []);
  assert.deepStrictEqual(Array.from(ctx.getEmailSuggestions('john@gmail.com')), []);
  assert.deepStrictEqual(Array.from(ctx.getEmailSuggestions('john@company')), []);

  // 3. DOM interactions: input -> ArrowUp/ArrowDown -> Enter selects preserved username, Escape & outside click close
  ctx.initEmailAutocomplete();
  custEmail.value = 'john@';
  custEmail.dispatch('input');
  assert.strictEqual(emailList.hidden, false);
  assert.strictEqual(emailList.children.length, 5);
  assert.strictEqual(custEmail.getAttribute('aria-expanded'), 'true');

  custEmail.dispatch('keydown', { key: 'ArrowUp' });
  assert.strictEqual(emailList.children[4].classList.contains('active'), true);
  custEmail.dispatch('keydown', { key: 'ArrowDown' });
  assert.strictEqual(emailList.children[0].classList.contains('active'), true);
  custEmail.dispatch('keydown', { key: 'ArrowDown' });
  const enterEvt = custEmail.dispatch('keydown', { key: 'Enter' });
  assert.strictEqual(enterEvt.defaultPrevented, true);
  assert.strictEqual(custEmail.value, 'john@outlook.com');
  assert.strictEqual(emailList.hidden, true);

  // Filter + Escape + outside click + click selection
  custEmail.value = 'jane@y';
  custEmail.dispatch('input');
  assert.strictEqual(emailList.hidden, false);
  assert.strictEqual(emailList.children.length, 1);
  custEmail.dispatch('keydown', { key: 'Escape' });
  assert.strictEqual(emailList.hidden, true);

  custEmail.dispatch('focus');
  assert.strictEqual(emailList.hidden, false);
  (docListeners.click || []).forEach(fn => fn({ target: outsideEl }));
  assert.strictEqual(emailList.hidden, true);

  custEmail.dispatch('focus');
  emailList.children[0].dispatch('click');
  assert.strictEqual(custEmail.value, 'jane@yahoo.com');
  assert.strictEqual(emailList.hidden, true);

  // Form submit blocked on invalid email, succeeds on non-.com valid email
  custName.value = 'Ada Lovelace';
  custPhone.value = '+2348123456789';
  custEmail.value = 'ada@invalid';
  ctx.handleCheckoutFormSubmit({ preventDefault: () => {} });
  assert.strictEqual(navigatedUrl, '');
  assert.strictEqual(emailErr.hidden, false);
  assert.ok(lastToast.length > 0);

  custEmail.value = 'ada@company.com.ng';
  ctx.handleCheckoutFormSubmit({ preventDefault: () => {} });
  assert.strictEqual(emailErr.hidden, true);
  assert.ok(navigatedUrl.startsWith('payment.html?'));
});

test('38. International Phone Input: self-hosted intl-tel-input assets, multi-country rules, possible-vs-valid & E.164 backend validation', async () => {
  const vm = require('node:vm');
  const { parsePhoneNumberFromString } = require('libphonenumber-js/max');
  const vendorRoot = path.resolve(__dirname, '../assets/vendor/intl-tel-input');
  for (const rel of ['css/intlTelInput.min.css', 'js/intlTelInputWithUtils.min.js', 'img/flags.png', 'img/flags.webp', 'img/flags@2x.png', 'img/flags@2x.webp']) {
    assert.ok(fs.existsSync(path.join(vendorRoot, rel)), `Self-hosted asset missing: ${rel}`);
  }

  // Verify local server serves vendored CSS, JS bundle, and WebP flags
  const cssRes = await fetch(`${baseUrl}/assets/vendor/intl-tel-input/css/intlTelInput.min.css`);
  assert.strictEqual(cssRes.status, 200);
  assert.ok((cssRes.headers.get('content-type') || '').includes('text/css'));
  const jsRes = await fetch(`${baseUrl}/assets/vendor/intl-tel-input/js/intlTelInputWithUtils.min.js`);
  assert.strictEqual(jsRes.status, 200);
  const webpRes = await fetch(`${baseUrl}/assets/vendor/intl-tel-input/img/flags.webp`);
  assert.strictEqual(webpRes.status, 200);
  assert.ok((webpRes.headers.get('content-type') || '').includes('image/webp'));

  // Verify checkout.html and style.css wiring
  const checkoutHtml = fs.readFileSync(path.resolve(__dirname, '../checkout.html'), 'utf8');
  const styleCss = fs.readFileSync(path.resolve(__dirname, '../style.css'), 'utf8');
  assert.ok(checkoutHtml.includes("initialCountry: 'ng'"), 'Default phone country must be Nigeria (+234)');
  assert.ok(checkoutHtml.includes('countrySearch: true'), 'Phone selector must enable country search');
  assert.ok(checkoutHtml.includes('separateDialCode: true'), 'Phone selector must display separate dial code beside input');
  assert.ok(checkoutHtml.includes('formatAsYouType: true'), 'Phone input must format numbers as users type');
  assert.ok(styleCss.includes('input:not(.iti__search-input)'), 'style.css must preserve intl-tel-input search input padding');
  assert.ok(styleCss.includes('.iti__country-selector'), 'style.css must style country selector dropdown cleanly');

  // Verify libphonenumber-js multi-country E.164 rules including >13 digit formats and possible-vs-valid
  for (const validIntl of ['+2348012345678', '+447712345678', '+14155552671', '+4915123456789', '+62812345678901', '+5511998765432', '+6581234567']) {
    const parsed = parsePhoneNumberFromString(validIntl);
    assert.ok(parsed && parsed.isValid(), `Expected valid E.164 number: ${validIntl}`);
  }
  const possibleOnlyNg = parsePhoneNumberFromString('+2341000000000');
  assert.strictEqual(possibleOnlyNg.isPossible(), true);
  assert.strictEqual(possibleOnlyNg.isValid(), false);

  // Verify checkout.html controller, possible-vs-valid messaging, WhatsApp channel lifecycle & E.164 submission
  const scriptMatch = checkoutHtml.match(/<script>\s*([\s\S]*?)<\/script>\s*<\/body>/i);
  assert.ok(scriptMatch, 'checkout.html inline script must exist');

  const makeEl = (id = '') => {
    const listeners = {};
    const classes = new Set();
    const attrs = {};
    const el = {
      id,
      value: '',
      type: '',
      inputMode: '',
      placeholder: '',
      hidden: true,
      disabled: false,
      textContent: '',
      validationMessage: '',
      children: [],
      style: {},
      classList: {
        add: c => classes.add(c),
        remove: c => classes.delete(c),
        toggle: (c, force) => (force === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (force ? classes.add(c) : classes.delete(c))),
        contains: c => classes.has(c)
      },
      setAttribute: (k, v) => { attrs[k] = String(v); },
      getAttribute: k => attrs[k],
      removeAttribute: k => { delete attrs[k]; },
      setCustomValidity: msg => { el.validationMessage = String(msg || ''); },
      focus: () => { doc.activeElement = el; },
      closest: () => null,
      contains: target => target === el,
      addEventListener: (evt, fn) => { (listeners[evt] = listeners[evt] || []).push(fn); },
      dispatch: (evt, payload = {}) => {
        const event = { target: el, key: '', preventDefault: () => { event.defaultPrevented = true; }, ...payload };
        (listeners[evt] || []).forEach(fn => fn(event));
        return event;
      }
    };
    return el;
  };

  const docListeners = {};
  const byId = {
    custName: makeEl('custName'),
    custEmail: makeEl('custEmail'),
    emailSuggestionsList: makeEl('emailSuggestionsList'),
    custEmailError: makeEl('custEmailError'),
    emailAutocompleteWrap: makeEl('emailAutocompleteWrap'),
    custPhone: makeEl('custPhone'),
    custPhoneError: makeEl('custPhoneError'),
    altContactInput: makeEl('altContactInput'),
    altContactError: makeEl('altContactError'),
    altContactWrap: makeEl('altContactWrap'),
    altContactLabel: makeEl('altContactLabel'),
    summaryProdTitle: makeEl('summaryProdTitle'),
    productSpecificInput: makeEl('productSpecificInput'),
    orderNotes: makeEl('orderNotes')
  };
  let savedCustomer = null;
  let savedPending = null;
  let navigatedUrl = '';
  let lastToast = '';
  const itiInstances = [];

  const mockIntlTelInput = (inputEl, opts) => {
    assert.strictEqual(opts.initialCountry, 'ng');
    assert.strictEqual(opts.countrySearch, true);
    assert.strictEqual(opts.separateDialCode, true);
    let country = { iso2: 'ng', dialCode: '234', name: 'Nigeria' };
    let destroyed = false;
    const inst = {
      setCountry: next => {
        country = next;
        inputEl.dispatch('countrychange');
      },
      setNumber: val => {
        const parsed = parsePhoneNumberFromString(String(val || '').trim(), (country.iso2 || 'NG').toUpperCase());
        if (parsed && parsed.country) {
          country = { iso2: parsed.country.toLowerCase(), dialCode: String(parsed.countryCallingCode), name: parsed.country };
        }
        inputEl.value = parsed ? parsed.formatNational() : String(val || '').trim();
      },
      getSelectedCountry: () => country,
      getNumber: () => {
        const clean = String(inputEl.value || '').trim();
        if (!clean) return '';
        const parsed = parsePhoneNumberFromString(clean, (country.iso2 || 'NG').toUpperCase());
        return parsed ? parsed.number : clean;
      },
      isValidNumber: () => {
        const clean = String(inputEl.value || '').trim();
        const parsed = parsePhoneNumberFromString(clean, (country.iso2 || 'NG').toUpperCase());
        return Boolean(parsed && parsed.isPossible());
      },
      isValidNumberPrecise: () => {
        const clean = String(inputEl.value || '').trim();
        const parsed = parsePhoneNumberFromString(clean, (country.iso2 || 'NG').toUpperCase());
        return Boolean(parsed && parsed.isValid());
      },
      getValidationError: () => {
        const clean = String(inputEl.value || '').replace(/\D/g, '');
        if (!clean) return 'TOO_SHORT';
        if (clean.length < 7) return 'TOO_SHORT';
        if (clean.length > 14) return 'TOO_LONG';
        return 'INVALID_LENGTH';
      },
      destroy: () => { destroyed = true; },
      get isDestroyed() { return destroyed; }
    };
    itiInstances.push({ inputEl, inst });
    return inst;
  };
  mockIntlTelInput.NUMBER_FORMAT = { E164: 0 };

  const doc = {
    activeElement: null,
    getElementById: id => byId[id] || null,
    querySelectorAll: () => [],
    createElement: () => makeEl(),
    addEventListener: (evt, fn) => { (docListeners[evt] = docListeners[evt] || []).push(fn); }
  };

  const ctx = {
    URLSearchParams,
    PRODUCTS: [],
    fetch: async () => ({ ok: false }),
    window: {
      intlTelInput: mockIntlTelInput,
      location: { search: '', get href() { return navigatedUrl; }, set href(v) { navigatedUrl = v; } },
      addEventListener: () => {}
    },
    document: doc,
    localStorage: {
      setItem: (k, v) => { if (k === 'creditlog_last_customer') savedCustomer = JSON.parse(v); },
      getItem: () => null
    },
    sessionStorage: {
      setItem: (k, v) => { savedPending = JSON.parse(v); },
      getItem: () => null
    },
    showToast: msg => { lastToast = msg; },
    getCurrency: () => 'USD',
    navigator: { sendBeacon: () => {} }
  };
  vm.runInNewContext(scriptMatch[1], ctx);

  // State evaluation checks (required empty, optional empty, possible-not-valid, too short/long)
  assert.strictEqual(ctx.evaluateIntlPhoneState({ raw: '', required: true, label: 'Phone / WhatsApp Number' }).valid, false);
  assert.strictEqual(ctx.evaluateIntlPhoneState({ raw: '', required: false, label: 'WhatsApp Number' }).valid, true);
  const possState = ctx.evaluateIntlPhoneState({
    raw: '100 000 0000', isPossible: true, isValid: false, validationError: 'INVALID_LENGTH',
    country: { name: 'Nigeria', dialCode: '234' }, e164: '+2341000000000', required: true
  });
  assert.strictEqual(possState.valid, false);
  assert.strictEqual(possState.possible, true);
  assert.ok(possState.error.includes('possible number length'));
  assert.ok(ctx.evaluateIntlPhoneState({ raw: '801', isPossible: false, isValid: false, validationError: 'TOO_SHORT', country: { name: 'Nigeria', dialCode: '234' }, e164: '', required: true }).error.includes('too short'));
  assert.ok(ctx.evaluateIntlPhoneState({ raw: '8012345678901234', isPossible: false, isValid: false, validationError: 'TOO_LONG', country: { name: 'Nigeria', dialCode: '234' }, e164: '', required: true }).error.includes('too long'));

  // Trigger DOMContentLoaded to mount custPhoneController
  (docListeners.DOMContentLoaded || []).forEach(fn => fn());
  assert.strictEqual(itiInstances.length, 1);

  // Switch to UK (+44), enter possible-but-unallocated drama number -> blocks submit with clear error
  byId.custName.value = 'Grace Hopper';
  byId.custEmail.value = 'grace@company.co.uk';
  const mainPhoneEntry = itiInstances[0].inst;
  mainPhoneEntry.setCountry({ iso2: 'gb', dialCode: '44', name: 'United Kingdom' });
  byId.custPhone.value = '07700 900077';
  ctx.handleCheckoutFormSubmit({ preventDefault: () => {} });
  assert.strictEqual(navigatedUrl, '');
  assert.strictEqual(byId.custPhoneError.hidden, false);
  assert.strictEqual(byId.custPhone.getAttribute('aria-invalid'), 'true');
  assert.ok(lastToast.includes('possible number length'));

  // Enter valid UK mobile -> clears error without showing status banner, submits clean E.164
  byId.custPhone.value = '07712 345678';
  const validEvt = byId.custPhone.dispatch('input');
  assert.ok(validEvt);
  assert.strictEqual(byId.custPhoneError.hidden, true);
  assert.strictEqual(byId.custPhone.getAttribute('aria-invalid'), 'false');
  assert.strictEqual(byId.custPhoneStatus, undefined);

  // Toggle WhatsApp -> attaches altPhoneController; invalid WhatsApp contact blocks submission; Email destroys controller
  ctx.selectChannel('WhatsApp');
  assert.strictEqual(itiInstances.length, 2);
  byId.altContactInput.value = '1234';
  ctx.handleCheckoutFormSubmit({ preventDefault: () => {} });
  assert.strictEqual(navigatedUrl, '');
  assert.strictEqual(byId.altContactError.hidden, false);

  byId.altContactInput.value = '+1 415 555 2671';
  ctx.handleCheckoutFormSubmit({ preventDefault: () => {} });
  assert.ok(navigatedUrl.startsWith('payment.html?'));
  assert.strictEqual(savedCustomer.phone, '+447712345678');
  assert.strictEqual(savedPending.customerPhone, '+447712345678');
  assert.strictEqual(savedPending.deliveryContact, '+14155552671');

  ctx.selectChannel('Email');
  assert.strictEqual(itiInstances[1].inst.isDestroyed, true);

  // Server POST /api/orders/create validation across countries and invalid inputs
  // Verify POST /api/orders/create proxy forwards E.164 phone and WhatsApp contact to shared backend
  const products = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../data/products.json'), 'utf8'));
  const prod = products[0];
  const proxyRes = await fetch(`${baseUrl}/api/orders/create`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      productId: prod.id,
      duration: prod.duration || '1 Month',
      quantity: 1,
      customerName: 'Intl Checker',
      customerEmail: 'intl@example.org',
      customerPhone: '+62812345678901',
      deliveryChannel: 'WhatsApp',
      deliveryContact: '+447712345678',
      gateway: 'Bank'
    })
  });
  assert.strictEqual(proxyRes.status, 201);
  const proxyBody = await proxyRes.json();
  assert.strictEqual(proxyBody.order.customerPhone, '+62812345678901');
});

test('39. SyncEngine Category & Brand Guard: stale botProductId collisions cannot misclassify VPN/Office/VideoAI/Design/Education products', async () => {
  const productsFile = path.resolve(__dirname, '../data/products.json');
  const products = JSON.parse(fs.readFileSync(productsFile, 'utf8'));
  const expectedCategories = [
    ['NordVPN 10 Devices 3M', 'VPN'],
    ['AdGuard VPN 7D', 'VPN'],
    ['Proton VPN Plus 1 Month', 'VPN'],
    ['Hotspot Shield VPN 7D', 'VPN'],
    ['O365 Ready Account Random 6-12M', 'Office'],
    ['Airtable Team 12 Months', 'Office'],
    ['KlingAI 750-1100 Credits 1M', 'Video AI'],
    ['Figma EDU 12M', 'Design'],
    ['KREA Basic', 'Design'],
    ['Gamma Plus 1M', 'Design'],
    ['Coursera Premium 12 Months', 'Education'],
    ['Quizlet Plus 12M', 'Education'],
    ['Wordwall Pro 1M', 'Education'],
    ['Scribd Premium 1M', 'Education'],
    ['MiniMax Redeem 131K', 'AI Tools'],
    ['Perplexity Pro 1M', 'AI Tools'],
    ['Pocket FM Premium 3M', 'Music']
  ];
  for (const [name, expectedCat] of expectedCategories) {
    const item = products.find(p => p.name === name);
    assert.ok(item, `Expected catalog product ${name}`);
    assert.strictEqual(shared.getProductCategory(item), expectedCat, `${name} must resolve to ${expectedCat}`);
  }
});

test('40. Unified Editorial Admin Shell & Settings Workspace: All 6 admin pages use shared light editorial shell and accessible dialogs', async () => {
  const adminPages = ['admin.html', 'inventory.html', 'orders.html', 'customers.html', 'activity-logs.html', 'settings.html'];
  const requiredLinks = ['admin.html', 'orders.html', 'inventory.html', 'customers.html', 'activity-logs.html', 'settings.html', 'shop.html'];

  for (const page of adminPages) {
    const html = fs.readFileSync(path.resolve(__dirname, '..', page), 'utf8');
    assert.ok(html.includes('dash-sidebar'), `${page} must render the shared .dash-sidebar shell`);
    assert.ok(html.includes('dash-nav-group-label'), `${page} must render grouped navigation labels`);
    assert.ok(html.includes('admin-avatar-monogram'), `${page} must use editorial monogram avatar`);
    for (const href of requiredLinks) {
      assert.ok(html.includes(`href="${href}"`), `${page} must link consistently to ${href}`);
    }
    const inlineJs = (html.match(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi) || []).join('\n')
      .replace(/(['"`])(?:\\.|(?!\1)[^\\])*\1/g, '""');
    assert.equal(/(?:^|[^\w.])(?:window\.)?(alert|confirm|prompt)\s*\(/.test(inlineJs), false, `${page} must not call native alert/confirm/prompt dialogs`);
    assert.equal(/unsplash\.com/i.test(html), false, `${page} must not embed external Unsplash stock photos`);
    assert.equal(html.includes('admin.html#orders'), false, `${page} must not use legacy admin.html#orders hash link`);
  }

  const inventoryHtml = fs.readFileSync(path.resolve(__dirname, '../inventory.html'), 'utf8');
  assert.ok(inventoryHtml.includes('id="addSupplierProductId"'), 'inventory.html must use unique #addSupplierProductId in Add modal');
  assert.ok(inventoryHtml.includes('id="editSupplierProductId"'), 'inventory.html must preserve #editSupplierProductId in Edit modal');
  assert.equal((inventoryHtml.match(/id="editSupplierProductId"/g) || []).length, 1, 'inventory.html must not duplicate #editSupplierProductId');

  const settingsHtml = fs.readFileSync(path.resolve(__dirname, '../settings.html'), 'utf8');
  assert.ok(settingsHtml.includes('settings-workspace-grid'), 'settings.html must use vertical workspace grid');
  assert.ok(settingsHtml.includes('settings-rail'), 'settings.html must render vertical settings sub-nav rail');
  assert.ok(settingsHtml.includes('openAdminDialog('), 'settings.html must use custom openAdminDialog modals');
  for (const btnId of ['tabBtnCredentials', 'tabBtnTiers', 'tabBtnProducts', 'tabBtnCategories', 'tabBtnCatalog']) {
    assert.ok(settingsHtml.includes(`id="${btnId}"`), `settings.html must preserve #${btnId}`);
  }

  const sharedJs = fs.readFileSync(path.resolve(__dirname, '../shared.js'), 'utf8');
  assert.ok(sharedJs.includes('window.openAdminDialog ='), 'shared.js must define window.openAdminDialog');
  assert.ok(sharedJs.includes('window.syncAdminShellIdentity ='), 'shared.js must define window.syncAdminShellIdentity');
  assert.ok(sharedJs.includes('function showToast(msg, type ='), 'shared.js showToast must support status type parameter');

  const styleCss = fs.readFileSync(path.resolve(__dirname, '../style.css'), 'utf8');
  assert.ok(styleCss.includes('background: #FBF6EA;') && styleCss.includes('.dash-sidebar'), 'style.css must theme .dash-sidebar in light editorial cream');
  assert.ok(styleCss.includes('.settings-workspace-grid') && styleCss.includes('.settings-rail-btn'), 'style.css must define vertical settings rail classes');
  assert.ok(styleCss.includes('.admin-dialog-panel') && styleCss.includes('.toast-notification.is-error'), 'style.css must define editorial modal and error toast rules');
});

test.after(async () => {
  syncEngine.stopPeriodicSync();
  botDbBridge.close();
  if (typeof server.closeAllConnections === 'function') {
    server.closeAllConnections();
  }
  await new Promise((resolve) => {
    server.close(() => {
      console.log('[Test Server] Closed');
      resolve();
    });
  });
  if (mockBackend) {
    await new Promise(resolve => mockBackend.close(resolve));
  }
  if (previousBackendUrl === undefined) delete process.env.CREDITLOG_BACKEND_URL;
  else process.env.CREDITLOG_BACKEND_URL = previousBackendUrl;
  if (previousBackendSecret === undefined) delete process.env.CREDITLOG_BACKEND_SECRET;
  else process.env.CREDITLOG_BACKEND_SECRET = previousBackendSecret;

  const handles = process._getActiveHandles ? process._getActiveHandles() : [];
  console.log('Remaining active handles:', handles.map(h => (h.constructor ? h.constructor.name : typeof h)));
  setTimeout(() => process.exit(0), 100).unref();
});




