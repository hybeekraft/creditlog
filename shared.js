// Shared product data, cart, and currency helpers

// User authentication and session
function getCurrentUser() {
  if (typeof localStorage === 'undefined') return null;
  const sessionStr = localStorage.getItem('creditlog_session');
  if (!sessionStr) return null;
  try {
    return JSON.parse(sessionStr);
  } catch (e) {
    return null;
  }
}

function guardAdminPage() {
  if (typeof window === 'undefined' || !window.location) return true;
  const path = window.location.pathname.toLowerCase().replace(/\/+$/, '') || '/';
  const protectedPages = {
    '/admin': 'admin.html',
    '/admin.html': 'admin.html',
    '/admin-dashboard.html': 'admin.html',
    '/activity-logs': 'activity-logs.html',
    '/activity-logs.html': 'activity-logs.html',
    '/inventory': 'inventory.html',
    '/inventory.html': 'inventory.html',
    '/customers': 'customers.html',
    '/customers.html': 'customers.html',
    '/settings': 'settings.html',
    '/settings.html': 'settings.html',
    '/orders': 'orders.html',
    '/orders.html': 'orders.html'
  };
  const page = protectedPages[path];
  if (page) {
    const user = getCurrentUser();
    const token = localStorage.getItem('creditlog_admin_token');
    if (!user || !token || !['admin', 'manager', 'support'].includes(String(user.role || '').toLowerCase())) {
      const next = encodeURIComponent(page + window.location.search);
      window.location.href = `login.html?next=${next}`;
      return false;
    }
  }
  return true;
}
if (typeof window !== 'undefined') {
  guardAdminPage();
}

function setCurrentUser(user) {
  if (!user) {
    localStorage.removeItem('creditlog_session');
  } else {
    localStorage.setItem('creditlog_session', JSON.stringify(user));
  }
  renderHeaderAuth();
}

function logoutUser() {
  localStorage.removeItem('creditlog_session');
  localStorage.removeItem('creditlog_admin_token');
  showToast('Signed out successfully.');
  setTimeout(() => {
    window.location.href = 'index.html';
  }, 400);
}

function renderHeaderAuth() {
  // Only show the admin menu on admin pages, not on the public store
  const existingAuthWrap = document.getElementById('headerAuthContainer');
  if (existingAuthWrap) {
    existingAuthWrap.remove();
  }
  const staticMenu = document.querySelector('.site-header .user-profile-menu');
  if (staticMenu) {
    staticMenu.remove();
  }

  // Remove unused desktop nav links
  document.querySelectorAll('.nav-links a').forEach(link => {
    const href = (link.getAttribute('href') || '').toLowerCase();
    const text = link.textContent.trim().toLowerCase();
    if (href.includes('track') || text.includes('track') || href.includes('wallet') || text.includes('wallet') || href.includes('dashboard') || text.includes('dashboard') || href.includes('signin') || href.includes('signup') || text === 'cart' || text.includes('cart') || href.includes('checkout')) {
      link.remove();
    }
  });
}

// Exchange rate: 1 USD = ₦1,500
const USD_TO_NGN_RATE = 1500;

// Currency switcher (NGN and USD)
const FLAG_ICONS = {
  NGN: `<svg class="flag-icon" width="18" height="13" viewBox="0 0 18 13" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="border-radius:2px;box-shadow:0 0 0 1px rgba(0,0,0,0.12);vertical-align:middle;flex-shrink:0;"><rect width="18" height="13" rx="2" fill="#008751"/><rect x="6" width="6" height="13" fill="#FFFFFF"/></svg>`,
  USD: `<svg class="flag-icon" width="18" height="13" viewBox="0 0 18 13" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="border-radius:2px;box-shadow:0 0 0 1px rgba(0,0,0,0.12);vertical-align:middle;flex-shrink:0;"><rect width="18" height="13" rx="2" fill="#B22234"/><path d="M0 1.5h18M0 3.5h18M0 5.5h18M0 7.5h18M0 9.5h18M0 11.5h18" stroke="#FFFFFF" stroke-width="1"/><rect width="8" height="7" rx="1" fill="#3C3B6E"/><circle cx="2" cy="1.8" r="0.5" fill="#FFFFFF"/><circle cx="4" cy="1.8" r="0.5" fill="#FFFFFF"/><circle cx="6" cy="1.8" r="0.5" fill="#FFFFFF"/><circle cx="3" cy="3.5" r="0.5" fill="#FFFFFF"/><circle cx="5" cy="3.5" r="0.5" fill="#FFFFFF"/><circle cx="2" cy="5.2" r="0.5" fill="#FFFFFF"/><circle cx="4" cy="5.2" r="0.5" fill="#FFFFFF"/><circle cx="6" cy="5.2" r="0.5" fill="#FFFFFF"/></svg>`
};

function getCurrency() {
  if (typeof localStorage !== 'undefined') {
    return localStorage.getItem('creditlog_currency') || 'NGN';
  }
  return 'NGN';
}

function setCurrency(curr) {
  const c = curr === 'USD' ? 'USD' : 'NGN';
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem('creditlog_currency', c);
  }
  if (typeof updateCurrencyUI === 'function') {
    updateCurrencyUI();
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent !== 'undefined') {
    window.dispatchEvent(new CustomEvent('currencychange', { detail: { currency: c } }));
  }
}

function toggleCurrency() {
  const current = getCurrency();
  const next = current === 'NGN' ? 'USD' : 'NGN';
  setCurrency(next);
}

function getCurrencyToggleHTML() {
  const curr = getCurrency();
  const currLabel = curr === 'USD' ? 'USD $' : 'NGN ₦';
  const targetLabel = curr === 'USD' ? 'NGN (₦)' : 'USD ($)';
  return `
    <button type="button" class="currency-toggle-btn" onclick="toggleCurrency()" aria-label="Current currency: ${curr}. Click to switch to ${targetLabel}." title="Click to switch to ${targetLabel}">
      <span class="curr-flag">${FLAG_ICONS[curr] || FLAG_ICONS.NGN}</span>
      <span class="curr-code">${currLabel}</span>
    </button>
  `;
}

// Kept for backward compatibility
function getCurrencyDropdownHTML() {
  return getCurrencyToggleHTML();
}

function toggleCurrencyDropdown(event) {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  toggleCurrency();
}

function selectCurrency(curr, event) {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  setCurrency(curr);
}

function formatPrice(usdVal) {
  const num = Number(usdVal) || 0;
  const curr = getCurrency();
  if (curr === 'USD') {
    return '$' + num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  return '₦' + Math.round(num * USD_TO_NGN_RATE).toLocaleString('en-US');
}

function formatDualPrice(usdVal) {
  const num = Number(usdVal) || 0;
  const curr = getCurrency();
  if (curr === 'USD') {
    return '₦' + Math.round(num * USD_TO_NGN_RATE).toLocaleString('en-US');
  }
  return '$' + num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Kept for backward compatibility
function formatNaira(val) {
  return '₦' + Number(val).toLocaleString('en-US');
}

function updateCurrencyUI() {
  const curr = getCurrency();
  const currLabel = curr === 'USD' ? 'USD $' : 'NGN ₦';
  const targetLabel = curr === 'USD' ? 'NGN (₦)' : 'USD ($)';

  // Update currency toggle buttons
  document.querySelectorAll('.currency-toggle-btn').forEach(btn => {
    const flagEl = btn.querySelector('.curr-flag') || btn.querySelector('.curr-trigger-flag');
    const codeEl = btn.querySelector('.curr-code') || btn.querySelector('.curr-trigger-code');
    if (flagEl && FLAG_ICONS[curr]) {
      flagEl.innerHTML = FLAG_ICONS[curr];
    }
    if (codeEl) {
      codeEl.textContent = currLabel;
    }
    btn.setAttribute('title', `Click to switch to ${targetLabel}`);
    btn.setAttribute('aria-label', `Current currency: ${curr}. Click to switch to ${targetLabel}.`);
  });

  // Update dropdown triggers if present
  document.querySelectorAll('.currency-dropdown-wrap').forEach(wrap => {
    const flagEl = wrap.querySelector('.curr-trigger-flag');
    const codeEl = wrap.querySelector('.curr-trigger-code');
    if (flagEl && FLAG_ICONS[curr]) {
      flagEl.innerHTML = FLAG_ICONS[curr];
    }
    if (codeEl) {
      codeEl.textContent = currLabel;
    }
    const trigger = wrap.querySelector('.currency-dropdown-trigger');
    if (trigger) {
      trigger.setAttribute('title', `Click to switch to ${targetLabel}`);
      trigger.setAttribute('aria-label', `Current currency: ${curr}. Click to switch to ${targetLabel}.`);
    }
    wrap.querySelectorAll('.currency-option-item').forEach(opt => {
      const optCurr = opt.getAttribute('data-curr');
      if (optCurr === curr) {
        opt.classList.add('active');
        opt.setAttribute('aria-selected', 'true');
      } else {
        opt.classList.remove('active');
        opt.setAttribute('aria-selected', 'false');
      }
    });
  });

  // Update capsule buttons if present
  document.querySelectorAll('.currency-toggle-capsule').forEach(capsule => {
    capsule.querySelectorAll('.curr-pill-btn').forEach(btn => {
      const btnCurr = btn.getAttribute('data-curr') || (btn.textContent.includes('USD') ? 'USD' : 'NGN');
      if (btnCurr === curr) {
        btn.classList.add('active');
        btn.setAttribute('aria-pressed', 'true');
      } else {
        btn.classList.remove('active');
        btn.setAttribute('aria-pressed', 'false');
      }
    });
  });

  // Update prices in hero ticker
  document.querySelectorAll('.ticker-node[data-usd]').forEach(node => {
    const usd = parseFloat(node.getAttribute('data-usd'));
    if (!isNaN(usd)) {
      const strongEl = node.querySelector('strong');
      if (strongEl) {
        strongEl.textContent = formatPrice(usd);
      }
    }
  });
}

function mountGlobalCurrencyToggle() {
  // Add currency button to header if missing
  const target = document.querySelector('.site-header .header-actions') ||
    document.querySelector('.product-top-bar .top-bar-right') ||
    document.querySelector('.checkout-top-bar');
  if (target && !target.querySelector('.currency-toggle-btn') && !target.querySelector('.currency-dropdown-wrap') && !target.querySelector('.currency-toggle-capsule')) {
    const temp = document.createElement('div');
    temp.innerHTML = getCurrencyToggleHTML().trim();
    const toggleEl = temp.firstElementChild;
    target.prepend(toggleEl);
    updateCurrencyUI();
  }
}

// Close currency dropdown on click outside or escape
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.currency-dropdown-wrap')) {
      document.querySelectorAll('.currency-dropdown-menu.show').forEach(m => {
        m.classList.remove('show');
        const tr = m.closest('.currency-dropdown-wrap')?.querySelector('.currency-dropdown-trigger');
        if (tr) {
          tr.classList.remove('open');
          tr.setAttribute('aria-expanded', 'false');
        }
      });
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.currency-dropdown-menu.show').forEach(m => {
        m.classList.remove('show');
        const tr = m.closest('.currency-dropdown-wrap')?.querySelector('.currency-dropdown-trigger');
        if (tr) {
          tr.classList.remove('open');
          tr.setAttribute('aria-expanded', 'false');
        }
      });
    }
  });
}

// Stock badge
function renderStockBadge(inStock) {
  if (inStock) {
    return `<span class="stock-badge in-stock"><span class="badge-dot in-stock-dot"></span>In Stock</span>`;
  }
  return `<span class="stock-badge out-of-stock"><span class="badge-dot out-stock-dot"></span>Sold Out</span>`;
}

