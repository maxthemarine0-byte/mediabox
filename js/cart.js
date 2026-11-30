/* Cesta de compras — WhatsApp automatizado + persistencia de nombre */
const Cart = (() => {
  const KEY = 'mediabox_cart_v1';
  const NAME_KEY = 'mediabox_name';
  let items = [];

  function load() {
    try { items = JSON.parse(localStorage.getItem(KEY)) || []; }
    catch { items = []; }
  }
  function save() {
    localStorage.setItem(KEY, JSON.stringify(items));
    render();
  }
  function add(item) {
    const idx = items.findIndex(i => i.id === item.id);
    if (idx >= 0) items[idx] = item;
    else items.push(item);
    save();
  }
  function remove(id) {
    items = items.filter(i => i.id !== id);
    save();
  }
  function clear() {
    items = [];
    save();
  }
  function has(id) { return items.some(i => i.id === id); }

  function totalGB() {
    return items.reduce((s, i) => s + getCartItemSize(i), 0);
  }
  function totalBillableGB() {
    return Math.floor(totalGB());
  }
  function totalPriceCUP() {
    return totalBillableGB() * CUP_PER_GB;
  }

  // ---------- Toast ----------
  function showToast(message, type, action) {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = 'toast toast-' + (type || 'info');
    const span = document.createElement('span');
    span.textContent = message;
    toast.appendChild(span);
    if (action) {
      const link = document.createElement('a');
      link.href = action.url;
      link.textContent = action.label;
      link.target = '_blank';
      link.rel = 'noopener';
      link.className = 'toast-action';
      toast.appendChild(link);
    }
    container.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('show'));
    const ttl = action ? 8000 : 3500;
    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 300);
    }, ttl);
  }

  // ---------- Render ----------
  function render() {
    const badge = document.getElementById('cart-count');
    if (badge) { badge.textContent = items.length; badge.hidden = items.length === 0; }

    const list = document.getElementById('cart-items');
    if (list) {
      if (items.length === 0) {
        list.innerHTML = '<p class="empty">Tu cesta está vacía</p>';
      } else {
        list.innerHTML = items.map(i => {
          const size = getCartItemSize(i);
          const isPartial = i.cartType === 'partial' && i.selectedEpisodes;
          const selectionText = isPartial ? formatSelection(i.selectedEpisodes) : '';
          const subtitle = isPartial ? selectionText : esc(i.category);
          return `
            <div class="cart-item">
              <img src="${esc(i.cover)}" alt="" onerror="this.src='${COVER_FALLBACK}'">
              <div class="cart-item-info">
                <div class="cart-item-title">${esc(i.title)}</div>
                <div class="cart-item-sub${isPartial ? ' selection' : ''}">${esc(subtitle)}</div>
                <div class="cart-item-size">${formatGB(size)} · ${priceCUP(size)} CUP</div>
              </div>
              <button class="btn-icon" data-remove="${esc(i.id)}" title="Quitar" aria-label="Quitar ${esc(i.title)}">🗑️</button>
            </div>
          `;
        }).join('');
        list.querySelectorAll('[data-remove]').forEach(btn => {
          btn.addEventListener('click', () => remove(btn.dataset.remove));
        });
      }
    }

    const totalEl = document.getElementById('cart-total');
    const billableEl = document.getElementById('cart-billable');
    const priceEl = document.getElementById('cart-price');
    if (totalEl) totalEl.textContent = formatGB(totalGB());
    if (billableEl) billableEl.textContent = formatGBFloor(totalBillableGB());
    if (priceEl) priceEl.textContent = totalPriceCUP() + ' CUP';

    const checkoutBtn = document.getElementById('checkout-btn');
    if (checkoutBtn) checkoutBtn.disabled = items.length === 0;
  }

  // ---------- Panel ----------
  function open() {
    document.getElementById('cart-panel').classList.add('open');
    document.getElementById('cart-overlay').hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function close() {
    document.getElementById('cart-panel').classList.remove('open');
    document.getElementById('cart-overlay').hidden = true;
    document.body.style.overflow = '';
  }

  // ---------- Checkout WhatsApp (automático) ----------
  function buildMessage(name) {
    const lines = items.map((i, idx) => {
      const size = getCartItemSize(i);
      const isPartial = i.cartType === 'partial' && i.selectedEpisodes;
      const detail = isPartial ? ` [${formatSelection(i.selectedEpisodes)}]` : '';
      return `${idx + 1}. ${i.title}${detail} — ${formatGB(size)}`;
    });
    const total = totalGB();
    const billable = totalBillableGB();
    const price = totalPriceCUP();
    return (
      `Hola, soy ${name}. Quiero hacer este pedido:\n\n` +
      lines.join('\n') +
      `\n\n📦 Peso real: ${formatGB(total)}` +
      `\n💾 Peso a cobrar: ${formatGBFloor(billable)}` +
      `\n💰 Total: ${price} CUP`
    );
  }

  function isMobileDevice() {
    return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
           (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
  }

  function checkout() {
    const nameInput = document.getElementById('customer-name');
    const name = (nameInput.value || '').trim();

    if (!name) {
      showToast('Por favor, escribe tu nombre antes de enviar.', 'error');
      nameInput.focus();
      return;
    }
    if (items.length === 0) {
      showToast('Tu cesta está vacía.', 'error');
      return;
    }

    // Persistir nombre para próximas compras
    try { localStorage.setItem(NAME_KEY, name); } catch {}

    const phone = '58929621'; // ⚠️ CAMBIA ESTO por tu número real (sin +)
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(buildMessage(name))}`;

    showToast('Abriendo WhatsApp…', 'info');

    if (isMobileDevice()) {
      // En móvil: navegación directa = 100% fiable, sin bloqueadores de popup.
      // WhatsApp intercepta el link y abre la app; al cerrarla vuelves aquí.
      window.location.href = url;
    } else {
      // En desktop: nueva pestaña con fallback si el popup es bloqueado.
      const win = window.open(url, '_blank', 'noopener');
      if (!win || win.closed || typeof win.closed === 'undefined') {
        showToast('Tu navegador bloqueó la pestaña. Pulsa para abrir WhatsApp:', 'error', {
          label: 'Abrir WhatsApp', url
        });
      }
    }
  }

  function init() {
    load();
    render();

    // Restaurar nombre guardado
    const nameInput = document.getElementById('customer-name');
    if (nameInput) {
      try {
        const saved = localStorage.getItem(NAME_KEY);
        if (saved) nameInput.value = saved;
      } catch {}
    }

    document.getElementById('cart-toggle')?.addEventListener('click', open);
    document.getElementById('cart-close')?.addEventListener('click', close);
    document.getElementById('cart-overlay')?.addEventListener('click', close);
    document.getElementById('checkout-btn')?.addEventListener('click', checkout);
    document.getElementById('cart-clear')?.addEventListener('click', () => {
      if (confirm('¿Vaciar la cesta?')) clear();
    });
    // Cerrar con Escape
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && document.getElementById('cart-panel')?.classList.contains('open')) {
        close();
      }
    });
  }

  return {
    init, add, remove, clear, has,
    items: () => items,
    totalGB, totalBillableGB, totalPriceCUP,
    render, showToast
  };
})();

document.addEventListener('DOMContentLoaded', () => Cart.init());