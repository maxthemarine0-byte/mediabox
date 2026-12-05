/* Catálogo, Navegación por Categorías, Modales de Contacto/Solicitud y Carrito */
(async function () {
  let items = [];
  const state = { category: 'series', search: '', genre: '', dubbing: '', tag: '' };

  // Cargar catálogo
  try {
    const res = await fetch('catalog.json?t=' + Date.now());
    const data = await res.json();
    items = data.items || [];
  } catch (e) {
    console.error('Error cargando catalog.json', e);
    items = [];
  }

  // Configuración visual de las categorías
  const categoryConfig = {
    series: { title: 'Series', desc: 'Explora nuestra colección de series. Selecciona los capítulos que quieras.' },
    peliculas: { title: 'Películas', desc: 'Encuentra tus películas favoritas. Llévate la saga completa o solo las partes que necesites.' },
    novelas: { title: 'Novelas', desc: 'Las mejores telenovelas y doramas para maratonear.' },
    shows: { title: 'Shows y Conciertos', desc: 'Conciertos, especiales y shows en vivo.' }
  };

  function updateHero() {
    const config = categoryConfig[state.category] || categoryConfig.series;
    document.getElementById('hero-title').textContent = config.title;
    document.getElementById('hero-desc').textContent = config.desc;
  }

  // Manejo de Tabs
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.category = btn.dataset.cat;
      updateHero();
      render();
    });
  });

  // Logo recarga (vuelve a series)
  document.getElementById('logo-home').addEventListener('click', (e) => {
    e.preventDefault();
    document.querySelector('.tab-btn[data-cat="series"]').click();
  });

  // Poblar selects de filtros
  const genres = [...new Set(items.map(i => i.genre).filter(Boolean))].sort();
  const dubbings = [...new Set(items.map(i => i.dubbing).filter(Boolean))].sort();
  const genreSel = document.getElementById('filter-genre');
  const dubSel = document.getElementById('filter-dubbing');
  genres.forEach(g => {
    const o = document.createElement('option'); o.value = o.textContent = g; genreSel.appendChild(o);
  });
  dubbings.forEach(d => {
    const o = document.createElement('option'); o.value = o.textContent = d; dubSel.appendChild(o);
  });

  // Eventos de filtros
  document.getElementById('search').addEventListener('input', e => { state.search = e.target.value; render(); });
  genreSel.addEventListener('change', e => { state.genre = e.target.value; render(); });
  dubSel.addEventListener('change', e => { state.dubbing = e.target.value; render(); });
  document.querySelectorAll('.chip-tag').forEach(btn => {
    btn.addEventListener('click', () => {
      const was = btn.classList.contains('active');
      document.querySelectorAll('.chip-tag').forEach(b => b.classList.remove('active'));
      if (!was) { btn.classList.add('active'); state.tag = btn.dataset.tag; }
      else state.tag = '';
      render();
    });
  });

  // Lógica de filtrado
  function filterItems() {
    return items.filter(i => {
      if (i.category !== state.category) return false;
      if (state.search && !i.title.toLowerCase().includes(state.search.toLowerCase())) return false;
      if (state.genre && i.genre !== state.genre) return false;
      if (state.dubbing && i.dubbing !== state.dubbing) return false;
      if (state.tag) {
        if (state.tag === 'Incompletas') {
          if (i.completa !== false) return false;
        } else if (!(i.tags || []).includes(state.tag)) {
          return false;
        }
      }
      return true;
    });
  }

  function cardHTML(item) {
    const inCart = Cart.has(item.id);
    const badges = [];
    if ((item.tags || []).includes('Novedades')) badges.push('<span class="tag tag-new">Nuevo</span>');
    if ((item.tags || []).includes('Recomendados')) badges.push('<span class="tag tag-top">Top</span>');
    if (item.completa === false) badges.push('<span class="tag tag-incomplete">Incompleta</span>');

    const isParts = isMultiPartItem(item);
    const isEpisodes = isEpisodeItem(item);
    const showPicker = isParts || isEpisodes;

    // Lógica del nuevo indicador (Bajo pedido)
    const bajoPedidoBadge = item.stock === false 
      ? '<span class="stock-bajo-pedido">📥 Bajo pedido</span>' 
      : '';

    return `
      <article class="card" data-open="${esc(item.id)}">
        <div class="card-cover">
          <img src="${esc(item.cover)}" alt="${esc(item.title)}" loading="lazy"
               onerror="this.src='${COVER_FALLBACK}'">
          <div class="card-tags">${badges.join('')}</div>
          ${bajoPedidoBadge}
          <button class="btn-add ${inCart ? 'in-cart' : ''}"
                  data-add="${esc(item.id)}" data-picker="${showPicker ? '1' : '0'}"
                  aria-label="Añadir ${esc(item.title)}"
                  ${inCart ? 'disabled' : ''}>
            ${inCart ? '✓' : '+'}
          </button>
        </div>
        <div class="card-body">
          <h3 class="card-title">${esc(item.title)}</h3>
          <p class="card-meta">${esc(item.genre)} · ${esc(item.dubbing)}</p>
          <p class="card-price">${formatGB(item.sizeGB)} · ${priceCUP(item.sizeGB)} CUP</p>
        </div>
      </article>
    `;
  }

  function render() {
    const grid = document.getElementById('catalog-grid');
    const emptyMsg = document.getElementById('empty-msg');
    const filtered = filterItems();
    if (filtered.length === 0) {
      grid.innerHTML = '';
      emptyMsg.hidden = false;
      return;
    }
    emptyMsg.hidden = true;
    grid.innerHTML = filtered.map(cardHTML).join('');

    grid.querySelectorAll('[data-open]').forEach(el => {
      el.addEventListener('click', () => openModal(el.dataset.open));
    });
    grid.querySelectorAll('[data-add]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const item = items.find(i => i.id === btn.dataset.add);
        if (!item) return;
        if (btn.dataset.picker === '1') {
          openModal(item.id);
        } else {
          Cart.add(item); render();
        }
      });
    });
  }

  // ----------------------------------------------------------------------
  // LÓGICA DE MODALES (CONTACTO Y SOLICITUD)
  // ----------------------------------------------------------------------
  const contactModal = document.getElementById('contact-modal');
  const requestModal = document.getElementById('request-modal');

  document.getElementById('btn-contact').addEventListener('click', () => contactModal.hidden = false);
  document.getElementById('footer-contact').addEventListener('click', (e) => { e.preventDefault(); contactModal.hidden = false; });
  
  document.getElementById('btn-request').addEventListener('click', () => requestModal.hidden = false);
  document.getElementById('footer-request').addEventListener('click', (e) => { e.preventDefault(); requestModal.hidden = false; });

  document.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.dataset.close === 'contact') contactModal.hidden = true;
      if (btn.dataset.close === 'request') requestModal.hidden = true;
    });
  });

  // Cerrar modales al hacer clic fuera
  [contactModal, requestModal].forEach(modal => {
    modal.addEventListener('click', e => {
      if (e.target === modal) modal.hidden = true;
    });
  });

  // Formulario de Solicitud
  document.getElementById('request-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('req-name').value.trim();
    const title = document.getElementById('req-title').value.trim();
    const type = document.getElementById('req-type').value;
    const notes = document.getElementById('req-notes').value.trim();

    const phone = '5355555555'; // ⚠️ CAMBIA ESTO POR TU NÚMERO
    const msg = `Hola, soy ${name}. Quisiera solicitar el siguiente contenido:\n\n` +
                `📌 Título: ${title}\n` +
                `📂 Tipo: ${type}\n` +
                (notes ? `📝 Notas: ${notes}\n` : '') +
                `\n(Esta solicitud es gratuita por la promoción vigente).`;
                
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, '_blank');
    requestModal.hidden = true;
    document.getElementById('request-form').reset();
  });

  // ----------------------------------------------------------------------
  // LÓGICA DEL MODAL DE DETALLE (PLAYER / PICKER)
  // ----------------------------------------------------------------------
  function buildEpisodesPickerHTML(item) {
    const seasons = getSeasonsData(item);
    if (seasons.length === 0) return '';

    return `
      <div class="episode-picker">
        <div class="episode-picker-header">
          <span>Selecciona capítulos</span>
          <button type="button" id="ep-select-all" class="season-select-all" style="color:var(--brand);font-weight:600;">
            Todo / Nada
          </button>
        </div>
        ${seasons.map(s => `
          <div class="season">
            <div class="season-header">
              <button type="button" class="season-toggle" data-season="${s.number}">
                <span class="season-arrow">▶</span>
                Temporada ${s.number}
                <span class="season-count">(${s.episodes} capítulos)</span>
              </button>
              <button type="button" class="season-select-all" data-season="${s.number}">Todo</button>
            </div>
            <div class="episode-list" data-season-list="${s.number}" hidden>
              ${(s.episodeNumbers || Array.from({ length: s.episodes }, (_, i) => i + 1)).map(epNum => {
                const size = getRealEpisodeSize(item, s.number, epNum);
                return `
                  <label class="episode-item">
                    <input type="checkbox" data-season="${s.number}" data-episode="${epNum}">
                    <span>Cap. ${epNum}</span>
                    <span class="episode-size">${formatGB(size)}</span>
                  </label>
                `;
              }).join('')}
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function buildPartsPickerHTML(item) {
    const parts = getPartsData(item);
    if (parts.length === 0) return '';

    return `
      <div class="parts-picker">
        <div class="episode-picker-header">
          <span>Selecciona partes</span>
          <button type="button" id="ep-select-all" class="season-select-all" style="color:var(--brand);font-weight:600;">
            Todo / Nada
          </button>
        </div>
        <div class="parts-list">
          ${parts.map(p => `
            <label class="part-item">
              <input type="checkbox" data-season="1" data-episode="${p.index}">
              <span class="part-name">Part. ${p.index} — ${esc(p.name)}</span>
              <span class="part-size">${formatGB(p.sizeGB)}</span>
            </label>
          `).join('')}
        </div>
      </div>
    `;
  }

  function bindAnyPicker(item, closeModal) {
    const picker = document.querySelector('.episode-picker, .parts-picker');
    if (!picker) return;

    const epCountEl = document.getElementById('ep-count');
    const epSizeEl = document.getElementById('ep-size');
    const epPriceEl = document.getElementById('ep-price');
    const hint = document.getElementById('ep-hint');
    const addBtn = document.getElementById('modal-add');

    function buildSelection() {
      const selection = {};
      picker.querySelectorAll('input[data-season]:checked').forEach(cb => {
        const s = cb.dataset.season;
        if (!selection[s]) selection[s] = [];
        selection[s].push(Number(cb.dataset.episode));
      });
      return selection;
    }

    function updateTotal() {
      const selected = picker.querySelectorAll('input[data-season]:checked');
      const count = selected.length;
      const selection = buildSelection();
      const size = getSelectionSize(item, selection);
      const price = priceCUP(size);
      if (epCountEl) epCountEl.textContent = count;
      if (epSizeEl) epSizeEl.textContent = formatGB(size);
      if (epPriceEl) epPriceEl.textContent = price + ' CUP';
      if (addBtn) addBtn.disabled = count === 0;
      if (hint) hint.style.display = count === 0 ? 'block' : 'none';
    }

    picker.querySelectorAll('.season-toggle').forEach(btn => {
      btn.addEventListener('click', () => {
        const list = picker.querySelector(`[data-season-list="${btn.dataset.season}"]`);
        if (!list) return;
        const isHidden = list.hidden;
        list.hidden = !isHidden;
        btn.classList.toggle('open', isHidden);
      });
    });

    picker.querySelectorAll('.season-select-all[data-season]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const season = btn.dataset.season;
        const cbs = picker.querySelectorAll(`input[data-season="${season}"]`);
        const allChecked = Array.from(cbs).every(c => c.checked);
        cbs.forEach(c => { c.checked = !allChecked; });
        updateTotal();
      });
    });

    document.getElementById('ep-select-all')?.addEventListener('click', () => {
      const cbs = picker.querySelectorAll('input[data-season]');
      const allChecked = Array.from(cbs).every(c => c.checked);
      cbs.forEach(c => { c.checked = !allChecked; });
      updateTotal();
    });

    picker.querySelectorAll('input[data-season]').forEach(cb => {
      cb.addEventListener('change', updateTotal);
    });

    if (addBtn) {
      addBtn.addEventListener('click', () => {
        const selection = buildSelection();
        addSelectionToCart(item, selection);
        closeModal();
        render();
      });
    }
    updateTotal();
  }

  function addSelectionToCart(item, selection) {
    let selectedCount = 0;
    Object.values(selection).forEach(arr => { selectedCount += arr.length; });
    if (selectedCount === 0) return;

    const totalUnits = isMultiPartItem(item) ? getPartsData(item).length : getTotalEpisodes(item);

    if (selectedCount === totalUnits) {
      Cart.add(item);
    } else {
      Cart.add({
        ...item,
        cartType: 'partial',
        selectedEpisodes: selection,
        _cartSizeGB: getSelectionSize(item, selection),
      });
    }
  }

  function itemDetailLine(item) {
    if (isMultiPartItem(item)) {
      const parts = getPartsData(item);
      if (parts.length === 0) return '';
      const avg = getAvgPartSize(item);
      return `🎬 ${parts.length} parte${parts.length !== 1 ? 's' : ''} · ${formatGB(avg)}/part (promedio)`;
    }
    if (isEpisodeItem(item)) {
      const totalEps = getTotalEpisodes(item);
      const seasons = getSeasonsData(item).length;
      return `📺 ${seasons} temporada${seasons !== 1 ? 's' : ''} · 🎬 ${totalEps} capítulos · ${formatGB(getEpisodeSize(item))}/cap`;
    }
    return '';
  }

  function openModal(id) {
    const item = items.find(i => i.id === id);
    if (!item) return;

    const isParts = isMultiPartItem(item);
    const isEpisodes = isEpisodeItem(item);
    const showPicker = isParts || isEpisodes;
    const inCart = Cart.has(item.id);

    const modal = document.getElementById('modal');
    const content = document.getElementById('modal-content');

    const pickerHTML = isParts ? buildPartsPickerHTML(item) : (isEpisodes ? buildEpisodesPickerHTML(item) : '');

    const footerHTML = `
      <div class="modal-footer">
        ${showPicker ? `
          <div class="episode-total">
            <span>Seleccionados: <strong id="ep-count">0</strong> ${isParts ? 'partes' : 'caps'} · <strong id="ep-size">0 GB</strong></span>
            <strong id="ep-price" class="price-tag">0 CUP</strong>
          </div>
          <p class="hint-text" id="ep-hint">Marca al menos ${isParts ? 'una parte' : 'un capítulo'} para añadir.</p>
        ` : ''}
        <div class="modal-actions">
          ${showPicker
            ? `<button class="btn-primary" id="modal-add" disabled>+ Añadir selección</button>`
            : `<button class="btn-primary" id="modal-add" ${inCart ? 'disabled' : ''}>
                 ${inCart ? '✓ En la cesta' : '+ Añadir a la cesta'}
               </button>`
          }
          ${item.stock === false ? '<span class="stock-text out" style="font-size:11px; color:#f59e0b;">📥 Bajo pedido</span>' : ''}
        </div>
      </div>
    `;

    const priceLabel = isParts ? `(todas las partes)` : (showPicker ? '(completa)' : '');

    content.innerHTML = `
      <button class="modal-close" id="modal-close" aria-label="Cerrar">✕</button>
      <div class="modal-grid">
        <img class="modal-cover" src="${esc(item.cover)}" alt="${esc(item.title)}" onerror="this.src='${COVER_FALLBACK}'">
        <div class="modal-info">
          <div class="modal-info-scroll">
            <p class="modal-cat">${esc(item.category)}</p>
            <h2 class="modal-title">${esc(item.title)}</h2>
            <div class="modal-chips">
              <span class="chip-static">${esc(item.genre)}</span>
              <span class="chip-static">${esc(item.dubbing)}</span>
              <span class="chip-static">${formatGB(item.sizeGB)}</span>
              <span class="chip-static">${esc(item.status)}</span>
              <span class="chip-static" style="color:${item.completa === false ? '#f59e0b' : '#10b981'}; font-weight:700;">
                ${item.completa === false ? '⚠️ Incompleta' : '✅ Completa'}
              </span>
              <span class="chip-static" style="color:var(--brand);font-weight:700;">
                ${priceCUP(item.sizeGB)} CUP ${priceLabel}
              </span>
            </div>
            ${item.synopsis ? `<p class="modal-synopsis">${esc(item.synopsis)}</p>` : ''}
            ${itemDetailLine(item) ? `<p class="modal-detail">${itemDetailLine(item)}</p>` : ''}
            ${pickerHTML}
          </div>
          ${footerHTML}
        </div>
      </div>
    `;

    modal.hidden = false;
    document.body.style.overflow = 'hidden';

    document.getElementById('modal-close').addEventListener('click', closeModal);
    modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });

    if (showPicker) {
      bindAnyPicker(item, closeModal);
    } else {
      document.getElementById('modal-add')?.addEventListener('click', () => {
        Cart.add(item); closeModal(); render();
      });
    }
  }

  function closeModal() {
    document.getElementById('modal').hidden = true;
    document.body.style.overflow = '';
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      closeModal();
      contactModal.hidden = true;
      requestModal.hidden = true;
    }
  });

  // Inicializar
  updateHero();
  render();
})();