// Brand SVG icons
var BRAND_ICON_REGISTRY = [
  {
    "id": "spotify",
    "match": [
      "spotify"
    ],
    "name": "Spotify",
    "color": "#1ED760",
    "bg": "linear-gradient(135deg, #1DB954, #15883E)",
    "shadow": "rgba(29, 185, 84, 0.35)",
    "path": "M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"
  },
  {
    "id": "netflix",
    "match": [
      "netflix"
    ],
    "name": "Netflix",
    "color": "#E50914",
    "bg": "#000000",
    "border": "1px solid rgba(229, 9, 20, 0.25)",
    "shadow": "rgba(229, 9, 20, 0.4)",
    "viewBox": "0 0 111 200",
    "iconSize": 26,
    "heroIconSize": 38,
    "svgHtml": "<defs><linearGradient id='nfShadow' x1='0' y1='0' x2='1' y2='0'><stop offset='0%' stop-color='#000000' stop-opacity='0.6'/><stop offset='25%' stop-color='#000000' stop-opacity='0.2'/><stop offset='100%' stop-color='#000000' stop-opacity='0'/></linearGradient></defs><path d='M0 0h37v200H0z' fill='#E50914'/><path d='M74 0h37v200H74z' fill='#E50914'/><polygon points='0,0 37,0 111,200 74,200' fill='#E50914'/><polygon points='0,0 37,0 111,200 74,200' fill='url(#nfShadow)'/><path d='M0 200c37-7 74-7 111 0v10H0z' fill='#000000'/>",
    "path": "m5.398 0 8.348 23.602c2.346.059 4.856.398 4.856.398L10.113 0H5.398zm8.489 0v9.172l4.715 13.33V0h-4.715zM5.398 1.5V24c1.873-.225 2.81-.312 4.715-.398V14.83L5.398 1.5z"
  },
  {
    "id": "gemini",
    "match": [
      "gemini",
      "google gemini",
      "google ai",
      "gmail",
      "google"
    ],
    "name": "Gemini",
    "color": "#1A73E8",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(142, 36, 170, 0.18)",
    "shadow": "rgba(26, 115, 232, 0.18)",
    "imgSrc": "assets/icons/gemini.svg",
    "iconSize": 30,
    "heroIconSize": 44,
    "svgHtml": "<defs><linearGradient id='geminiStarGrad' x1='0%' y1='0%' x2='100%' y2='100%'><stop offset='0%' stop-color='#1A73E8'/><stop offset='100%' stop-color='#8E24AA'/></linearGradient></defs><path d='M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81' fill='url(#geminiStarGrad)'/>",
    "path": "M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81"
  },
  {
    "id": "chatgpt",
    "match": [
      "chatgpt",
      "openai chatgpt",
      "openai",
      "gpt"
    ],
    "name": "ChatGPT",
    "color": "#10A37F",
    "bg": "linear-gradient(135deg, #10A37F, #0E8064)",
    "shadow": "rgba(16, 163, 127, 0.35)",
    "path": "M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.677l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.607 1.5-2.602-1.5z"
  },
  {
    "id": "codex",
    "match": [
      "codex",
      "openai codex",
      "codex api"
    ],
    "name": "Codex",
    "color": "#10A37F",
    "bg": "linear-gradient(135deg, #10A37F, #0E8064)",
    "shadow": "rgba(16, 163, 127, 0.35)",
    "path": "M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.677l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.607 1.5-2.602-1.5z"
  },
  {
    "id": "claude",
    "match": [
      "claude",
      "anthropic"
    ],
    "name": "Claude",
    "color": "#D97757",
    "bg": "linear-gradient(135deg, #D97706, #B45309)",
    "shadow": "rgba(217, 119, 6, 0.35)",
    "path": "m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z"
  },
  {
    "id": "canva",
    "match": [
      "canva"
    ],
    "name": "Canva",
    "color": "#00C4CC",
    "bg": "linear-gradient(135deg, #00C4CC, #7D2AE8)",
    "shadow": "rgba(0, 196, 204, 0.35)",
    "viewBox": "0 0 64 64",
    "path": "M45.6 43.1c-1.7 2.3-3.9 4.7-6.8 6.5c-2.8 1.8-6 3.2-9.8 3.2c-3.5 0-6.4-1.8-8-3.3c-2.4-2.3-3.7-5.6-4.1-8.7c-1.2-9.6 4.7-22.3 13.8-27.8c2.1-1.3 4.4-1.9 6.6-1.9c4.4 0 7.7 3.1 8.1 6.9c0.4 3.4-0.9 6.3-4.7 8.2c-1.9 1-2.9 0.9-3.2 0.5c-0.2-0.3-0.1-0.8 0.3-1.1c3.5-2.9 3.6-5.3 3.2-8.7c-0.3-2.2-1.7-3.6-3.3-3.6c-6.9 0-16.9 15.5-15.5 26.7c0.5 4.4 3.2 9.5 8.8 9.5c1.8 0,3.8-0.5,5.5-1.4c3.9-2 5.6-3.4 7.9-6.6c0.3-0.4 0.6-0.9 0.9-1.3c0.2-0.4 0.6-0.5 0.9-0.5c0.3 0 0.7 0.3 0.7 0.8c0 0.3-0.1 0.9-0.5 1.4C46.3 42.1 46 42.7 45.6 43.1z"
  },
  {
    "id": "adobe",
    "match": [
      "adobe"
    ],
    "name": "Adobe",
    "color": "#FA0F00",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(250, 15, 0, 0.2)",
    "shadow": "rgba(250, 15, 0, 0.22)",
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 24 24",
    "svgHtml": "<path d='M13.96 22H18.9L12.04 4.5h-.08L5.1 22h4.94l2-5.4h3.92l-2-5.4zM24 2h-7.6L24 22V2zM0 2h7.6L0 22V2z' fill='#FA0F00'/>",
    "path": "M13.96 22H18.9L12.04 4.5h-.08L5.1 22h4.94l2-5.4h3.92l-2-5.4zM24 2h-7.6L24 22V2zM0 2h7.6L0 22V2z"
  },
  {
    "id": "microsoft365",
    "match": [
      "microsoft 365",
      "o365"
    ],
    "name": "Microsoft 365",
    "color": "#0078D4",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(0, 120, 212, 0.18)",
    "shadow": "rgba(0, 120, 212, 0.2)",
    "iconSize": 26,
    "heroIconSize": 38,
    "viewBox": "0 0 24 24",
    "svgHtml": "<rect x='1' y='1' width='10' height='10' fill='#F25022'/><rect x='13' y='1' width='10' height='10' fill='#7FBA00'/><rect x='1' y='13' width='10' height='10' fill='#00A4EF'/><rect x='13' y='13' width='10' height='10' fill='#FFB900'/>",
    "path": "M0 0h11.424v11.424H0V0zm12.576 0H24v11.424H12.576V0zM0 12.576h11.424V24H0V12.576zm12.576 0H24V24H12.576V12.576z"
  },
  {
    "id": "microsoft",
    "match": [
      "microsoft",
      "microsoft 365",
      "windows",
      "o365",
      "office 365",
      "office"
    ],
    "name": "Microsoft",
    "color": "#0078D4",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(0, 120, 212, 0.18)",
    "shadow": "rgba(0, 120, 212, 0.2)",
    "iconSize": 26,
    "heroIconSize": 38,
    "viewBox": "0 0 24 24",
    "svgHtml": "<rect x='1' y='1' width='10' height='10' fill='#F25022'/><rect x='13' y='1' width='10' height='10' fill='#7FBA00'/><rect x='1' y='13' width='10' height='10' fill='#00A4EF'/><rect x='13' y='13' width='10' height='10' fill='#FFB900'/>",
    "path": "M0 0h11.424v11.424H0V0zm12.576 0H24v11.424H12.576V0zM0 12.576h11.424V24H0V12.576zm12.576 0H24V24H12.576V12.576z"
  },
  {
    "id": "youtube",
    "match": [
      "youtube"
    ],
    "name": "YouTube",
    "color": "#FF0000",
    "bg": "linear-gradient(135deg, #FF0000, #CC0000)",
    "shadow": "rgba(255, 0, 0, 0.35)",
    "path": "M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"
  },
  {
    "id": "zoom",
    "match": [
      "zoom"
    ],
    "name": "Zoom",
    "color": "#0B5CFF",
    "bg": "linear-gradient(135deg, #0B5CFF, #0036B2)",
    "shadow": "rgba(11, 92, 255, 0.35)",
    "path": "M5.033 14.649H.743a.74.74 0 0 1-.686-.458.74.74 0 0 1 .16-.808L3.19 10.41H1.06A1.06 1.06 0 0 1 0 9.35h3.957c.301 0 .57.18.686.458a.74.74 0 0 1-.161.808L1.51 13.59h2.464c.585 0 1.06.475 1.06 1.06zM24 11.338c0-1.14-.927-2.066-2.066-2.066-.61 0-1.158.265-1.537.686a2.061 2.061 0 0 0-1.536-.686c-1.14 0-2.066.926-2.066 2.066v3.311a1.06 1.06 0 0 0 1.06-1.06v-2.251a1.004 1.004 0 0 1 2.013 0v2.251c0 .586.474 1.06 1.06 1.06v-3.311a1.004 1.004 0 0 1 2.012 0v2.251c0 .586.475 1.06 1.06 1.06zM16.265 12a2.728 2.728 0 1 1-5.457 0 2.728 2.728 0 0 1 5.457 0zm-1.06 0a1.669 1.669 0 1 0-3.338 0 1.669 1.669 0 0 0 3.338 0zm-4.82 0a2.728 2.728 0 1 1-5.458 0 2.728 2.728 0 0 1 5.457 0zm-1.06 0a1.669 1.669 0 1 0-3.338 0 1.669 1.669 0 0 0 3.338 0z"
  },
  {
    "id": "duolingo",
    "match": [
      "duolingo"
    ],
    "name": "Duolingo",
    "color": "#58CC02",
    "bg": "linear-gradient(135deg, #58CC02, #46A302)",
    "shadow": "rgba(88, 204, 2, 0.35)",
    "imgSrc": "assets/icons/duolingo.svg",
    "iconSize": 30,
    "heroIconSize": 44,
    "viewBox": "0 0 600 600"
  },
  {
    "id": "figma",
    "match": [
      "figma"
    ],
    "name": "Figma",
    "color": "#F24E1E",
    "bg": "linear-gradient(135deg, #262626, #121212)",
    "shadow": "rgba(242, 78, 30, 0.4)",
    "viewBox": "0 0 38 57",
    "svgHtml": "<path d='M19 0H9.5C4.25 0 0 4.25 0 9.5C0 14.75 4.25 19 9.5 19H19V0Z' fill='#F24E1E'/><path d='M19 0H28.5C33.75 0 38 4.25 38 9.5C38 14.75 33.75 19 28.5 19H19V0Z' fill='#FF7262'/><path d='M0 28.5C0 23.25 4.25 19 9.5 19H19V38H9.5C4.25 38 0 33.75 0 28.5Z' fill='#A259FF'/><circle cx='28.5' cy='28.5' r='9.5' fill='#1ABCFE'/><path d='M0 47.5C0 42.25 4.25 38 9.5 38H19V47.5C19 52.75 14.75 57 9.5 57C4.25 57 0 52.75 0 47.5Z' fill='#0ACF83'/>",
    "path": "M15.852 8.981h-4.588V0h4.588c2.476 0 4.49 2.014 4.49 4.49s-2.014 4.491-4.49 4.491zM12.735 7.51h3.117c1.665 0 3.019-1.355 3.019-3.019s-1.355-3.019-3.019-3.019h-3.117V7.51zm0 1.471H8.148c-2.476 0-4.49-2.014-4.49-4.49S5.672 0 8.148 0h4.588v8.981zm-4.587-7.51c-1.665 0-3.019 1.355-3.019 3.019s1.354 3.02 3.019 3.02h3.117V1.471H8.148zm4.587 15.019H8.148c-2.476 0-4.49-2.014-4.49-4.49s2.014-4.49 4.49-4.49h4.588v8.98zM8.148 8.981c-1.665 0-3.019 1.355-3.019 3.019s1.355 3.019 3.019 3.019h3.117V8.981H8.148zM8.172 24c-2.489 0-4.515-2.014-4.515-4.49s2.014-4.49 4.49-4.49h4.588v4.441c0 2.503-2.047 4.539-4.563 4.539zm-.024-7.51a3.023 3.023 0 0 0-3.019 3.019c0 1.665 1.365 3.019 3.044 3.019 1.705 0 3.093-1.376 3.093-3.068v-2.97H8.148zm7.704 0h-.098c-2.476 0-4.49-2.014-4.49-4.49s2.014-4.49 4.49-4.49h.098c2.476 0 4.49 2.014 4.49 4.49s-2.014 4.49-4.49 4.49zm-.097-7.509c-1.665 0-3.019 1.355-3.019 3.019s1.355 3.019 3.019 3.019h.098c1.665 0 3.019-1.355 3.019-3.019s-1.355-3.019-3.019-3.019h-.098z"
  },
  {
    "id": "notion",
    "match": [
      "notion"
    ],
    "name": "Notion",
    "color": "#000000",
    "bg": "linear-gradient(135deg, #2A2A2A, #111111)",
    "shadow": "rgba(0, 0, 0, 0.35)",
    "path": "M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z"
  },
  {
    "id": "capcut",
    "match": [
      "capcut"
    ],
    "name": "CapCut",
    "color": "#000000",
    "bg": "linear-gradient(135deg, #222222, #000000)",
    "shadow": "rgba(0, 0, 0, 0.35)",
    "path": "M24.189 6.442V2.671l-4.535 2.383V4.91c.002-1.505-1.078-2.411-2.638-2.411H2.64C.993 2.5 0 3.407 0 4.91V8.72L6.354 12 0 15.316v3.8C0 20.595 1 21.5 2.64 21.5h14.373c1.56 0 2.639-.907 2.639-2.382v-.197l4.536 2.409v-3.828L13.64 12 24.19 6.443zM9.982 13.873l7.797 4.083H2.157l7.825-4.083zm7.741-7.828l-7.742 4.057-7.825-4.057h15.567z"
  },
  {
    "id": "expressvpn",
    "match": [
      "expressvpn"
    ],
    "name": "ExpressVPN",
    "color": "#DA3940",
    "bg": "linear-gradient(135deg, #DA3940, #9E1F25)",
    "shadow": "rgba(218, 57, 64, 0.35)",
    "path": "M11.705 2.349a4.874 4.874 0 00-4.39 2.797L6.033 7.893h14.606c.41 0 .692.308.692.668 0 .359-.282.666-.692.666H2.592L0 14.772h2.824c-.796 1.72-1.002 2.567-1.002 3.26 0 2.105 1.72 3.62 4.416 3.62h8.239c1.771 0 3.337-1.412 3.337-3.03 0-1.411-1.206-2.515-2.772-2.515H5.596c-.873 0-1.284-.59-.924-1.335h11.859c4.004 0 7.469-3.029 7.469-6.802 0-3.183-2.618-5.621-6.16-5.621z"
  },
  {
    "id": "nordvpn",
    "match": [
      "nordvpn"
    ],
    "name": "NordVPN",
    "color": "#4687FF",
    "bg": "linear-gradient(135deg, #4687FF, #1F54B0)",
    "shadow": "rgba(70, 135, 255, 0.35)",
    "path": "M2.2838 21.5414A11.9866 11.9866 0 010 14.4832C0 7.8418 5.3727 2.4586 12 2.4586c6.6279 0 12 5.3832 12 12.0246a11.9853 11.9853 0 01-2.2838 7.0582l-5.7636-9.3783-.5565.9419.5645 2.6186L12 8.9338l-2.45 4.1447.5707 2.6451-2.0764-3.5555-5.7605 9.3733z"
  },
  {
    "id": "surfshark",
    "match": [
      "surfshark",
      "surfhark"
    ],
    "name": "Surfshark",
    "color": "#1EBFBF",
    "bg": "linear-gradient(135deg, #1EBFBF, #0F8585)",
    "shadow": "rgba(30, 191, 191, 0.35)",
    "path": "M11.47 0C7.815.2 6.3 2.293 5.872 3.43c-1.615 4.866-3.127 14.325-3.33 15.662-.201 1.31-.228 2.119-.228 2.119 0 .328.026.705.102 1.059.454 1.286 1.792 2.37 4.768 1.287a192.353 192.353 0 0 0 9.533-4.44c1.387-.807 3.227-2.32 4.236-4.312.404-.807.682-1.716.733-2.65v-.452c-.026-2.295-.052-4.692-.204-7.013 0 0-.125-1.488-.2-2.017-.076-.53-.177-.733-.177-.733C20.626.906 19.693.38 18.71.126 18.23.026 17.7.024 17.095 0Zm4.692 4.44h.252c.277 0 .48.2.48.452V6.53c0 .252-.203.455-.48.455h-.252c-1.589 0-2.875 1.26-2.875 2.8v2.498c0 2.976-2.472 5.37-5.498 5.37h-.254c-.277 0-.478-.2-.478-.452v-1.64c0-.253.226-.454.478-.454h.254c1.589 0 2.875-1.262 2.875-2.8V9.81c0-2.977 2.472-5.373 5.498-5.373z"
  },
  {
    "id": "protonvpn",
    "match": [
      "proton",
      "proton vpn",
      "protonvpn"
    ],
    "name": "Proton VPN",
    "color": "#6D4AFF",
    "bg": "linear-gradient(135deg, #6D4AFF, #4A2BB8)",
    "shadow": "rgba(109, 74, 255, 0.35)",
    "path": "m10.176 20.058.858-1.28 6.513-9.838c.57-.86.026-2.014-1.005-2.131L.378 4.95l8.373 15.055a.84.84 0 0 0 1.424.052h.001zM23.586 7.14l-9.662 14.61c-1.036 1.567-3.38 1.478-4.293-.162l-.093-.168c.3-.01.594-.086.855-.235a1.85 1.85 0 0 0 .612-.57l.86-1.28 6.516-9.844c.46-.694.525-1.56.173-2.314a2.375 2.375 0 0 0-1.899-1.364L.493 3.956l-.476-.054C-.163 2.392 1.101.95 2.784 1.143l18.991 2.16c1.856.21 2.835 2.289 1.812 3.838z"
  },
  {
    "id": "adguard",
    "match": [
      "adguard",
      "adguard vpn"
    ],
    "name": "AdGuard",
    "color": "#68BC71",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(104, 188, 113, 0.22)",
    "shadow": "rgba(104, 188, 113, 0.25)",
    "imgSrc": "assets/icons/AdGuard.svg",
    "iconSize": 30,
    "heroIconSize": 44,
    "viewBox": "0 0 80 80"
  },
  {
    "id": "steam",
    "match": [
      "steam"
    ],
    "name": "Steam",
    "color": "#171A21",
    "bg": "linear-gradient(135deg, #171A21, #0E1015)",
    "shadow": "rgba(23, 26, 33, 0.35)",
    "path": "M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658c.545-.371 1.203-.59 1.912-.59.063 0 .125.004.188.006l2.861-4.142V8.91c0-2.495 2.028-4.524 4.524-4.524 2.494 0 4.524 2.031 4.524 4.527s-2.03 4.525-4.524 4.525h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24c6.627 0 11.999-5.373 11.999-12S18.605 0 11.979 0zM7.54 18.21l-1.473-.61c.262.543.714.999 1.314 1.25 1.297.539 2.793-.076 3.332-1.375.263-.63.264-1.319.005-1.949s-.75-1.121-1.377-1.383c-.624-.26-1.29-.249-1.878-.03l1.523.63c.956.4 1.409 1.5 1.009 2.455-.397.957-1.497 1.41-2.454 1.012H7.54zm11.415-9.303c0-1.662-1.353-3.015-3.015-3.015-1.665 0-3.015 1.353-3.015 3.015 0 1.665 1.35 3.015 3.015 3.015 1.663 0 3.015-1.35 3.015-3.015zm-5.273-.005c0-1.252 1.013-2.266 2.265-2.266 1.249 0 2.266 1.014 2.266 2.266 0 1.251-1.017 2.265-2.266 2.265-1.253 0-2.265-1.014-2.265-2.265z"
  },
  {
    "id": "xbox",
    "match": [
      "xbox",
      "bethesda",
      "pc game",
      "game pass"
    ],
    "name": "Xbox",
    "color": "#107C10",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(16, 124, 16, 0.22)",
    "shadow": "rgba(16, 124, 16, 0.25)",
    "imgSrc": "assets/icons/xbox.svg",
    "iconSize": 30,
    "heroIconSize": 44,
    "viewBox": "0 0 1024 1024"
  },
  {
    "id": "snapchat",
    "match": [
      "snapchat"
    ],
    "name": "Snapchat",
    "color": "#FFFC00",
    "bg": "#FFFC00",
    "shadow": "rgba(255, 252, 0, 0.45)",
    "textColor": "#000000",
    "imgSrc": "assets/icons/snapchat.svg",
    "imgFull": true,
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 1024 1024"
  },
  {
    "id": "appletv",
    "match": [
      "apple",
      "apple tv"
    ],
    "name": "Apple TV+",
    "color": "#FFFFFF",
    "bg": "linear-gradient(135deg, #2A2A2A, #000000)",
    "shadow": "rgba(0, 0, 0, 0.35)",
    "path": "M20.57 17.735h-1.815l-3.34-9.203h1.633l2.02 5.987c.075.231.273.9.586 2.012l.297-.997.33-1.006 2.094-6.004H24zm-5.344-.066a5.76 5.76 0 0 1-1.55.207c-1.23 0-1.84-.693-1.84-2.087V9.646h-1.063V8.532h1.121V7.081l1.476-.602v2.062h1.707v1.113H13.38v5.805c0 .446.074.75.214.932.14.182.396.264.75.264.207 0 .495-.041.883-.115zm-7.29-5.343c.017 1.764 1.55 2.358 1.567 2.366-.017.042-.248.842-.808 1.658-.487.71-.99 1.418-1.79 1.435-.783.016-1.03-.462-1.93-.462-.89 0-1.17.445-1.913.478-.758.025-1.344-.775-1.838-1.484-.998-1.451-1.765-4.098-.734-5.88.51-.89 1.426-1.451 2.416-1.46.75-.016 1.468.512 1.93.512.461 0 1.327-.627 2.234-.536.38.016 1.452.157 2.136 1.154-.058.033-1.278.743-1.27 2.219M6.468 7.988c.404-.495.685-1.18.61-1.864-.585.025-1.294.388-1.723.883-.38.437-.71 1.138-.619 1.806.652.05 1.328-.338 1.732-.825Z"
  },
  {
    "id": "amazon",
    "match": [
      "amazon",
      "prime",
      "prime video",
      "primevideo"
    ],
    "name": "Amazon",
    "color": "#00A8E1",
    "bg": "#0078FF",
    "border": "1px solid rgba(0, 120, 255, 0.3)",
    "shadow": "rgba(0, 120, 255, 0.35)",
    "imgSrc": "assets/icons/primevideo.svg",
    "viewBox": "0 0 24 24",
    "path": "M0 9.508c0-.043.01-.073.028-.09.018-.017.047-.025.086-.025h.329c.07 0 .112.034.127.101l.032.119c.091-.088.202-.159.33-.21a1.04 1.04 0 0 1 .396-.079c.294 0 .528.109.7.326.171.217.257.51.257.88 0 .254-.042.475-.127.665-.086.19-.201.335-.347.437a.85.85 0 0 1-.502.154c-.125 0-.243-.02-.355-.06a.857.857 0 0 1-.288-.164v1.003c0 .043-.008.073-.025.09-.017.016-.046.025-.09.025H.115c-.04 0-.068-.009-.086-.025-.019-.017-.028-.047-.028-.09zm1.113.32a.868.868 0 0 0-.447.124v1.206a.834.834 0 0 0 .447.124c.17 0 .296-.058.376-.174.081-.117.121-.3.121-.55 0-.254-.04-.439-.118-.555-.08-.116-.206-.174-.379-.174zm2.248-.087c.121-.134.236-.23.344-.286a.733.733 0 0 1 .345-.085h.063c.043 0 .073.009.092.025.018.017.027.047.027.09v.385c0 .04-.008.068-.025.087-.017.018-.046.027-.089.027a.923.923 0 0 1-.082-.004 1.369 1.369 0 0 0-.383.025c-.1.02-.186.045-.256.076v1.54c0 .04-.008.069-.025.087-.016.018-.046.028-.089.028h-.437c-.04 0-.069-.01-.087-.028-.018-.018-.028-.047-.028-.087V9.508c0-.043.01-.073.028-.09.018-.017.047-.025.087-.025h.328c.07 0 .112.034.128.1zm1.526-.71a.396.396 0 0 1-.278-.096.338.338 0 0 1-.105-.262c0-.11.035-.197.105-.26a.395.395 0 0 1 .278-.097c.116 0 .208.032.278.096.07.064.105.151.105.261a.34.34 0 0 1-.105.262.396.396 0 0 1-.278.096zm-.333.477c0-.043.01-.073.027-.09.019-.017.048-.025.087-.025h.438c.043 0 .072.008.089.025s.025.047.025.09v2.113c0 .04-.008.069-.025.087-.017.018-.046.028-.09.028h-.437c-.04 0-.068-.01-.087-.028-.018-.018-.027-.047-.027-.087zm1.837.11c.161-.107.306-.183.435-.227.13-.045.263-.067.4-.067.273 0 .466.098.579.294.155-.104.3-.18.438-.225.137-.046.278-.069.424-.069.213 0 .377.06.495.179.117.12.175.286.175.5v1.618c0 .04-.008.069-.025.087-.017.019-.046.027-.089.027h-.438c-.04 0-.068-.008-.086-.027-.018-.018-.028-.047-.028-.087V10.15c0-.208-.092-.312-.278-.312-.164 0-.33.04-.497.119v1.664c0 .04-.008.069-.025.087-.017.019-.046.027-.09.027h-.437c-.04 0-.068-.008-.086-.027-.019-.018-.028-.047-.028-.087V10.15c0-.208-.093-.312-.278-.312-.17 0-.337.04-.502.123v1.66c0 .04-.008.069-.025.087-.017.019-.046.027-.089.027h-.438c-.039 0-.068-.008-.086-.027-.018-.018-.027-.047-.027-.087V9.508c0-.043.009-.073.027-.09.018-.017.047-.025.086-.025h.329c.07 0 .112.034.128.101zm4.387 1.16a1.81 1.81 0 0 1-.451-.05c.018.204.08.35.185.44.105.088.263.132.476.132.085 0 .168-.005.249-.016a3.08 3.08 0 0 0 .362-.078.143.143 0 0 1 .023-.002c.052 0 .078.035.078.105v.211c0 .049-.007.083-.02.103a.169.169 0 0 1-.08.053 1.953 1.953 0 0 1-.708.128c-.377 0-.666-.103-.868-.312-.203-.207-.304-.505-.304-.893 0-.398.104-.71.31-.935.207-.227.494-.34.862-.34.283 0 .504.069.664.206a.69.69 0 0 1 .24.55c0 .23-.087.403-.258.52-.172.119-.425.177-.76.177zm.064-.99c-.292 0-.46.18-.506.54.122.025.257.037.406.037.155 0 .267-.024.337-.071.07-.047.105-.12.105-.218 0-.193-.114-.289-.342-.289zm2.948 1.946a.21.21 0 0 1-.075-.011.119.119 0 0 1-.05-.037.274.274 0 0 1-.038-.071l-.777-2.04a1.863 1.863 0 0 1-.023-.063.162.162 0 0 1-.009-.05c0-.047.03-.07.091-.07h.454c.049 0 .084.01.107.028.023.018.04.049.052.092l.468 1.622.477-1.622a.175.175 0 0 1 .052-.092c.023-.018.058-.027.107-.027h.44c.061 0 .091.022.091.068a.16.16 0 0 1-.009.05l-.022.065-.777 2.039a.274.274 0 0 1-.039.07.122.122 0 0 1-.047.038.207.207 0 0 1-.078.01zm2.02-2.703a.393.393 0 0 1-.277-.097.338.338 0 0 1-.105-.26c0-.11.035-.198.105-.262a.393.393 0 0 1 .277-.096c.115 0 .207.032.277.096.07.064.104.151.104.261 0 .11-.034.197-.104.261a.393.393 0 0 1-.277.097zm-.218 2.703c-.04 0-.068-.01-.086-.028-.019-.018-.028-.047-.028-.087V9.507c0-.043.01-.072.028-.09.018-.016.047-.024.086-.024h.436c.042 0 .072.008.089.025.016.017.024.046.024.09v2.111c0 .04-.008.07-.024.087-.017.019-.047.028-.09.028zm1.948.05a.869.869 0 0 1-.513-.153.97.97 0 0 1-.334-.426 1.6 1.6 0 0 1-.116-.63c0-.38.09-.682.268-.91a.856.856 0 0 1 .709-.341.98.98 0 0 1 .622.206V8.458c0-.043.01-.073.027-.09.018-.016.047-.025.087-.025h.436c.042 0 .071.009.088.025.017.017.025.047.025.09v3.161c0 .04-.008.07-.025.087-.017.019-.046.028-.088.028h-.364a.135.135 0 0 1-.084-.023.137.137 0 0 1-.043-.078l-.027-.105a.958.958 0 0 1-.668.256zm.218-.504a.762.762 0 0 0 .418-.128v-1.21a.872.872 0 0 0-.45-.114c-.16 0-.28.06-.358.18-.08.121-.118.304-.118.548 0 .245.041.426.124.546.084.119.212.178.384.178zm2.588-.51c-.169 0-.315-.016-.44-.05.018.201.078.345.18.432.103.087.257.13.465.13.083 0 .164-.005.242-.016a2.997 2.997 0 0 0 .354-.076.135.135 0 0 1 .022-.002c.05 0 .075.035.075.103v.207c0 .048-.007.082-.02.101a.165.165 0 0 1-.077.052 1.895 1.895 0 0 1-.69.126c-.367 0-.65-.102-.846-.306-.197-.204-.296-.496-.296-.876 0-.39.1-.695.302-.917.202-.222.482-.333.84-.333.276 0 .492.068.647.203a.678.678 0 0 1 .234.539c0 .225-.084.395-.251.51-.168.115-.415.173-.74.173zm.063-.97c-.285 0-.45.176-.494.53.119.024.25.036.396.036.15 0 .26-.024.329-.07.068-.046.102-.117.102-.213 0-.19-.111-.284-.333-.284zm2.442 2.003c-.36 0-.642-.11-.845-.328-.203-.218-.304-.523-.304-.914 0-.388.101-.691.304-.91.203-.218.485-.327.845-.327s.642.109.845.327c.203.219.304.522.304.91 0 .39-.101.696-.304.914-.203.218-.485.328-.845.328zm0-.514c.318 0 .477-.242.477-.728 0-.483-.16-.724-.477-.724-.318 0-.477.241-.477.724 0 .486.16.728.477.728zm-6.844 1.886c.405-.306.944-.408 1.39-.408.418 0 .756.09.828.185.15.2-.039 1.584-.775 2.244-.112.102-.22.047-.17-.087.166-.442.536-1.436.36-1.677-.175-.242-1.158-.115-1.6-.058-.068.008-.107-.02-.112-.061v-.023c.004-.036.03-.078.079-.115zm-10.184-.172a.105.105 0 0 1 .106-.091c.027 0 .057.009.089.028a11.778 11.778 0 0 0 6.194 1.772c1.52 0 3.19-.34 4.726-1.043.232-.105.426.164.2.346-1.371 1.09-3.359 1.67-5.07 1.67-2.397 0-4.557-.956-6.191-2.547a.173.173 0 0 1-.054-.097Z",
    "iconSize": 28,
    "heroIconSize": 38
  },
  {
    "id": "deezer",
    "match": [
      "deezer"
    ],
    "name": "Deezer",
    "color": "#A238FF",
    "bg": "linear-gradient(135deg, #A238FF, #6B17B8)",
    "shadow": "rgba(162, 56, 255, 0.35)",
    "path": "M.693 10.024c.381 0 .693-1.256.693-2.807 0-1.55-.312-2.807-.693-2.807C.312 4.41 0 5.666 0 7.217s.312 2.808.693 2.808ZM21.038 1.56c-.364 0-.684.805-.91 2.096C19.765 1.446 19.184 0 18.526 0c-.78 0-1.464 2.036-1.784 5-.312-2.158-.788-3.536-1.325-3.536-.745 0-1.386 2.704-1.62 6.472-.442-1.932-1.083-3.145-1.793-3.145s-1.35 1.213-1.793 3.145c-.242-3.76-.874-6.463-1.628-6.463-.537 0-1.013 1.378-1.325 3.535C6.938 2.036 6.262 0 5.474 0c-.658 0-1.247 1.447-1.602 3.665-.217-1.291-.546-2.105-.91-2.105-.675 0-1.221 2.807-1.221 6.272 0 3.466.546 6.273 1.221 6.273.277 0 .537-.476.736-1.273.32 2.928.996 4.938 1.776 4.938.606 0 1.143-1.204 1.507-3.11.251 3.622.875 6.195 1.602 6.195.46 0 .875-1.023 1.187-2.677C10.142 21.6 11 24 12.004 24c1.005 0 1.863-2.4 2.235-5.822.312 1.654.727 2.677 1.186 2.677.728 0 1.352-2.573 1.603-6.195.364 1.906.9 3.11 1.507 3.11.78 0 1.455-2.01 1.775-4.938.208.797.46 1.273.737 1.273.675 0 1.22-2.807 1.22-6.273-.008-3.457-.553-6.272-1.23-6.272ZM23.307 10.024c.381 0 .693-1.256.693-2.807 0-1.55-.312-2.807-.693-2.807-.381 0-.693 1.256-.693 2.807s.312 2.808.693 2.808Z"
  },
  {
    "id": "jetbrains",
    "match": [
      "jetbrains"
    ],
    "name": "JetBrains",
    "color": "#000000",
    "bg": "linear-gradient(135deg, #FC801D, #FF318C)",
    "shadow": "rgba(252, 128, 29, 0.35)",
    "path": "M2.345 23.997A2.347 2.347 0 0 1 0 21.652V10.988C0 9.665.535 8.37 1.473 7.433l5.965-5.961A5.01 5.01 0 0 1 10.989 0h10.666A2.347 2.347 0 0 1 24 2.345v10.664a5.056 5.056 0 0 1-1.473 3.554l-5.965 5.965A5.017 5.017 0 0 1 13.007 24v-.003H2.345Zm8.969-6.854H5.486v1.371h5.828v-1.371ZM3.963 6.514h13.523v13.519l4.257-4.257a3.936 3.936 0 0 0 1.146-2.767V2.345c0-.678-.552-1.234-1.234-1.234H10.989a3.897 3.897 0 0 0-2.767 1.145L3.963 6.514Zm-.192.192L2.256 8.22a3.944 3.944 0 0 0-1.145 2.768v10.664c0 .678.552 1.234 1.234 1.234h10.666a3.9 3.9 0 0 0 2.767-1.146l1.512-1.511H3.771V6.706Z"
  },
  {
    "id": "avast",
    "match": [
      "avast"
    ],
    "name": "Avast",
    "color": "#FF7800",
    "bg": "linear-gradient(135deg, #FF7800, #CC5200)",
    "shadow": "rgba(255, 120, 0, 0.35)",
    "path": "M10.2941 2.991a3.0286 3.0286 0 0 1 4.4499 1.2039l7.0018 14.8042a11.937 11.937 0 0 0 2.2539-6.9131C24.0464 5.4569 18.7112.047 12.0834.0004 5.4556-.0463.047 5.2889.0004 11.9167a11.9356 11.9356 0 0 0 2.2213 7.0344l.2813-.0613 4.5692-1.008c.1287-.0286.1967.1454.084.2127L3.3736 20.337a11.9563 11.9563 0 0 0 8.5431 3.6625c3.76.0267 7.1258-1.68 9.3444-4.3705L9.8095 7.5735a3.0272 3.0272 0 0 1 .4846-4.5826zm2.1493 13.6089-7.3731.64a1.302 1.302 0 1 1 .1866-2.5666l7.2031 1.6972c.1287.0314.114.2174-.0166.2294zM9.03 10.116l8.9404 7.2324c.102.0827.01.2447-.1133.198L7.1035 13.4713a1.9593 1.9593 0 1 1 1.9266-3.3552z"
  },
  {
    "id": "mcafee",
    "match": [
      "mcafee"
    ],
    "name": "McAfee",
    "color": "#C01818",
    "bg": "linear-gradient(135deg, #C01818, #870E0E)",
    "shadow": "rgba(192, 24, 24, 0.35)",
    "path": "M12 4.8233L1.5793 0v19.1767L12 24l10.4207-4.8233V0zm6.172 11.626l-6.143 2.8428-6.1438-2.8429V6.6894l6.1439 2.8418 6.1429-2.8418z"
  },
  {
    "id": "ilovepdf",
    "match": [
      "ilovepdf"
    ],
    "name": "iLovePDF",
    "color": "#E5322D",
    "bg": "linear-gradient(135deg, #E5322D, #A81B17)",
    "shadow": "rgba(229, 50, 45, 0.35)",
    "path": "M15.374 2.094c-1.347.65-2.356 1.744-3.094 2.985C11.095 3.087 9.21 1.47 6.356 1.47 3.501 1.47 0 3.894 0 7.987c0 4.145 3.458 6.109 5.171 7.218 1.831 1.185 4.955 3.339 7.11 7.325 2.154-3.986 5.278-6.14 7.109-7.325 1.287-.834 3.56-2.151 4.61-4.514Zm-.104 8.832V3.138l7.788 7.788H15.27z"
  },
  {
    "id": "autodesk",
    "match": [
      "autodesk"
    ],
    "name": "Autodesk",
    "color": "#0696D7",
    "bg": "linear-gradient(135deg, #0696D7, #025B84)",
    "shadow": "rgba(6, 150, 215, 0.35)",
    "path": "m.129 20.202 14.7-9.136h7.625c.235 0 .445.188.445.445 0 .21-.092.305-.21.375l-7.222 4.323c-.47.283-.633.845-.633 1.265l-.008 2.725H24V4.362a.561.561 0 0 0-.585-.562h-8.752L0 12.893V20.2h.129z"
  },
  {
    "id": "xai",
    "match": [
      "grok",
      "xai"
    ],
    "name": "xAI Grok",
    "color": "#FFFFFF",
    "bg": "linear-gradient(135deg, #2A2A2A, #000000)",
    "shadow": "rgba(0, 0, 0, 0.35)",
    "path": "M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z"
  },
  {
    "id": "elevenlabs",
    "match": [
      "elevenlabs"
    ],
    "name": "ElevenLabs",
    "color": "#FFFFFF",
    "bg": "linear-gradient(135deg, #333333, #111111)",
    "shadow": "rgba(0, 0, 0, 0.35)",
    "path": "M4.6035 0v24h4.9317V0zm9.8613 0v24h4.9317V0z"
  },
  {
    "id": "warp",
    "match": [
      "warp"
    ],
    "name": "Warp",
    "color": "#01A4FF",
    "bg": "linear-gradient(135deg, #01A4FF, #0070B0)",
    "shadow": "rgba(1, 164, 255, 0.35)",
    "path": "M12.035 2.723h9.253A2.712 2.712 0 0 1 24 5.435v10.529a2.712 2.712 0 0 1-2.712 2.713H8.047Zm-1.681 2.6L6.766 19.677h5.598l-.399 1.6H2.712A2.712 2.712 0 0 1 0 18.565V8.036a2.712 2.712 0 0 1 2.712-2.712Z"
  },
  {
    "id": "lovable",
    "match": [
      "lovable",
      "loveable"
    ],
    "name": "Lovable",
    "color": "#FE4230",
    "bg": "linear-gradient(135deg, #1F1929, #0D0A14)",
    "border": "1px solid rgba(254, 66, 48, 0.25)",
    "shadow": "rgba(254, 66, 48, 0.35)",
    "imgSrc": "assets/icons/lovable.svg",
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 1010 1024"
  },
  {
    "id": "kimi",
    "match": [
      "kimi",
      "moonshot",
      "kimi ai",
      "api kimi"
    ],
    "name": "Kimi",
    "color": "#4F46E5",
    "bg": "linear-gradient(135deg, #4F46E5, #312E81)",
    "shadow": "rgba(79, 70, 229, 0.35)",
    "imgSrc": "assets/icons/kimi.svg",
    "imgFull": true,
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 192 192",
    "path": "M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4L12 2z"
  },
  {
    "id": "qwen",
    "match": [
      "qwen",
      "alibaba qwen",
      "tongyi qwen",
      "qwen ai"
    ],
    "name": "Qwen",
    "color": "#615CED",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(97, 92, 237, 0.22)",
    "shadow": "rgba(97, 92, 237, 0.25)",
    "imgSrc": "assets/icons/qwen.svg",
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 64 64",
    "path": "M12 2.5L20.2 7.2v9.6L12 21.5l-8.2-4.7V7.2L12 2.5zm0 2.3L5.8 8.3v7.4L12 19.2l6.2-3.5V8.3L12 4.8z"
  },
  {
    "id": "gamma",
    "match": [
      "gamma",
      "gamma ai"
    ],
    "name": "Gamma",
    "color": "#8B5CF6",
    "bg": "linear-gradient(135deg, #8B5CF6, #6D28D9)",
    "shadow": "rgba(139, 92, 246, 0.35)",
    "path": "M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"
  },
  {
    "id": "pocketfm",
    "match": [
      "pocket fm",
      "pocket"
    ],
    "name": "Pocket FM",
    "color": "#F95738",
    "bg": "linear-gradient(135deg, #F95738, #C73E24)",
    "shadow": "rgba(249, 87, 56, 0.35)",
    "path": "M12 3a9 9 0 0 0-9 9v7c0 1.66 1.34 3 3 3h1a2 2 0 0 0 2-2v-5a2 2 0 0 0-2-2H5v-1a7 7 0 0 1 14 0v1h-2a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2h1c1.66 0 3-1.34 3-3v-7a9 9 0 0 0-9-9z"
  },
  {
    "id": "hma",
    "match": [
      "hma",
      "hidemyass"
    ],
    "name": "HMA VPN",
    "color": "#FFB800",
    "bg": "linear-gradient(135deg, #FFB800, #D49B00)",
    "shadow": "rgba(255, 184, 0, 0.35)",
    "textColor": "#000000",
    "path": "M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-1 6.5a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0zm5 9.5H8v-1.5c0-1.67 3.33-2.5 5-2.5s5 .83 5 2.5V17z"
  },
  {
    "id": "wordwall",
    "match": [
      "wordwall"
    ],
    "name": "Wordwall",
    "color": "#0072CE",
    "bg": "linear-gradient(135deg, #0072CE, #004D8C)",
    "shadow": "rgba(0, 114, 206, 0.35)",
    "path": "M3 3h8v8H3V3zm10 0h8v8h-8V3zM3 13h8v8H3v-8zm10 0h8v8h-8v-8zM5 5v4h4V5H5zm10 0v4h4V5h-4zM5 15v4h4v-4H5zm10 0v4h4v-4h-4z"
  },
  {
    "id": "quillbot",
    "match": [
      "quillbot"
    ],
    "name": "QuillBot",
    "color": "#45C740",
    "bg": "linear-gradient(135deg, #45C740, #32AE2D)",
    "shadow": "rgba(69, 199, 64, 0.45)",
    "viewBox": "0 0 48 48",
    "svgHtml": "<polygon points='24,5 29,10 26.5,10 26.5,13.5 24,15 21.5,13.5 21.5,10 19,10' fill='#171C17'/><rect x='22.5' y='14' width='3' height='4' rx='1' fill='#171C17'/><rect x='9' y='18' width='30' height='22' rx='6' fill='#171C17'/><circle cx='17.5' cy='28.5' r='3.75' fill='#45C740'/><circle cx='30.5' cy='28.5' r='3.75' fill='#45C740'/>",
    "path": "M20.41 3.59a3.5 3.5 0 0 0-4.95 0L3.71 15.34a1.5 1.5 0 0 0-.41.83L2.05 21.4a.75.75 0 0 0 .91.91l5.23-1.25a1.5 1.5 0 0 0 .83-.41L20.41 8.54a3.5 3.5 0 0 0 0-4.95zm-6.01 2.47l2.47 2.47-1.41 1.41-2.47-2.47 1.41-1.41zm-7.78 12.02l-2.07.49.49-2.07 7.07-7.07 1.58 1.58-7.07 7.07z"
  },
  {
    "id": "cloudflare",
    "match": [
      "cloudflare",
      "1.1.1.1"
    ],
    "name": "Cloudflare",
    "color": "#F38020",
    "bg": "linear-gradient(135deg, #28211B, #120E0B)",
    "shadow": "rgba(243, 128, 32, 0.45)",
    "viewBox": "0 0 24 24",
    "svgHtml": "<path d='M16.5088 16.8447c.1475-.5068.0908-.9707-.1553-1.3154-.2246-.3164-.6045-.499-1.0615-.5205l-8.6592-.1123a.1559.1559 0 0 1-.1333-.0713c-.0283-.042-.0351-.0986-.021-.1553.0278-.084.1123-.1484.2036-.1562l8.7359-.1123c1.0351-.0489 2.1601-.8868 2.5537-1.9136l.499-1.3013c.0215-.0561.0293-.1128.0147-.168-.5625-2.5463-2.835-4.4453-5.5499-4.4453-2.5039 0-4.6284 1.6177-5.3876 3.8614-.4927-.3658-1.1187-.5625-1.794-.499-1.2026.119-2.1665 1.083-2.2861 2.2856-.0283.31-.0069.6128.0635.894C1.5683 13.171 0 14.7754 0 16.752c0 .1748.0142.3515.0352.5273.0141.083.0844.1475.1689.1475h15.9814c.0909 0 .1758-.0645.2032-.1553l.12-.4268z' fill='#F38020'/><path d='M19.2656 11.2813c-.0771 0-.1611 0-.2383.0112-.0566 0-.1054.0415-.127.0976l-.3378 1.1744c-.1475.5068-.0918.9707.1543 1.3164.2256.3164.6055.498 1.0625.5195l1.8437.1133c.0557 0 .1055.0263.1329.0703.0283.043.0351.1074.0214.1562-.0283.084-.1132.1485-.204.1553l-1.921.1123c-1.041.0488-2.1582.8867-2.5527 1.914l-.1406.3585c-.0283.0713.0215.1416.0986.1416h6.5977c.0771 0 .1474-.0489.169-.126.1122-.4082.1757-.837.1757-1.2803 0-2.6025-2.125-4.727-4.7344-4.727' fill='#FAAD3F'/>",
    "path": "M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z"
  },
  {
    "id": "scribd",
    "match": [
      "scribd",
      "scrib"
    ],
    "name": "Scribd",
    "color": "#1E7B85",
    "bg": "linear-gradient(135deg, #1E7B85, #115057)",
    "shadow": "rgba(30, 123, 133, 0.35)",
    "viewBox": "0 0 384 512",
    "path": "M42.3 252.7c-16.1-19-24.7-45.9-24.8-79.9 0-100.4 75.2-153.1 167.2-153.1 98.6-1.6 156.8 49 184.3 70.6l-50.5 72.1-37.3-24.6 26.9-38.6c-36.5-24-79.4-36.5-123-35.8-50.7-.8-111.7 27.2-111.7 76.2 0 18.7 11.2 20.7 28.6 15.6 23.3-5.3 41.9.6 55.8 14 26.4 24.3 23.2 67.6-.7 91.9-29.2 29.5-85.2 27.3-114.8-8.4zm317.7 5.9c-15.5-18.8-38.9-29.4-63.2-28.6-38.1-2-71.1 28-70.5 67.2-.7 16.8 6 33 18.4 44.3 14.1 13.9 33 19.7 56.3 14.4 17.4-5.1 28.6-3.1 28.6 15.6 0 4.3-.5 8.5-1.4 12.7-16.7 40.9-59.5 64.4-121.4 64.4-51.9.2-102.4-16.4-144.1-47.3l33.7-39.4-35.6-27.4L0 406.3l15.4 13.8c52.5 46.8 120.4 72.5 190.7 72.2 51.4 0 94.4-10.5 133.6-44.1 57.1-51.4 54.2-149.2 20.3-189.6z"
  },
  {
    "id": "peacock",
    "match": [
      "peacock",
      "peaccock"
    ],
    "name": "Peacock",
    "color": "#00A651",
    "bg": "#000000",
    "border": "1px solid rgba(0, 166, 81, 0.3)",
    "shadow": "rgba(0, 166, 81, 0.35)",
    "imgSrc": "assets/icons/peacock.svg",
    "imgFull": true,
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 24 24",
    "path": "M14.8281 4.6055c-1.4058.0067-2.5666 1.2083-2.416 2.7851h1.08s.5026-.0062.6485.338c0 0-1.594.6128-1.4668 1.6093l.9922 7.3281 3.4727-8.4316c.5296-1.279-.0616-3.1668-1.6973-3.5567a2.5497 2.5497 0 0 0-.6133-.0722zm-5.6426.002a2.5551 2.5551 0 0 0-.627.0722c-1.6356.3878-2.2268 2.2757-1.6972 3.5566l3.4727 8.4317 1.2422-9.1582c.2194-1.629-.9564-2.8876-2.3907-2.9024zM4.293 8.3104c-.5719.0213-1.1298.2465-1.5586.6583-.803.7737-1.4275 2.8792.371 4.1562l6.9532 4.9258-3.334-8.0762c-.4878-1.1698-1.4785-1.6994-2.4316-1.664zm15.2715 0c-.9075.0203-1.8246.5528-2.2891 1.6641l-3.332 8.0762 6.953-4.9258c1.7987-1.275 1.172-3.3825.3692-4.1563-.4638-.446-1.0802-.672-1.7011-.6582zm1.9394 5.7872c-.4523.0075-.9351.1573-1.42.502l-6.7694 4.7948h8.0253c1.8734 0 3.0648-1.5828 2.5332-3.4843-.2595-.9264-1.2131-1.8318-2.369-1.8125zm-19.0078.002C1.3405 14.081.3879 14.9851.127 15.9101c-.5316 1.9015.6597 3.4843 2.5332 3.4843h8.0253L3.916 14.5996c-.4848-.344-.9677-.4927-1.42-.5z"
  },
  {
    "id": "kling",
    "match": [
      "kling",
      "kling ai",
      "klingai"
    ],
    "name": "KlingAI",
    "color": "#FF0055",
    "bg": "linear-gradient(135deg, #FF0055, #990033)",
    "shadow": "rgba(255, 0, 85, 0.35)",
    "path": "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 14.5v-9l6 4.5-6 4.5z"
  },
  {
    "id": "magicpatterns",
    "match": [
      "magic patterns",
      "magic"
    ],
    "name": "Magic Patterns",
    "color": "#6366F1",
    "bg": "linear-gradient(135deg, #6366F1, #4338CA)",
    "shadow": "rgba(99, 102, 241, 0.35)",
    "path": "M7.5 5.6L5 7 6.4 4.5 5 2l2.5 1.4L10 2 8.6 4.5 10 7 7.5 5.6zm12 9.8l-1.4 2.5 2.5 1.4L18 22l1.4-2.5L22 18l-2.5-1.4L18 14l-1.4 2.5L14 18l2.5 1.4zm-4.3-5.2l-9.9 9.9c-.4.4-1 .4-1.4 0l-1.4-1.4c-.4-.4-.4-1 0-1.4l9.9-9.9c.4-.4 1-.4 1.4 0l1.4 1.4c.4.4.4 1 0 1.4z"
  },
  {
    "id": "mobbin",
    "match": [
      "mobbin"
    ],
    "name": "Mobbin",
    "color": "#0A84FF",
    "bg": "linear-gradient(135deg, #0A84FF, #0056B3)",
    "shadow": "rgba(10, 132, 255, 0.35)",
    "path": "M17 1H7c-1.1 0-2 .9-2 2v18c0 1.1.9 2 2 2h10c1.1 0 2-.9 2-2V3c0-1.1-.9-2-2-2zm0 18H7V5h10v14zm-5 3c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1z"
  },
  {
    "id": "brainfm",
    "match": [
      "brain.fm",
      "brain"
    ],
    "name": "Brain.fm",
    "color": "#00D2FF",
    "bg": "linear-gradient(135deg, #00D2FF, #0078FF)",
    "shadow": "rgba(0, 210, 255, 0.35)",
    "stroke": true,
    "path": "M12 3v18m-4-14v10m-4-6v2m12-10v14m4-10v6"
  },
  {
    "id": "customerio",
    "match": [
      "customer.io",
      "customer"
    ],
    "name": "Customer.io",
    "color": "#F43F5E",
    "bg": "linear-gradient(135deg, #F43F5E, #BE123C)",
    "shadow": "rgba(244, 63, 94, 0.35)",
    "path": "M20 2H4c-1.1 0-1.99.9-1.99 2L2 22l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-9 12l-4-4 1.41-1.41L11 11.17l6.59-6.59L19 6l-8 8z"
  },
  {
    "id": "finai",
    "match": [
      "fin ai",
      "intercom"
    ],
    "name": "Fin AI",
    "color": "#6AFDEF",
    "bg": "linear-gradient(135deg, #0052FF, #0033A0)",
    "shadow": "rgba(0, 82, 255, 0.35)",
    "path": "M21 0H3C1.343 0 0 1.343 0 3v18c0 1.658 1.343 3 3 3h18c1.658 0 3-1.342 3-3V3c0-1.657-1.342-3-3-3zm-5.801 4.399c0-.44.36-.8.802-.8.44 0 .8.36.8.8v10.688c0 .442-.36.801-.8.801-.443 0-.802-.359-.802-.801V4.399zM11.2 3.994c0-.44.357-.799.8-.799s.8.359.8.799v11.602c0 .44-.357.8-.8.8s-.8-.36-.8-.8V3.994zm-4 .405c0-.44.359-.8.799-.8.443 0 .802.36.802.8v10.688c0 .442-.36.801-.802.801-.44 0-.799-.359-.799-.801V4.399zM3.199 6c0-.442.36-.8.802-.8.44 0 .799.358.799.8v7.195c0 .441-.359.8-.799.8-.443 0-.802-.36-.802-.8V6zM20.52 18.202c-.123.105-3.086 2.593-8.52 2.593-5.433 0-8.397-2.486-8.521-2.593-.335-.288-.375-.792-.086-1.128.285-.334.79-.375 1.125-.09.047.041 2.693 2.211 7.481 2.211 4.848 0 7.456-2.186 7.479-2.207.334-.289.839-.25 1.128.086.289.336.25.84-.086 1.128zm.281-5.007c0 .441-.36.8-.801.8-.441 0-.801-.36-.801-.8V6c0-.442.361-.8.801-.8.441 0 .801.357.801.8v7.195z"
  },
  {
    "id": "winksmile",
    "match": [
      "wink smile",
      "wink"
    ],
    "name": "Wink Smile",
    "color": "#EC4899",
    "bg": "linear-gradient(135deg, #EC4899, #BE185D)",
    "shadow": "rgba(236, 72, 153, 0.35)",
    "path": "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-3 8c.83 0 1.5-.67 1.5-1.5S9.83 7 9 7s-1.5.67-1.5 1.5S8.17 10 9 10zm6 0c.83 0 1.5-.67 1.5-1.5S15.83 7 15 7s-1.5.67-1.5 1.5.67 1.5 1.5 1.5zm-3 7.5c-2.33 0-4.31-1.46-5.11-3.5h10.22c-.8 2.04-2.78 3.5-5.11 3.5z"
  },
  {
    "id": "readwise",
    "match": [
      "readwise"
    ],
    "name": "Readwise",
    "color": "#F59E0B",
    "bg": "linear-gradient(135deg, #F59E0B, #B45309)",
    "shadow": "rgba(245, 158, 11, 0.35)",
    "path": "M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 4h5v8l-2.5-1.5L6 12V4zm12 16H6v-2h12v2zm0-4H6v-2h12v2zm0-4h-5V4h5v8z"
  },
  {
    "id": "supercut",
    "match": [
      "supercut"
    ],
    "name": "Supercut",
    "color": "#10B981",
    "bg": "linear-gradient(135deg, #10B981, #047857)",
    "shadow": "rgba(16, 185, 129, 0.35)",
    "path": "M18 4l2 4h-3l-2-4h-2l2 4h-3l-2-4H8l2 4H7L5 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V4h-4z"
  },
  {
    "id": "deepseek",
    "match": [
      "deepseek"
    ],
    "name": "DeepSeek API",
    "color": "#0066FF",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(0, 102, 255, 0.22)",
    "shadow": "rgba(0, 102, 255, 0.25)",
    "imgSrc": "assets/icons/deepseek.svg",
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 24 24",
    "svgHtml": "<path d='M3 13c0-3.5 3-6 7.5-6 5.5 0 8.5 3.5 8.5 6 0 2.5-2 4-5 4-2.5 0-3.5-1-5.5-1-1.5 0-2.5.5-3.5 1.5C3.8 16.5 3 14.8 3 13z' fill='#0066FF'/><circle cx='8' cy='11' r='1.2' fill='#FFFFFF'/><path d='M19 13c1.5-1 2.5-.5 3-2-1 0-2 .5-3 1.5z' fill='#0066FF'/>"
  },
  {
    "id": "cursor",
    "match": [
      "cursor"
    ],
    "name": "Cursor API",
    "color": "#000000",
    "bg": "#0F0F11",
    "border": "1px solid rgba(255, 255, 255, 0.18)",
    "shadow": "rgba(0, 0, 0, 0.4)",
    "iconSize": 20,
    "viewBox": "0 0 24 24",
    "svgHtml": "<polygon points='12,2 21,7 21,17 12,22 3,17 3,7' fill='none' stroke='#FFFFFF' stroke-width='1.8'/><line x1='12' y1='2' x2='12' y2='12' stroke='#FFFFFF' stroke-width='1.8'/><line x1='12' y1='12' x2='21' y2='7' stroke='#FFFFFF' stroke-width='1.8'/><line x1='12' y1='12' x2='3' y2='7' stroke='#FFFFFF' stroke-width='1.8'/>"
  },
  {
    "id": "discord",
    "match": [
      "discord"
    ],
    "name": "Discord",
    "color": "#5865F2",
    "bg": "#5865F2",
    "shadow": "rgba(88, 101, 242, 0.35)",
    "textColor": "#FFFFFF",
    "path": "M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.929 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.894.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"
  },
  {
    "id": "video_ai",
    "match": [
      "video ai"
    ],
    "name": "Video AI",
    "color": "#E50914",
    "bg": "#000000",
    "border": "1px solid rgba(229, 9, 20, 0.3)",
    "shadow": "rgba(213, 0, 0, 0.35)",
    "textColor": "#FF1744",
    "iconSize": 22,
    "viewBox": "0 0 24 24",
    "svgHtml": "<polygon points='8,5 19,12 8,19' fill='none' stroke='#FF1744' stroke-width='2' stroke-linejoin='round'/><circle cx='12' cy='12' r='10' fill='none' stroke='#FF1744' stroke-width='1.5' stroke-dasharray='4 2'/>"
  },
  {
    "id": "ai_tools",
    "match": [
      "ai tools"
    ],
    "name": "AI Tools",
    "color": "#0284C7",
    "bg": "linear-gradient(135deg, #38BDF8, #0284C7)",
    "shadow": "rgba(2, 132, 199, 0.35)",
    "textColor": "#FFFFFF",
    "viewBox": "0 0 24 24",
    "svgHtml": "<path d='M12 2l2.4 5.6L20 10l-4.4 4.2 1.2 6-4.8-3.2-4.8 3.2 1.2-6L4 10l5.6-2.4z' fill='#FFFFFF'/><circle cx='19' cy='4' r='1.5' fill='#FFFFFF'/><circle cx='4' cy='18' r='1.5' fill='#FFFFFF'/>"
  },
  {
    "id": "vpn_badge",
    "match": [
      "vpn"
    ],
    "name": "VPN",
    "color": "#111827",
    "bg": "#111827",
    "border": "1px solid rgba(255, 255, 255, 0.18)",
    "shadow": "rgba(17, 24, 39, 0.35)",
    "textColor": "#FFFFFF",
    "viewBox": "0 0 24 24",
    "svgHtml": "<rect x='2' y='5' width='20' height='14' rx='4' fill='none' stroke='#FFFFFF' stroke-width='1.8'/><text x='12' y='14.5' font-family='system-ui, sans-serif' font-size='7' font-weight='800' fill='#FFFFFF' text-anchor='middle' letter-spacing='0.5'>VPN</text>"
  },
  {
    "id": "security_cat",
    "match": [
      "security"
    ],
    "name": "Security",
    "color": "#0284C7",
    "bg": "linear-gradient(135deg, #38BDF8, #0284C7)",
    "shadow": "rgba(2, 132, 199, 0.35)",
    "textColor": "#FFFFFF",
    "viewBox": "0 0 24 24",
    "svgHtml": "<path d='M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3z' fill='#0284C7'/><path d='M12 3.2L5.5 5.6v5.5c0 4.2 2.8 8.1 6.5 9.1 3.7-1 6.5-4.9 6.5-9.1V5.6L12 3.2z' fill='#38BDF8'/><polyline points='9 11.5 11 13.5 15.5 9' fill='none' stroke='#FFFFFF' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/>"
  },
  {
    "id": "social_cat",
    "match": [
      "social"
    ],
    "name": "Social",
    "color": "#0A66C2",
    "bg": "#0A66C2",
    "shadow": "rgba(10, 102, 194, 0.35)",
    "textColor": "#FFFFFF",
    "viewBox": "0 0 24 24",
    "svgHtml": "<rect width='24' height='24' rx='4' fill='#0A66C2'/><text x='12' y='16.5' font-family='system-ui, sans-serif' font-size='13' font-weight='800' fill='#FFFFFF' text-anchor='middle'>in</text>"
  },
  {
    "id": "games_cat",
    "match": [
      "games"
    ],
    "name": "Games",
    "color": "#107C10",
    "bg": "#107C10",
    "shadow": "rgba(16, 124, 16, 0.35)",
    "textColor": "#FFFFFF",
    "viewBox": "0 0 24 24",
    "svgHtml": "<path d='M21 6H3c-1.1 0-2 .9-2 2v8c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-10 7H8v3H6v-3H3v-2h3V8h2v3h3v2zm4.5 2c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm3-3c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z' fill='#FFFFFF'/>"
  }
  ,
  {
    "id": "airtable",
    "match": [
      "airtable"
    ],
    "name": "Airtable",
    "color": "#18BFFF",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(24, 191, 255, 0.22)",
    "shadow": "rgba(24, 191, 255, 0.25)",
    "imgSrc": "assets/icons/airtable.svg",
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 48 48"
  },
  {
    "id": "elevenreader",
    "match": [
      "elevenreader",
      "eleven reader"
    ],
    "name": "ElevenReader",
    "color": "#000000",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(0, 0, 0, 0.15)",
    "shadow": "rgba(0, 0, 0, 0.2)",
    "imgSrc": "assets/icons/elevenreader.svg",
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 256 256"
  },
  {
    "id": "flux",
    "match": [
      "flux",
      "flux ai"
    ],
    "name": "Flux",
    "color": "#000000",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(0, 0, 0, 0.15)",
    "shadow": "rgba(0, 0, 0, 0.2)",
    "imgSrc": "assets/icons/flux.svg",
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 256 256"
  },
  {
    "id": "framer",
    "match": [
      "framer"
    ],
    "name": "Framer",
    "color": "#0055FF",
    "bg": "#0055FF",
    "border": "1px solid rgba(0, 85, 255, 0.3)",
    "shadow": "rgba(0, 85, 255, 0.35)",
    "imgSrc": "assets/icons/framer.svg",
    "imgFull": true,
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 180 180"
  },
  {
    "id": "freepik",
    "match": [
      "freepik"
    ],
    "name": "Freepik",
    "color": "#0D47A1",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(13, 71, 161, 0.2)",
    "shadow": "rgba(13, 71, 161, 0.25)",
    "imgSrc": "assets/icons/freepik.svg",
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 180 180"
  },
  {
    "id": "google",
    "match": [
      "google"
    ],
    "name": "Google",
    "color": "#4285F4",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(66, 133, 244, 0.2)",
    "shadow": "rgba(66, 133, 244, 0.25)",
    "imgSrc": "assets/icons/google.svg",
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 32 32"
  },
  {
    "id": "grammarly",
    "match": [
      "grammarly"
    ],
    "name": "Grammarly",
    "color": "#15C39A",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(21, 195, 154, 0.25)",
    "shadow": "rgba(21, 195, 154, 0.3)",
    "imgSrc": "assets/icons/grammarly.svg",
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 48 48"
  },
  {
    "id": "heygen",
    "match": [
      "heygen"
    ],
    "name": "HeyGen",
    "color": "#6366F1",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(99, 102, 241, 0.25)",
    "shadow": "rgba(99, 102, 241, 0.3)",
    "imgSrc": "assets/icons/heygen.svg",
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 48 48"
  },
  {
    "id": "higgsfield",
    "match": [
      "higgsfield"
    ],
    "name": "Higgsfield",
    "color": "#111827",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(0, 0, 0, 0.15)",
    "shadow": "rgba(0, 0, 0, 0.2)",
    "imgSrc": "assets/icons/higgsfield.svg",
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 48 48"
  },
  {
    "id": "icloud",
    "match": [
      "icloud"
    ],
    "name": "iCloud",
    "color": "#3699FF",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(54, 153, 255, 0.2)",
    "shadow": "rgba(54, 153, 255, 0.25)",
    "imgSrc": "assets/icons/icloud.svg",
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 180 180"
  },
  {
    "id": "ipvanish",
    "match": [
      "ipvanish"
    ],
    "name": "IPVanish",
    "color": "#7CB342",
    "bg": "linear-gradient(135deg, #1C242B, #0E1216)",
    "border": "1px solid rgba(124, 179, 66, 0.3)",
    "shadow": "rgba(124, 179, 66, 0.35)",
    "imgSrc": "assets/icons/ipvanish.svg",
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 192 192"
  },
  {
    "id": "kiro",
    "match": [
      "kiro"
    ],
    "name": "Kiro",
    "color": "#6366F1",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(99, 102, 241, 0.2)",
    "shadow": "rgba(99, 102, 241, 0.25)",
    "imgSrc": "assets/icons/kiro.svg",
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 256 256"
  },
  {
    "id": "krea",
    "match": [
      "krea",
      "krea ai",
      "kreaai"
    ],
    "name": "KREA",
    "color": "#000000",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(0, 0, 0, 0.15)",
    "shadow": "rgba(0, 0, 0, 0.2)",
    "imgSrc": "assets/icons/krea.svg",
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 64 64"
  },
  {
    "id": "manus",
    "match": [
      "manus"
    ],
    "name": "Manus",
    "color": "#111827",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(0, 0, 0, 0.15)",
    "shadow": "rgba(0, 0, 0, 0.2)",
    "imgSrc": "assets/icons/manus.svg",
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 256 256"
  },
  {
    "id": "muse",
    "match": [
      "muse",
      "muse ai",
      "muse_ai"
    ],
    "name": "Muse",
    "color": "#6366F1",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(99, 102, 241, 0.2)",
    "shadow": "rgba(99, 102, 241, 0.25)",
    "imgSrc": "assets/icons/muse_ai.svg",
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 128 128"
  },
  {
    "id": "n8n",
    "match": [
      "n8n"
    ],
    "name": "N8N",
    "color": "#EA4B71",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(234, 75, 113, 0.25)",
    "shadow": "rgba(234, 75, 113, 0.3)",
    "imgSrc": "assets/icons/n8n.svg",
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 48 48"
  },
  {
    "id": "openart",
    "match": [
      "openart",
      "open art"
    ],
    "name": "OpenArt",
    "color": "#7C3AED",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(124, 58, 237, 0.25)",
    "shadow": "rgba(124, 58, 237, 0.3)",
    "imgSrc": "assets/icons/openart.svg",
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 192 192"
  },
  {
    "id": "perplexity",
    "match": [
      "perplexity"
    ],
    "name": "Perplexity",
    "color": "#20B2AA",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(32, 178, 170, 0.25)",
    "shadow": "rgba(32, 178, 170, 0.3)",
    "imgSrc": "assets/icons/perplexity.svg",
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 256 256"
  },
  {
    "id": "pixverse",
    "match": [
      "pixverse"
    ],
    "name": "Pixverse",
    "color": "#7C3AED",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(124, 58, 237, 0.25)",
    "shadow": "rgba(124, 58, 237, 0.3)",
    "imgSrc": "assets/icons/pixverse.svg",
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 256 256"
  },
  {
    "id": "quizlet",
    "match": [
      "quizlet"
    ],
    "name": "Quizlet",
    "color": "#3CCF94",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(60, 207, 148, 0.25)",
    "shadow": "rgba(60, 207, 148, 0.3)",
    "imgSrc": "assets/icons/quizlet.svg",
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 180 181"
  },
  {
    "id": "seedance",
    "match": [
      "seedance"
    ],
    "name": "Seedance",
    "color": "#10B981",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(16, 185, 129, 0.25)",
    "shadow": "rgba(16, 185, 129, 0.3)",
    "imgSrc": "assets/icons/seedance.svg",
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 48 48"
  },
  {
    "id": "shield_vpn",
    "match": [
      "hotspot shield",
      "hotspot",
      "shield vpn",
      "shield_vpn"
    ],
    "name": "Hotspot Shield",
    "color": "#0084FF",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(0, 132, 255, 0.25)",
    "shadow": "rgba(0, 132, 255, 0.3)",
    "imgSrc": "assets/icons/shield_vpn.svg",
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 96 96"
  },
  {
    "id": "veo",
    "match": [
      "veo",
      "veo ultra",
      "google veo"
    ],
    "name": "Veo",
    "color": "#1A73E8",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(26, 115, 232, 0.25)",
    "shadow": "rgba(26, 115, 232, 0.3)",
    "imgSrc": "assets/icons/veo.svg",
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 192 192"
  },
  {
    "id": "vidiq",
    "match": [
      "vidiq"
    ],
    "name": "Vidiq",
    "color": "#00B4D8",
    "bg": "#FFFFFF",
    "border": "1px solid rgba(0, 180, 216, 0.25)",
    "shadow": "rgba(0, 180, 216, 0.3)",
    "imgSrc": "assets/icons/vidiq.svg",
    "iconSize": 28,
    "heroIconSize": 42,
    "viewBox": "0 0 180 180"
  }
];

function resolveBrandAssetUrl(url) {
  if (!url) return '';
  let clean = String(url).trim();
  if (clean.startsWith('data:') || clean.startsWith('blob:') || clean.startsWith('http://') || clean.startsWith('https://')) {
    return clean;
  }
  if (clean.startsWith('icons/')) {
    clean = 'assets/' + clean;
  } else if (clean.startsWith('/icons/')) {
    clean = '/assets' + clean;
  }
  if (typeof window !== 'undefined' && window.location && window.location.protocol === 'file:') {
    return clean.replace(/^\/+/, '');
  }
  return clean.startsWith('/') ? clean : '/' + clean;
}

function normalizeBrand(rawBrand, productName) {
  if (!rawBrand && !productName) return '';
  let b = typeof rawBrand === 'object' ? (rawBrand.brand || rawBrand.name || '') : String(rawBrand || '');
  b = b.trim();
  const lower = b.toLowerCase();
  const nameLower = (typeof productName === 'string' ? productName : (typeof rawBrand === 'object' ? rawBrand.name : '') || '').toLowerCase();
  const context = (lower + ' ' + nameLower).trim();

  // If brand is generic 'api', infer from context / product name
  if (lower === 'api' || lower === 'api key' || lower === 'api tokens') {
    if (context.includes('qwen')) return 'Qwen';
    if (context.includes('codex')) return 'Codex';
    if (context.includes('kimi')) return 'Kimi';
    if (context.includes('claude') || context.includes('anthropic')) return 'Claude';
    if (context.includes('chatgpt') || context.includes('openai')) return 'ChatGPT';
    if (context.includes('deepseek')) return 'DeepSeek';
    if (context.includes('cursor')) return 'Cursor';
    return '';
  }

  if (lower === 'amazon' || lower === 'amazon prime' || lower === 'amazon prime video' || lower === 'prime video' || lower === 'primevideo') {
    return 'Amazon';
  }
  if (lower === 'apple' || lower === 'apple tv' || lower === 'apple tv+' || lower === 'appletv' || lower === 'appletv+' || lower === 'apple tv plus') {
    return 'Apple TV+';
  }
  if (lower === 'gemini' || lower === 'google gemini' || lower === 'google ai' || lower === 'gmail' || lower === 'google') {
    return 'Gemini';
  }
  if (lower === 'hma' || lower === 'hma vpn' || lower === 'hidemyass' || lower === 'hidemyass vpn') {
    return 'HMA VPN';
  }
  if (lower === 'claude' || lower === 'anthropic' || lower === 'anthropic claude') {
    return 'Claude';
  }
  if (lower === 'capcut') {
    return 'CapCut';
  }
  if (lower === 'kling' || lower === 'kling ai' || lower === 'klingai') {
    return 'KlingAI';
  }
  if (lower === 'gamma' || lower === 'gamma ai') {
    return 'Gamma';
  }
  if (lower === 'proton' || lower === 'proton vpn' || lower === 'protonvpn') {
    return 'Proton VPN';
  }
  if (lower === 'adguard' || lower === 'adguard vpn') {
    return 'AdGuard';
  }
  if (lower === 'microsoft' || lower === 'microsoft 365' || lower === 'o365' || lower === 'office 365' || lower === 'office365') {
    return 'Microsoft';
  }
  if (lower === 'xbox' || lower === 'bethesda' || lower === 'bethesda / xbox' || lower === 'bethesda xbox' || lower === 'pc' || lower === 'pc game' || lower === 'pc game pass' || lower === 'game pass' || lower.includes('bethesda') || lower.includes('xbox') || lower.includes('game pass') || lower.includes('pc game')) {
    return 'Xbox';
  }
  if (lower === 'krea' || lower === 'krea ai' || lower === 'kreaai') {
    return 'KREA';
  }
  if (lower === 'lovable' || lower === 'loveable') {
    return 'Lovable';
  }
  if (lower === 'kimi' || lower === 'api kimi' || lower === 'kimi api') {
    return 'Kimi';
  }
  if (lower === 'qwen' || lower === 'alibaba qwen' || lower === 'tongyi qwen' || lower === 'qwen api' || lower === 'api qwen') {
    return 'Qwen';
  }
  if (lower === 'codex' || lower === 'openai codex' || lower === 'codex api' || lower === 'api codex') {
    return 'Codex';
  }
  if (lower === 'chatgpt' || lower === 'openai chatgpt' || lower === 'openai' || lower === 'gpt') {
    return 'ChatGPT';
  }
  if (lower === 'elevenreader' || lower === 'eleven reader') return 'ElevenReader';
  if (lower === 'openart' || lower === 'open art') return 'OpenArt';
  if (lower === 'flux' || lower === 'flux ai') return 'Flux';
  if (lower === 'framer') return 'Framer';
  if (lower === 'freepik') return 'Freepik';
  if (lower === 'grammarly' || lower === 'grammarly ai') return 'Grammarly';
  if (lower === 'heygen') return 'HeyGen';
  if (lower === 'higgsfield') return 'Higgsfield';
  if (lower === 'icloud') return 'iCloud';
  if (lower === 'ipvanish') return 'IPVanish';
  if (lower === 'kiro') return 'Kiro';
  if (lower === 'manus') return 'Manus';
  if (lower === 'muse' || lower === 'muse ai' || lower === 'muse_ai') return 'Muse';
  if (lower === 'n8n') return 'N8N';
  if (lower === 'peacock' || lower === 'peaccock') return 'Peacock';
  if (lower === 'perplexity') return 'Perplexity';
  if (lower === 'pixverse') return 'Pixverse';
  if (lower === 'quizlet') return 'Quizlet';
  if (lower === 'seedance') return 'Seedance';
  if (lower === 'hotspot' || lower === 'hotspot shield' || lower === 'shield vpn') return 'Hotspot';
  if (lower === 'veo' || lower === 'veo ultra') return 'Veo';
  if (lower === 'vidiq') return 'Vidiq';
  if (lower === 'airtable') return 'Airtable';

  return b;
}

const EMPTY_BRAND = {
  id: 'empty',
  name: '',
  color: 'transparent',
  bg: 'rgba(25, 13, 8, 0.04)',
  border: '1px solid rgba(25, 13, 8, 0.08)',
  shadow: 'none',
  textColor: 'transparent',
  path: '',
  svgHtml: '',
  imgSrc: null,
  isEmpty: true
};

function getBrandData(prod) {
  if (!prod) return EMPTY_BRAND;

  // Custom logo uploaded in admin
  if (prod.logoUrl || prod.logo || prod.customLogo) {
    const rawLogo = prod.logoUrl || prod.logo || prod.customLogo;
    const baseMatch = prod.iconType ? BRAND_ICON_REGISTRY.find(b => b.id.toLowerCase() === String(prod.iconType).toLowerCase()) : null;
    return {
      id: prod.iconType || 'custom',
      name: normalizeBrand(prod.brand, prod.name) || prod.name || 'Custom Brand',
      bg: baseMatch ? baseMatch.bg : '#FFFFFF',
      border: baseMatch ? (baseMatch.border || '1px solid rgba(25, 13, 8, 0.12)') : '1px solid rgba(25, 13, 8, 0.12)',
      shadow: baseMatch ? baseMatch.shadow : 'rgba(25, 13, 8, 0.12)',
      textColor: baseMatch ? (baseMatch.textColor || '#190D08') : '#190D08',
      imgSrc: rawLogo,
      imgFull: baseMatch ? !!baseMatch.imgFull : false,
      svgHtml: baseMatch ? baseMatch.svgHtml : null,
      path: baseMatch ? baseMatch.path : '',
      viewBox: baseMatch ? baseMatch.viewBox : '0 0 24 24'
    };
  }

  // Target context for strong brand identity detection
  const target = ((prod.name || '') + ' ' + (prod.id || '') + ' ' + (prod.botCategory || '') + ' ' + (prod.category || '')).toLowerCase();

  // Prioritize primary branded AI/API services to avoid generic misclassification (e.g. supplier prefix "API")
  if (target.includes('qwen')) {
    const qwen = BRAND_ICON_REGISTRY.find(b => b.id === 'qwen');
    if (qwen) return qwen;
  }
  if (target.includes('codex')) {
    const codex = BRAND_ICON_REGISTRY.find(b => b.id === 'codex');
    if (codex) return codex;
  }
  if (target.includes('chatgpt') || target.includes('openai')) {
    const gpt = BRAND_ICON_REGISTRY.find(b => b.id === 'chatgpt');
    if (gpt) return gpt;
  }
  if (target.includes('claude') || target.includes('anthropic')) {
    const claude = BRAND_ICON_REGISTRY.find(b => b.id === 'claude');
    if (claude) return claude;
  }
  if (target.includes('deepseek')) {
    const deepseek = BRAND_ICON_REGISTRY.find(b => b.id === 'deepseek');
    if (deepseek) return deepseek;
  }
  if (target.includes('cursor')) {
    const cursor = BRAND_ICON_REGISTRY.find(b => b.id === 'cursor');
    if (cursor) return cursor;
  }
  if (target.includes('kimi') || target.includes('moonshot')) {
    const kimi = BRAND_ICON_REGISTRY.find(b => b.id === 'kimi');
    if (kimi) return kimi;
  }

  // Match by iconType
  if (prod.iconType && prod.iconType !== 'cube' && prod.iconType !== 'vpn' && prod.iconType !== 'default' && prod.iconType !== 'other' && prod.iconType !== 'empty') {
    const iconKey = String(prod.iconType).toLowerCase().trim();
    const iconMatch = BRAND_ICON_REGISTRY.find(b => b.id.toLowerCase() === iconKey || (b.match && b.match.includes(iconKey)));
    if (iconMatch) return iconMatch;
  }

  // Match by brandClass
  if (prod.brandClass && prod.brandClass !== 'tile-vpn' && prod.brandClass !== 'tile-brand-default' && prod.brandClass !== 'tile-other' && prod.brandClass !== 'tile-empty') {
    const cleanClass = String(prod.brandClass).replace(/^tile-/, '').toLowerCase().trim();
    const classMatch = BRAND_ICON_REGISTRY.find(b => b.id.toLowerCase() === cleanClass);
    if (classMatch) return classMatch;
  }

  // Match by brand name
  if (prod.brand) {
    const brandLower = normalizeBrand(prod.brand, prod.name).toLowerCase().trim();
    if (brandLower) {
      const directBrand = BRAND_ICON_REGISTRY.find(b => b.id.toLowerCase() === brandLower || b.name.toLowerCase() === brandLower);
      if (directBrand) return directBrand;
      for (let i = 0; i < BRAND_ICON_REGISTRY.length; i++) {
        const b = BRAND_ICON_REGISTRY[i];
        if (!b.match) continue;
        for (let j = 0; j < b.match.length; j++) {
          if (brandLower.includes(b.match[j])) return b;
        }
      }
    }
  }

  for (let i = 0; i < BRAND_ICON_REGISTRY.length; i++) {
    const b = BRAND_ICON_REGISTRY[i];
    if (!b.match) continue;
    for (let j = 0; j < b.match.length; j++) {
      if (target.includes(b.match[j])) return b;
    }
  }

  // Empty default when icon or logo is not available
  return EMPTY_BRAND;
}

function renderBrandIcon(prod, options) {
  const opts = (typeof options === 'boolean') ? { isHero: options } : (options || {});
  const brand = getBrandData(prod);
  const isHero = !!opts.isHero;
  const boxSize = isHero ? '64px' : (opts.size ? opts.size + 'px' : '44px');
  const radius = isHero ? '16px' : (opts.radius ? opts.radius + 'px' : '12px');
  const customId = opts.id ? ' id="' + opts.id + '"' : '';
  const extraClass = opts.className ? ' ' + opts.className : '';

  // Return empty icon box if brand or logo is not available
  if (!brand || brand.isEmpty || (!brand.imgSrc && !brand.path && !brand.svgHtml)) {
    return '<div' + customId + ' class="directory-icon-box' + extraClass + '" style="background: rgba(25, 13, 8, 0.04); border: 1px solid rgba(25, 13, 8, 0.08); width: ' + boxSize + '; height: ' + boxSize + '; border-radius: ' + radius + '; display: flex; align-items: center; justify-content: center; flex-shrink: 0;"></div>';
  }

  const svgSize = isHero ? (brand.heroIconSize || 34) : (opts.iconSize || brand.iconSize || 24);
  const textColor = brand.textColor || '#FFFFFF';
  const borderStyle = brand.border ? ' border: ' + brand.border + ';' : '';
  const viewBox = brand.viewBox || '0 0 24 24';

  if (brand.imgSrc) {
    const isFull = !!brand.imgFull;
    const resolvedUrl = resolveBrandAssetUrl(brand.imgSrc);
    const imgStyle = isFull
      ? 'width: 100%; height: 100%; object-fit: cover; border-radius: inherit; pointer-events: none;'
      : 'width: ' + svgSize + 'px; height: ' + svgSize + 'px; object-fit: contain; pointer-events: none;';

    return '<div' + customId + ' class="directory-icon-box' + extraClass + '" style="background: ' + brand.bg + ';' + borderStyle + ' width: ' + boxSize + '; height: ' + boxSize + '; border-radius: ' + radius + '; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 14px ' + (brand.shadow || 'rgba(0,0,0,0.06)') + '; flex-shrink: 0; overflow: hidden; position: relative;">' +
      '<img src="' + resolvedUrl + '" alt="' + (brand.name || '') + '" style="' + imgStyle + '" loading="eager" decoding="sync" onerror="this.style.display=\'none\';" />' +
      '</div>';
  }

  const svgInner = brand.svgHtml || (brand.stroke
    ? '<path d="' + (brand.path || '') + '" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" fill="none"/>'
    : '<path d="' + (brand.path || '') + '"/>');

  return '<div' + customId + ' class="directory-icon-box' + extraClass + '" style="background: ' + brand.bg + ';' + borderStyle + ' color: ' + textColor + '; width: ' + boxSize + '; height: ' + boxSize + '; border-radius: ' + radius + '; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 14px ' + (brand.shadow || 'rgba(0,0,0,0.06)') + '; flex-shrink: 0;">' +
    '<svg width="' + svgSize + '" height="' + svgSize + '" viewBox="' + viewBox + '" fill="' + (brand.stroke ? 'none' : (brand.svgHtml ? 'none' : 'currentColor')) + '">' + svgInner + '</svg>' +
    '</div>';
}

function getAvailableBrandLogos() {
  return BRAND_ICON_REGISTRY.map(b => ({
    id: b.id,
    name: b.name,
    color: b.color,
    bg: b.bg,
    border: b.border || null,
    imgSrc: b.imgSrc || null
  }));
}

// Store categories
var OFFICIAL_CATEGORIES = [
  'ChatGPT',
  'Gemini',
  'Grok',
  'Codex API',
  'Claude',
  'Kimi',
  'Video AI',
  'ElevenLabs',
  'AI Tools',
  'Qwen API',
  'DeepSeek API',
  'Cursor API',
  'Adobe',
  'Autodesk',
  'Design',
  'Office',
  'Education',
  'Streaming',
  'Music',
  'VPN',
  'Security',
  'Games',
  'Social',
  'Discord',
  'Muse AI',
  'Lovable',
  'CapCut'
];

var CATEGORY_ICON_MAP = {
  'ChatGPT': 'chatgpt',
  'Gemini': 'gemini',
  'Grok': 'xai',
  'Codex API': 'codex',
  'Claude': 'claude',
  'Kimi': 'kimi',
  'Video AI': 'video_ai',
  'ElevenLabs': 'elevenlabs',
  'AI Tools': 'ai_tools',
  'Qwen API': 'qwen',
  'DeepSeek API': 'deepseek',
  'Cursor API': 'cursor',
  'Adobe': 'adobe',
  'Autodesk': 'autodesk',
  'Design': 'canva',
  'Office': 'microsoft',
  'Education': 'duolingo',
  'Streaming': 'netflix',
  'Music': 'spotify',
  'VPN': 'vpn_badge',
  'Security': 'security_cat',
  'Games': 'games_cat',
  'Social': 'social_cat',
  'Discord': 'discord',
  'Muse AI': 'muse',
  'Lovable': 'lovable',
  'CapCut': 'capcut'
};

function getProductCategory(prod) {
  if (!prod) return 'AI Tools';

  const brand = (prod.brand || '').toLowerCase().trim();
  const name = (prod.name || '').toLowerCase().trim();
  const icon = (prod.iconType || '').toLowerCase().trim();

  // Match by brand or name
  if (brand === 'capcut' || name.includes('capcut') || icon === 'capcut') return 'CapCut';
  if (brand === 'lovable' || name.includes('lovable') || icon === 'lovable' || name.includes('loveable')) return 'Lovable';
  if (brand === 'muse' || brand === 'muse ai' || name.includes('muse') || icon === 'muse') return 'Muse AI';
  if (brand === 'adobe' || name.includes('adobe') || icon === 'adobe' || name.includes('photoshop') || name.includes('illustrator')) return 'Adobe';
  if (brand === 'autodesk' || name.includes('autodesk') || icon === 'autodesk' || name.includes('autocad') || name.includes('3ds max') || name.includes('revit') || name.includes('maya')) return 'Autodesk';
  if (brand === 'elevenlabs' || name.includes('elevenlabs') || icon === 'elevenlabs') return 'ElevenLabs';
  if (brand === 'discord' || name.includes('discord') || icon === 'discord') return 'Discord';
  if (brand === 'qwen' || name.includes('qwen') || icon === 'qwen') return 'Qwen API';
  if (brand === 'deepseek' || name.includes('deepseek') || icon === 'deepseek') return 'DeepSeek API';
  if (brand === 'kimi' || (name.includes('kimi') && !name.includes('deepseek')) || icon === 'kimi') return 'Kimi';
  if (brand === 'grok' || brand === 'xai grok' || name.startsWith('grok') || icon === 'xai') return 'Grok';
  if (brand === 'cursor' || name.includes('cursor') || icon === 'cursor') return 'Cursor API';
  if (brand === 'claude' || name.includes('claude') || icon === 'claude') return 'Claude';
  if (brand === 'gemini' || name.includes('gemini') || icon === 'gemini' || name.includes('gmail')) return 'Gemini';
  if (brand === 'chatgpt' || name.includes('chatgpt') || icon === 'chatgpt') return 'ChatGPT';
  if (brand === 'codex' || name.includes('codex') || icon === 'codex' || (name.includes('astra') && !name.includes('nastran'))) return 'Codex API';

  if (brand === 'duolingo' || name.includes('duolingo') || icon === 'duolingo') return 'Education';
  if (brand === 'xbox' || name.includes('xbox') || icon === 'xbox' || name.includes('bethesda') || name.includes('fallout') || name.includes('game pass') || name.includes('pc game')) return 'Games';
  if (brand === 'snapchat' || name.includes('snapchat') || icon === 'snapchat') return 'Social';
  if (brand === 'spotify' || brand === 'apple music' || name.includes('spotify') || name.includes('apple music') || name.includes('deezer') || name.includes('tidal')) return 'Music';
  if (brand === 'netflix' || name.includes('netflix') || name.includes('disney') || name.includes('prime video') || name.includes('apple tv') || name.includes('hulu') || name.includes('crunchyroll') || name.includes('paramount') || name.includes('peacock') || name.includes('youtube premium')) return 'Streaming';
  if (brand === 'microsoft' || name.includes('o365') || name.includes('office 365') || name.includes('microsoft')) return 'Office';
  if (brand === 'airtable' || name.includes('airtable')) return 'Office';
  if (brand === 'klingai' || name.includes('kling') || name.includes('heygen') || name.includes('higgsfield') || name.includes('veo') || name.includes('pixverse') || name.includes('seedance')) return 'Video AI';
  if (brand === 'nordvpn' || brand === 'proton vpn' || brand === 'expressvpn' || brand === 'hma vpn' || brand === 'adguard' || name.includes('nordvpn') || name.includes('proton vpn') || name.includes('protonvpn') || name.includes('expressvpn') || name.includes('hotspot shield') || name.includes('adguard vpn') || /\bvpn\b/.test(name)) return 'VPN';
  if (brand === 'figma' || brand === 'krea' || brand === 'gamma' || brand === 'canva' || brand === 'freepik' || brand === 'framer' || brand === 'openart' || name.includes('figma') || name.includes('krea') || name.includes('gamma') || name.includes('canva')) return 'Design';
  if (brand === 'coursera' || brand === 'quizlet' || brand === 'wordwall' || brand === 'scribd' || brand === 'grammarly' || name.includes('coursera') || name.includes('quizlet') || name.includes('wordwall') || name.includes('scribd') || name.includes('grammarly')) return 'Education';
  if (brand === 'pocket fm' || name.includes('pocket fm') || name.includes('brain.fm')) return 'Music';
  if (brand === 'perplexity' || name.includes('perplexity')) return 'AI Tools';

  // Use existing category if valid
  if (prod.botCategory && OFFICIAL_CATEGORIES.includes(prod.botCategory)) {
    return prod.botCategory;
  }
  if (prod.botCategory === 'xAI Grok') return 'Grok';
  if (prod.botCategory === 'DeepSeek AI') return 'DeepSeek API';
  if (prod.botCategory === 'Airtable') return 'Office';
  if (prod.botCategory === 'Duolingo') return 'Education';
  if (prod.botCategory === 'Xbox') return 'Games';
  if (prod.botCategory === 'Lovable') return 'Lovable';
  if (prod.botCategory === 'CapCut' || prod.botCategory === 'Capcut') return 'CapCut';
  if (prod.botCategory === 'Snapchat') return 'Social';

  // Check keywords in description
  const desc = (prod.description || '').toLowerCase();
  const raw = brand + ' ' + name + ' ' + desc;

  const videoAiKeywords = ['sora', 'runway', 'kling', 'luma', 'pika', 'hailuo', 'viggle', 'video ai', 'vidu', 'haiper', 'hedra'];
  if (videoAiKeywords.some(k => raw.includes(k))) return 'Video AI';

  const vpnKeywords = ['vpn', 'nordvpn', 'expressvpn', 'surfshark', 'proton vpn', 'protonvpn', 'hma', 'hidemyass', 'mullvad', 'windscribe', 'ipvanish', 'purevpn', 'cyberghost'];
  if (vpnKeywords.some(k => raw.includes(k))) return 'VPN';

  const secKeywords = ['antivirus', 'malwarebytes', 'kaspersky', 'bitdefender', 'eset', 'avast', 'avg', 'norton', 'mcafee', 'security'];
  if (secKeywords.some(k => raw.includes(k))) return 'Security';

  const musicKeywords = ['spotify', 'apple music', 'tidal', 'deezer', 'youtube music', 'amazon music', 'soundcloud'];
  if (musicKeywords.some(k => raw.includes(k))) return 'Music';

  const streamKeywords = ['netflix', 'disney', 'hbo', 'hbo max', 'prime video', 'amazon prime', 'apple tv', 'hulu', 'peacock', 'paramount', 'crunchyroll', 'streaming', 'youtube premium'];
  if (streamKeywords.some(k => raw.includes(k))) return 'Streaming';

  const gameKeywords = ['playstation', 'psn', 'nintendo', 'steam', 'game pass', 'roblox', 'gaming', 'epic games', 'ubisoft', 'ea play'];
  if (gameKeywords.some(k => raw.includes(k))) return 'Games';

  const socialKeywords = ['linkedin', 'twitter', 'x.com', 'x premium', 'instagram', 'facebook', 'tiktok', 'telegram', 'reddit', 'threads'];
  if (socialKeywords.some(k => raw.includes(k))) return 'Social';

  const designKeywords = ['canva', 'figma', 'freepik', 'envato', 'midjourney', 'krea', 'flux', 'ideogram', 'recraft', 'leonardo', 'photomath', 'design', 'vector'];
  if (designKeywords.some(k => raw.includes(k))) return 'Design';

  const officeKeywords = ['office', 'microsoft', 'windows', 'o365', 'word', 'excel', 'powerpoint', 'notion', 'airtable', 'zoom', 'slack', 'clickup', 'asana', 'trello', 'monday', 'todoist', 'coda', 'wrike'];
  if (officeKeywords.some(k => raw.includes(k))) return 'Office';

  const eduKeywords = ['coursera', 'udemy', 'edx', 'chegg', 'quizlet', 'cambly', 'skillshare', 'masterclass', 'jetbrains', 'codecademy', 'datacamp', 'education', 'learning', 'grammarly', 'quillbot'];
  if (eduKeywords.some(k => raw.includes(k))) return 'Education';

  if (raw.includes('gpt')) return 'ChatGPT';

  return 'AI Tools';
}

function renderCategoryIcon(categoryName, options) {
  const iconId = CATEGORY_ICON_MAP[categoryName] || 'cube';
  return renderBrandIcon({ iconType: iconId, brand: iconId }, options || { size: 22, radius: 6, iconSize: 13 });
}


// Catalog products (loaded dynamically from /api/products)
var CATALOG_PRODUCTS = [];
const CORE_PRODUCTS = [];
const BOT_PRODUCTS = CATALOG_PRODUCTS;
const PRODUCTS = CATALOG_PRODUCTS;


function getAllCatalogProducts() {
  if (typeof CATALOG_PRODUCTS !== 'undefined' && Array.isArray(CATALOG_PRODUCTS)) return CATALOG_PRODUCTS;
  if (typeof window !== 'undefined' && window.CATALOG_PRODUCTS) return window.CATALOG_PRODUCTS;
  if (typeof PRODUCTS !== 'undefined' && Array.isArray(PRODUCTS)) return PRODUCTS;
  if (typeof window !== 'undefined' && window.PRODUCTS) return window.PRODUCTS;
  return [];
}

const getAllShopProducts = getAllCatalogProducts;
const SHOP_PRODUCTS = CATALOG_PRODUCTS;

if (typeof window !== 'undefined') {
  window.CATALOG_PRODUCTS = CATALOG_PRODUCTS;
  window.SHOP_PRODUCTS = SHOP_PRODUCTS;
  window.BOT_PRODUCTS = BOT_PRODUCTS;
  window.PRODUCTS = PRODUCTS;
  window.getAllCatalogProducts = getAllCatalogProducts;
  window.getAllShopProducts = getAllShopProducts;
  window.OFFICIAL_CATEGORIES = OFFICIAL_CATEGORIES;
  window.CATEGORY_ICON_MAP = CATEGORY_ICON_MAP;
  window.getProductCategory = getProductCategory;
  window.renderCategoryIcon = renderCategoryIcon;
  window.getBrandData = getBrandData;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    BRAND_ICON_REGISTRY,
    OFFICIAL_CATEGORIES,
    CATEGORY_ICON_MAP,
    getProductCategory,
    renderCategoryIcon,
    renderBrandIcon,
    getBrandData,
    normalizeBrand,
    getAllCatalogProducts,
    getCurrencyToggleHTML,
    getCurrencyDropdownHTML,
    formatPrice,
    formatDualPrice,
    USD_TO_NGN_RATE
  };
}

// Cart helpers
function getCart() {
  const stored = localStorage.getItem('creditlog_cart');
  if (stored) {
    try {
      return JSON.parse(stored);
    } catch (e) {
      console.error(e);
    }
  }
  // Default items if cart is empty
  const defaultCart = [
    {
      id: 'google-gemini-pro',
      name: 'Google Gemini Pro',
      plan: '18 Months ($1.00)',
      usdPrice: 1.00,
      price: 1500,
      oldPrice: 540000,
      qty: 1,
      inStock: true,
      brandClass: 'tile-gemini',
      brandSymbol: ''
    },
    {
      id: 'chatgpt-plus-30d',
      name: 'ChatGPT Plus 30D',
      plan: '30 Days',
      usdPrice: 7.80,
      price: 11700,
      oldPrice: 30000,
      qty: 1,
      inStock: true,
      brandClass: 'tile-chatgpt',
      brandSymbol: ''
    }
  ];
  saveCart(defaultCart);
  return defaultCart;
}

function saveCart(cart) {
  localStorage.setItem('creditlog_cart', JSON.stringify(cart));
  updateCartBadge();
}

function updateCartBadge() {
  const badge = document.getElementById('cartCountBadge');
  if (badge) {
    const cart = getCart();
    const count = cart.reduce((sum, item) => sum + item.qty, 0);
    badge.textContent = count;
  }
}

function addToCart(productId, planDuration = '', qty = 1) {
  // Find product
  const prod = BOT_PRODUCTS.find(p => p.id === productId) || PRODUCTS.find(p => p.id === productId) || PRODUCTS[0];

  // Find selected plan
  let plan = null;
  if (planDuration && prod.plans) {
    plan = prod.plans.find(pl => pl.duration === planDuration || pl.duration.includes(planDuration));
  }
  if (!plan && prod.plans && prod.plans.length > 0) {
    plan = prod.plans[0];
  }

  const inStock = plan ? (plan.inStock !== false) : (prod.inStock !== false);
  if (!inStock) {
    showToast(`${prod.name} is currently sold out! Please select an available package.`);
    return false;
  }

  const planName = plan ? plan.duration : (prod.duration || 'Standard');
  const usdPrice = plan ? plan.usdPrice : prod.usdPrice;
  const ngnPrice = Math.round(usdPrice * USD_TO_NGN_RATE);
  const oldPrice = plan ? plan.price : prod.currPrice;

  const cart = getCart();
  const existingIdx = cart.findIndex(i => i.id === prod.id && i.plan === planName);

  if (existingIdx > -1) {
    cart[existingIdx].qty += qty;
  } else {
    cart.push({
      id: prod.id,
      name: prod.name,
      plan: planName,
      usdPrice: usdPrice,
      price: ngnPrice,
      oldPrice: oldPrice,
      qty: qty,
      inStock: true,
      brandClass: prod.brandClass || 'tile-pro',
      brandSymbol: prod.brandSymbol
    });
  }

  saveCart(cart);
  showToast(`Added ${prod.name} (${planName}) to cart! ${formatPrice(usdPrice)}`);
  return true;
}

// Toast notification
let toastTimer = null;
function showToast(msg, type = 'success') {
  let toast = document.getElementById('toastNotification');
  if (!toast) {
    toast = document.createElement('div');
    toast.className = 'toast-notification hidden';
    toast.id = 'toastNotification';
    toast.innerHTML = `<span class="toast-icon" id="toastIcon"></span><span class="toast-msg" id="toastMsg"></span>`;
    document.body.appendChild(toast);
  }

  const iconElem = document.getElementById('toastIcon');
  if (iconElem) {
    iconElem.innerHTML = type === 'error'
      ? '<svg width="14" height="14" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clip-rule="evenodd"/></svg>'
      : '<svg width="14" height="14" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd"/></svg>';
  }
  toast.classList.toggle('is-error', type === 'error');
  toast.classList.toggle('is-info', type === 'info');

  const msgElem = document.getElementById('toastMsg');
  if (msgElem) msgElem.innerHTML = msg;

  toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.add('hidden');
  }, 3200);
}

function toggleUserDropdown() {
  const dd = document.getElementById('userDropdown');
  if (dd) dd.classList.toggle('hidden');
}

// Close dropdown on outside click
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const menu = document.querySelector('.user-profile-menu');
    if (menu && !menu.contains(e.target)) {
      const dd = document.getElementById('userDropdown');
      if (dd) dd.classList.add('hidden');
    }
  });
}

// Mobile navigation
function closeMobileNav() {
  const drawer = document.getElementById('mobileNavDrawer');
  const backdrop = document.getElementById('mobileNavBackdrop');
  if (drawer) drawer.remove();
  if (backdrop) backdrop.remove();
  document.body.style.overflow = '';
}

function removeMobileNavDrawer() {
  const drawer = document.getElementById('mobileNavDrawer');
  if (drawer) drawer.remove();
  const backdrop = document.getElementById('mobileNavBackdrop');
  if (backdrop) backdrop.remove();
  document.querySelectorAll('.mobile-menu-toggle-btn').forEach(b => b.remove());
}

function updateCartBadge() {
  const cart = (typeof getCart === 'function') ? getCart() : [];
  const total = cart.reduce((sum, item) => sum + (item.qty || 1), 0);

  document.querySelectorAll('.header-cart-qty, #headerCartCount').forEach(el => {
    el.textContent = total;
  });
}

function removeMobileBottomNav() {
  const existingNav = document.getElementById('mobileBottomNav');
  if (existingNav) existingNav.remove();
}

// Order tracking modal
function ensureTrackOrderModalInDom() {
  if (document.getElementById('guestTrackOrderModal')) return;

  const modalHtml = `
    <div id="guestTrackOrderModal" class="gateway-modal-backdrop hidden" style="z-index: 999999;">
      <div class="gateway-modal-card" style="max-width: 520px; border-radius: 18px;">
        <div class="gateway-modal-header" style="background: #1E293B;">
          <div class="gw-brand-wrap">
            <span class="gw-logo" style="display: flex; align-items: center; gap: 8px;">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>
              <span>Guest Order Tracking</span>
            </span>
          </div>
          <button type="button" class="gw-close-btn" onclick="closeTrackOrderModal()">✕</button>
        </div>
        
        <div style="padding: 20px;">
          <p style="font-size: 13px; color: #475569; margin-top: 0; margin-bottom: 14px; line-height: 1.5;">
            Track your instant digital subscription delivery and retrieve your credentials anytime. No login or password required.
          </p>

          <div style="display: flex; gap: 8px; margin-bottom: 16px;">
            <input type="text" id="trackOrderSearchInput" placeholder="Enter Order ID (e.g. #CL-41063) or Email" style="flex: 1; padding: 11px 14px; border: 1.5px solid #CBD5E1; border-radius: 10px; font-size: 13.5px; outline: none;">
            <button type="button" onclick="lookupGuestOrder()" class="primary-btn" style="padding: 11px 18px; font-size: 13px; font-weight: 700; white-space: nowrap; border-radius: 10px;">
              Track Order
            </button>
          </div>

          <div id="trackOrderResults" style="max-height: 380px; overflow-y: auto;">
            <div style="text-align: center; padding: 20px; color: #94A3B8; font-size: 12.5px;">
              Enter your Order Number or checkout Email above to view credentials.
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

function openTrackOrderModal() {
  ensureTrackOrderModalInDom();
  const modal = document.getElementById('guestTrackOrderModal');
  modal.classList.remove('hidden');
  const input = document.getElementById('trackOrderSearchInput');
  if (input) {
    input.focus();
    // Auto-fill recent order if available
    const lastOrder = JSON.parse(localStorage.getItem('creditlog_last_order') || '{}');
    if (lastOrder.id && !input.value) {
      input.value = lastOrder.id;
      lookupGuestOrder();
    }
  }
}

function closeTrackOrderModal() {
  const modal = document.getElementById('guestTrackOrderModal');
  if (modal) modal.classList.add('hidden');
}

async function lookupGuestOrder() {
  const query = (document.getElementById('trackOrderSearchInput').value || '').trim();
  const resultsBox = document.getElementById('trackOrderResults');
  if (!query) {
    showToast('Please enter an Order ID or Email');
    return;
  }

  resultsBox.innerHTML = `
    <div style="text-align:center; padding: 24px; color: #64748B;">
      <svg class="spinner-svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="display:inline-block; animation: spin 0.8s linear infinite; vertical-align:-3px; margin-right:6px;"><circle cx="12" cy="12" r="10" stroke-opacity="0.25"/><path d="M12 2a10 10 0 0 1 10 10" stroke-linecap="round"/></svg>
      Looking up order in database...
    </div>
  `;

  let orders = [];

  // Look up on server
  try {
    const isId = query.startsWith('#') || query.toUpperCase().startsWith('CL');
    const param = isId ? `id=${encodeURIComponent(query)}` : `email=${encodeURIComponent(query)}`;
    const res = await fetch(`/api/orders/track?${param}`);
    if (res.ok) {
      const data = await res.json();
      if (data.success && data.data) {
        orders = data.data;
      }
    }
  } catch (err) {
    console.warn('API track offline, falling back to local database:', err);
  }

  // Fallback to local storage
  if (orders.length === 0) {
    const local = JSON.parse(localStorage.getItem('creditlog_orders') || '[]');
    orders = local.filter(o =>
      (o.id && o.id.toLowerCase() === query.toLowerCase()) ||
      (o.customerEmail && o.customerEmail.toLowerCase() === query.toLowerCase())
    );
  }

  if (orders.length === 0) {
    resultsBox.innerHTML = `
      <div style="background: #FEF2F2; border: 1px solid #FCA5A5; border-radius: 10px; padding: 16px; text-align: center; color: #991B1B; font-size: 13px; display: flex; align-items: center; justify-content: center; gap: 8px;">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <span>No orders found matching "<strong>${query}</strong>". Please check your Order ID or email.</span>
      </div>
    `;
    return;
  }

  resultsBox.innerHTML = '';
  orders.forEach(order => {
    const card = document.createElement('div');
    card.style.cssText = 'background: #0F172A; border: 1px solid rgba(56, 189, 248, 0.3); border-radius: 12px; padding: 16px; margin-bottom: 12px; color: #FFF;';

    const creds = order.credentials || {
      account: order.customerEmail || 'member@creditlog-access.com',
      password: 'CL-ACTIVE-KEY!',
      profile: 'Profile 1'
    };

    card.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid rgba(255,255,255,0.1); padding-bottom:8px; margin-bottom:10px;">
        <span style="font-weight:800; font-size:14px; color:#38BDF8;">${order.id}</span>
        <span style="font-size:11px; background:#10B981; color:#FFF; font-weight:700; padding:2px 8px; border-radius:10px;">${order.status || 'Delivered'}</span>
      </div>
      <div style="font-size:13.5px; font-weight:700; margin-bottom:4px;">${order.product} · ${order.plan}</div>
      <div style="font-size:11.5px; color:#94A3B8; margin-bottom:10px;">Date: ${order.date || 'Recent'} · Paid: ${order.price} via ${order.gateway || 'Bachs'}</div>
      
      <div style="background:rgba(255,255,255,0.05); border-radius:8px; padding:10px; font-size:12px; font-family:monospace; margin-bottom:10px;">
        <div style="display:flex; justify-content:space-between; margin-bottom:4px;">
          <span style="color:#94A3B8;">Login / Account:</span>
          <strong>${creds.account}</strong>
        </div>
        <div style="display:flex; justify-content:space-between; margin-bottom:4px;">
          <span style="color:#94A3B8;">Password:</span>
          <strong>${creds.password}</strong>
        </div>
        <div style="display:flex; justify-content:space-between;">
          <span style="color:#94A3B8;">Profile / PIN:</span>
          <strong>${creds.profile || creds.pin || 'Profile 1'}</strong>
        </div>
      </div>
      <div style="display:flex; justify-content:flex-end; gap:8px;">
        <a href="success.html?id=${encodeURIComponent(order.id)}&product=${encodeURIComponent(order.product)}&plan=${encodeURIComponent(order.plan)}&amount=${encodeURIComponent(order.price)}&method=${encodeURIComponent(order.gateway || 'Bachs')}" class="copy-cred-btn" style="text-decoration:none;">View Full Receipt ↗</a>
      </div>
    `;
    resultsBox.appendChild(card);
  });
}

// Sliding category pill and card hover effects

function initSegmentedSlidingPill(barElement) {
  const bars = barElement ? [barElement] : document.querySelectorAll('.category-segmented-bar, .keynote-tab-switcher, .apple-segmented-bar');
  bars.forEach(bar => {
    let slider = bar.querySelector('.segmented-sliding-pill, .keynote-tab-slider');
    if (!slider) {
      slider = document.createElement('div');
      slider.className = bar.classList.contains('keynote-tab-switcher') ? 'keynote-tab-slider' : 'segmented-sliding-pill';
      bar.prepend(slider);
    }
    bar.classList.add('has-slider');

    function updateSlider(activeBtn, animate = true) {
      if (!activeBtn) return;
      if (!animate) slider.style.transition = 'none';
      const barRect = bar.getBoundingClientRect();
      const btnRect = activeBtn.getBoundingClientRect();
      if (barRect.width === 0 || btnRect.width === 0) return;
      const leftOffset = btnRect.left - barRect.left + bar.scrollLeft;
      const width = btnRect.width;

      slider.style.transform = `translateX(${leftOffset}px)`;
      slider.style.width = `${width}px`;
      slider.style.opacity = '1';

      if (!animate) {
        requestAnimationFrame(() => {
          slider.style.transition = '';
        });
      }
    }

    bar._updateSlider = updateSlider;

    const activeBtn = bar.querySelector('.active') || bar.querySelector('button');
    if (activeBtn) {
      updateSlider(activeBtn, false);
    }

    if (bar.dataset.sliderListenersBound === 'true') {
      return;
    }
    bar.dataset.sliderListenersBound = 'true';

    // Update active button on click
    const buttons = bar.querySelectorAll('button');
    buttons.forEach(btn => {
      btn.addEventListener('click', () => {
        buttons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        updateSlider(btn, true);
      });
    });

    // Reposition slider on window resize
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => {
        const curActive = bar.querySelector('.active');
        if (curActive) updateSlider(curActive, false);
      });
      ro.observe(bar);
    }
  });
}

function initCardSpotlights() {
  document.addEventListener('pointermove', (e) => {
    const cards = document.querySelectorAll('.directory-card, .sampler-card, .bento-card');
    cards.forEach(card => {
      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      // Only update when pointer is near card
      if (x >= -50 && x <= rect.width + 50 && y >= -50 && y <= rect.height + 50) {
        card.style.setProperty('--mouse-x', `${x}px`);
        card.style.setProperty('--mouse-y', `${y}px`);
      }
    });
  }, { passive: true });
}

// Quick view modal
function openQuickViewModal(productId) {
  const source = (typeof getAllCatalogProducts === 'function') ? getAllCatalogProducts() : ((typeof CATALOG_PRODUCTS !== 'undefined') ? CATALOG_PRODUCTS : []);
  const prod = source.find(p => p.id === productId);
  if (!prod) return;

  let modal = document.getElementById('appleQuickViewModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'appleQuickViewModal';
    modal.className = 'apple-modal-overlay';
    modal.innerHTML = `
      <div class="apple-modal-sheet" id="appleQuickViewSheet">
        <button type="button" class="apple-modal-close" onclick="closeQuickViewModal()" aria-label="Close">
          <svg width="14" height="14" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"/></svg>
        </button>
        <div id="quickViewContent"></div>
      </div>
    `;
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeQuickViewModal();
    });
    document.body.appendChild(modal);
  }

  const content = document.getElementById('quickViewContent');
  const cat = (prod.category || 'APP').toUpperCase();
  const priceFormatted = formatPrice(prod.usdPrice);
  const dualFormatted = formatDualPrice(prod.usdPrice);

  content.innerHTML = `
    <div style="display: flex; align-items: center; gap: 16px; margin-bottom: 20px;">
      ${renderBrandIcon(prod, { size: 56, radius: 14, iconSize: 28 })}
      <div>
        <span class="card-cat-badge" style="margin-bottom: 4px; display: inline-block;">${cat}</span>
        <h3 style="font-size: 20px; font-weight: 800; color: #FFFFFF; letter-spacing: -0.02em; margin: 0;">${prod.name}</h3>
      </div>
    </div>

    <p style="font-size: 14px; color: #94A3B8; line-height: 1.6; margin-bottom: 24px;">
      ${prod.description || 'Verified private digital subscription with instant credentials dispatch upon payment.'}
    </p>

    <div style="background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 14px; padding: 16px; margin-bottom: 24px;">
      <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 8px;">
        <span style="font-size: 13px; color: #94A3B8;">Selected Option:</span>
        <span style="font-size: 14px; font-weight: 700; color: #38BDF8;">${prod.duration || '1 Month Access'}</span>
      </div>
      <div style="display: flex; justify-content: space-between; align-items: baseline;">
        <span style="font-size: 13px; color: #94A3B8;">Wholesale Price:</span>
        <div style="text-align: right;">
          <div style="font-size: 22px; font-weight: 800; color: #FFFFFF; font-variant-numeric: tabular-nums;">${priceFormatted}</div>
          <div style="font-size: 12px; color: #94A3B8;">≈ ${dualFormatted}</div>
        </div>
      </div>
    </div>

    <div style="display: flex; gap: 12px; flex-wrap: wrap;">
      <a href="checkout.html?sku=${encodeURIComponent(prod.id)}" class="hero-btn-primary" style="flex: 1; min-width: 160px; justify-content: center; padding: 12px 20px; font-size: 14px;">
        <span>Direct Checkout</span>
        <svg width="14" height="14" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M10.293 3.293a1 1 0 011.414 0l6 6a1 1 0 010 1.414l-6 6a1 1 0 01-1.414-1.414L14.586 11H3a1 1 0 110-2h11.586l-4.293-4.293a1 1 0 010-1.414z" clip-rule="evenodd"/></svg>
      </a>
      <a href="product.html?id=${encodeURIComponent(prod.id)}" class="hero-btn-secondary" style="justify-content: center; padding: 12px 20px; font-size: 14px;">
        <span>Full Details</span>
      </a>
    </div>
  `;

  modal.classList.add('active');
  document.body.style.overflow = 'hidden';
}

function closeQuickViewModal() {
  const modal = document.getElementById('appleQuickViewModal');
  if (modal) {
    modal.classList.remove('active');
    document.body.style.overflow = '';
  }
}

// Global escape key listener for modal
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeQuickViewModal();
  });
}

// Admin mobile sidebar toggle
function initAdminMobileNav() {
  const sidebar = document.getElementById('dashSidebar') || document.querySelector('.dash-sidebar');
  if (!sidebar) return;

  const toggleBtn = document.getElementById('dashMobileToggle') || sidebar.querySelector('.dash-mobile-toggle');
  if (!toggleBtn) return;

  toggleBtn.onclick = function (e) {
    e.stopPropagation();
    const isOpen = sidebar.classList.toggle('menu-open');
    toggleBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    const ham = toggleBtn.querySelector('.hamburger-icon');
    const cls = toggleBtn.querySelector('.close-icon');
    if (ham && cls) {
      ham.style.display = isOpen ? 'none' : 'block';
      cls.style.display = isOpen ? 'block' : 'none';
    }
  };

  // Close sidebar when a link is clicked
  sidebar.querySelectorAll('.menu-item').forEach(link => {
    link.addEventListener('click', () => {
      if (window.innerWidth < 768 && sidebar.classList.contains('menu-open')) {
        sidebar.classList.remove('menu-open');
        toggleBtn.setAttribute('aria-expanded', 'false');
        const ham = toggleBtn.querySelector('.hamburger-icon');
        const cls = toggleBtn.querySelector('.close-icon');
        if (ham && cls) {
          ham.style.display = 'block';
          cls.style.display = 'none';
        }
      }
    });
  });

  // Close sidebar on click outside
  document.addEventListener('click', function (e) {
    if (window.innerWidth < 768 && sidebar.classList.contains('menu-open')) {
      if (!sidebar.contains(e.target)) {
        sidebar.classList.remove('menu-open');
        toggleBtn.setAttribute('aria-expanded', 'false');
        const ham = toggleBtn.querySelector('.hamburger-icon');
        const cls = toggleBtn.querySelector('.close-icon');
        if (ham && cls) {
          ham.style.display = 'block';
          cls.style.display = 'none';
        }
      }
    }
  });
}

function mountAdminDashboardLink() {
  if (typeof document === 'undefined' || !document.querySelector('.dashboard-layout.admin-layout')) return;
  const path = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  if (path === '/admin' || path === '/admin.html' || path === '/admin-dashboard.html') return;
  const header = document.querySelector('.admin-layout .dash-top-bar');
  if (!header || header.querySelector('.admin-home-link')) return;
  const profile = header.querySelector('.desktop-profile-wrapper');
  const link = document.createElement('a');
  link.className = 'admin-home-link';
  link.href = '/admin';
  link.textContent = 'Admin dashboard';
  link.setAttribute('aria-label', 'Return to admin dashboard');
  if (profile?.parentElement) profile.parentElement.insertBefore(link, profile);
  else header.insertBefore(link, header.firstChild);
}

// Clear client and server cache
if (typeof window !== 'undefined') {
  window.clearSystemCache = async function (silent = false) {
    try {
      sessionStorage.clear();
      const adminToken = localStorage.getItem('creditlog_admin_token') || '';

      // Clear local storage except auth tokens
      const keysToPurge = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && !['creditlog_admin_token', 'creditlog_session'].includes(k)) {
          keysToPurge.push(k);
        }
      }
      keysToPurge.forEach(k => localStorage.removeItem(k));

      // Tell server to clear its cache
      try {
        await fetch('/api/admin/clear-cache', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${adminToken}` }
        });
      } catch (e) {
        console.warn('Server cache clear error:', e);
      }

      if (!silent && typeof showToast === 'function') {
        showToast('All system and browser caches cleared successfully.');
      }
      window.dispatchEvent(new CustomEvent('creditlog:cache-cleared'));
      return true;
    } catch (err) {
      console.error('Failed to clear cache:', err);
      if (!silent && typeof showToast === 'function') {
        showToast('Cache cleared locally.');
      }
      return false;
    }
  };
}

// Admin profile dropdown
function initAdminProfileDropdown() {
  document.querySelectorAll('.admin-profile-wrapper').forEach(wrapper => {
    const trigger = wrapper.querySelector('.user-profile-badge') || wrapper;
    const menu = wrapper.querySelector('.admin-profile-menu');
    if (!menu) return;

    trigger.setAttribute('tabindex', '0');
    trigger.setAttribute('role', 'button');
    trigger.setAttribute('aria-haspopup', 'true');
    trigger.setAttribute('aria-expanded', 'false');

    const toggle = (e) => {
      e.stopPropagation();
      const isActive = wrapper.classList.contains('active');
      document.querySelectorAll('.admin-profile-wrapper.active').forEach(w => {
        if (w !== wrapper) {
          w.classList.remove('active');
          const btn = w.querySelector('.user-profile-badge');
          if (btn) btn.setAttribute('aria-expanded', 'false');
        }
      });
      wrapper.classList.toggle('active', !isActive);
      trigger.setAttribute('aria-expanded', String(!isActive));
    };

    trigger.onclick = toggle;
    trigger.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggle(e);
      } else if (e.key === 'Escape') {
        wrapper.classList.remove('active');
        trigger.setAttribute('aria-expanded', 'false');
      }
    };
  });
}

if (typeof document !== 'undefined') {
  // Close admin menu on click outside
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.admin-profile-wrapper')) {
      document.querySelectorAll('.admin-profile-wrapper.active').forEach(w => {
        w.classList.remove('active');
        const btn = w.querySelector('.user-profile-badge');
        if (btn) btn.setAttribute('aria-expanded', 'false');
      });
    }
  });

  // Close admin menu on Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.admin-profile-wrapper.active').forEach(w => {
        w.classList.remove('active');
        const btn = w.querySelector('.user-profile-badge');
        if (btn) btn.setAttribute('aria-expanded', 'false');
      });
    }
  });

  // Sync editorial admin monogram & user identity in dashboard header
  window.syncAdminShellIdentity = function syncAdminShellIdentity() {
    if (typeof document === 'undefined') return;
    const user = typeof getCurrentUser === 'function' ? getCurrentUser() : null;
    const rawName = (user && (user.name || user.fullName || user.email)) ? String(user.name || user.fullName || user.email).trim() : 'Admin';
    const email = (user && user.email) ? String(user.email).trim() : '';
    const roleLabel = (user && user.role) ? String(user.role).replace(/[_-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : 'Admin';
    const words = rawName.replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean);
    const initials = words.length >= 2
      ? (words[0][0] + words[1][0]).toUpperCase()
      : (rawName.slice(0, 2).toUpperCase() || 'AD');

    document.querySelectorAll('.admin-avatar-monogram').forEach(el => {
      el.textContent = initials;
    });
    document.querySelectorAll('.admin-profile-wrapper .badge-name').forEach(el => {
      el.textContent = rawName;
    });
    document.querySelectorAll('.admin-profile-wrapper .badge-tag').forEach(el => {
      el.textContent = roleLabel;
    });
    document.querySelectorAll('.admin-menu-user-name').forEach(el => {
      el.textContent = rawName;
    });
    document.querySelectorAll('.admin-menu-user-role').forEach(el => {
      el.textContent = email ? `${roleLabel} · ${email}` : roleLabel;
    });
  };

  // Accessible editorial modal replacement for alert(), confirm(), and prompt()
  window.openAdminDialog = function openAdminDialog(options = {}) {
    if (typeof document === 'undefined') return Promise.resolve(null);
    const {
      title = 'Confirm action',
      description = '',
      details = '',
      confirmLabel = 'Confirm',
      cancelLabel = 'Cancel',
      danger = false,
      infoOnly = false,
      inputLabel = '',
      inputType = 'text',
      inputPlaceholder = '',
      inputValue = undefined,
      multiline = false,
      step = undefined,
      min = undefined,
      max = undefined,
      required = false,
      validate = null,
    } = options;

    const isPrompt = inputValue !== undefined || Boolean(inputLabel) || Boolean(inputPlaceholder) || multiline;
    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    return new Promise((resolve) => {
      const backdrop = document.createElement('div');
      backdrop.className = 'admin-dialog-backdrop';
      backdrop.setAttribute('role', 'dialog');
      backdrop.setAttribute('aria-modal', 'true');

      const panel = document.createElement('div');
      panel.className = 'admin-dialog-panel';

      const header = document.createElement('div');
      header.className = 'admin-dialog-header';
      const heading = document.createElement('h3');
      heading.className = 'admin-dialog-title';
      heading.textContent = title;
      header.appendChild(heading);

      if (!infoOnly || !isPrompt) {
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'admin-dialog-close';
        closeBtn.setAttribute('aria-label', 'Close dialog');
        closeBtn.innerHTML = '&times;';
        closeBtn.addEventListener('click', () => finish(isPrompt ? null : false));
        header.appendChild(closeBtn);
      }

      const body = document.createElement('div');
      body.className = 'admin-dialog-body';

      if (description) {
        const p = document.createElement('p');
        p.className = 'admin-dialog-desc';
        p.textContent = description;
        body.appendChild(p);
      }

      if (details) {
        const box = document.createElement('div');
        box.className = 'admin-dialog-details';
        box.textContent = details;
        body.appendChild(box);
      }

      let fieldEl = null;
      let errEl = null;
      if (isPrompt) {
        const wrap = document.createElement('div');
        wrap.className = 'admin-dialog-field';
        if (inputLabel) {
          const lbl = document.createElement('label');
          lbl.className = 'admin-dialog-label';
          lbl.textContent = inputLabel;
          wrap.appendChild(lbl);
        }
        fieldEl = document.createElement(multiline ? 'textarea' : 'input');
        fieldEl.className = 'adm-input admin-dialog-input';
        if (!multiline) fieldEl.type = inputType;
        if (multiline) fieldEl.rows = 3;
        if (inputPlaceholder) fieldEl.placeholder = inputPlaceholder;
        if (inputValue !== undefined && inputValue !== null) fieldEl.value = String(inputValue);
        if (step !== undefined) fieldEl.step = String(step);
        if (min !== undefined) fieldEl.min = String(min);
        if (max !== undefined) fieldEl.max = String(max);
        wrap.appendChild(fieldEl);

        errEl = document.createElement('div');
        errEl.className = 'admin-dialog-error';
        errEl.hidden = true;
        wrap.appendChild(errEl);
        body.appendChild(wrap);
      }

      const footer = document.createElement('div');
      footer.className = 'admin-dialog-footer';

      if (!infoOnly) {
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'adm-btn adm-btn-secondary';
        cancelBtn.textContent = cancelLabel;
        cancelBtn.addEventListener('click', () => finish(isPrompt ? null : false));
        footer.appendChild(cancelBtn);
      }

      const confirmBtn = document.createElement('button');
      confirmBtn.type = 'button';
      confirmBtn.className = danger ? 'adm-btn adm-btn-danger' : 'adm-btn adm-btn-primary';
      confirmBtn.textContent = infoOnly && confirmLabel === 'Confirm' ? 'Done' : confirmLabel;
      footer.appendChild(confirmBtn);

      panel.appendChild(header);
      panel.appendChild(body);
      panel.appendChild(footer);
      backdrop.appendChild(panel);
      document.body.appendChild(backdrop);

      requestAnimationFrame(() => backdrop.classList.add('is-open'));

      let settled = false;
      function finish(result) {
        if (settled) return;
        settled = true;
        document.removeEventListener('keydown', onKeyDown, true);
        backdrop.classList.remove('is-open');
        setTimeout(() => {
          backdrop.remove();
          if (prevFocus && typeof prevFocus.focus === 'function') prevFocus.focus();
        }, 140);
        resolve(result);
      }

      function submit() {
        if (!isPrompt) {
          finish(true);
          return;
        }
        const val = fieldEl.value;
        if (required && !String(val).trim()) {
          errEl.textContent = 'This field cannot be empty.';
          errEl.hidden = false;
          fieldEl.focus();
          return;
        }
        if (typeof validate === 'function') {
          const msg = validate(val);
          if (msg) {
            errEl.textContent = msg;
            errEl.hidden = false;
            fieldEl.focus();
            return;
          }
        }
        finish(val);
      }

      function onKeyDown(e) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          finish(isPrompt ? null : false);
        } else if (e.key === 'Enter' && isPrompt && !multiline && document.activeElement === fieldEl) {
          e.preventDefault();
          submit();
        }
      }

      confirmBtn.addEventListener('click', submit);
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) finish(isPrompt ? null : false);
      });
      document.addEventListener('keydown', onKeyDown, true);

      setTimeout(() => {
        if (fieldEl) {
          fieldEl.focus();
          if (!multiline && typeof fieldEl.select === 'function') fieldEl.select();
        } else {
          confirmBtn.focus();
        }
      }, 20);
    });
  };

  // Initialize UI on page load
  document.addEventListener('DOMContentLoaded', () => {
    renderHeaderAuth();
    updateCartBadge();
    mountGlobalCurrencyToggle();
    updateCurrencyUI();
    if (typeof removeMobileNavDrawer === 'function') removeMobileNavDrawer();
    if (typeof removeMobileBottomNav === 'function') removeMobileBottomNav();
    initSegmentedSlidingPill();
    initCardSpotlights();
    initAdminMobileNav();
    initAdminProfileDropdown();
    mountAdminDashboardLink();
    syncAdminShellIdentity();
  });

  // Run immediately if DOM is already ready
  if (document.readyState === 'interactive' || document.readyState === 'complete') {
    initAdminProfileDropdown();
    mountAdminDashboardLink();
    syncAdminShellIdentity();
  }
}



