/**
 * Catalogue Yamaha — chargement XML, recherche, filtrage local
 */
const YamahaCatalog = (function () {
  const STORAGE_RECENT = 'yamaha_search_recent_v1';
  let categories = [];
  let items = [];
  let loaded = false;
  let loadPromise = null;

  function fixPath(path) {
    if (!path) return '';
    return path.replace(/^\//, './').replace(/^assets\//, './assets/');
  }

  function slugify(text) {
    return String(text)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  }

  function normalize(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function parseCatalogXml(xml) {
    categories = [];
    items = [];

    $(xml)
      .find('catalog > category')
      .each(function () {
        const $cat = $(this);
        const slug = $cat.attr('slug') || slugify($cat.find('> name').first().text());
        const category = {
          slug,
          name: $cat.find('> name').first().text().trim(),
          image: fixPath($cat.find('> image').first().text().trim()),
          hero: fixPath($cat.find('> hero').first().text().trim()),
          keywords: $cat.find('> keywords').first().text().trim(),
        };
        categories.push(category);

        $cat.find('> item').each(function () {
          const $item = $(this);
          const galleryRaw = $item.find('> gallery').first().text().trim();
          const gallery = galleryRaw
            ? galleryRaw.split('|').map((g) => fixPath(g.trim())).filter(Boolean)
            : [fixPath($item.find('> image').first().text().trim())];

          items.push({
            slug: $item.attr('slug') || slugify($item.find('> name').first().text()),
            categorySlug: slug,
            categoryName: category.name,
            name: $item.find('> name').first().text().trim(),
            subtitle: $item.find('> subtitle').first().text().trim(),
            image: fixPath($item.find('> image').first().text().trim()),
            price: $item.find('> price').first().text().trim(),
            description: $item.find('> description').first().text().trim(),
            keywords: $item.find('> keywords').first().text().trim(),
            gallery,
            featured: $item.find('> featured').first().text().trim() === 'true',
          });
        });
      });
  }

  function load() {
    if (loaded) return Promise.resolve({ categories, items });
    if (loadPromise) return loadPromise;

    loadPromise = new Promise((resolve, reject) => {
      $.ajax({
        type: 'GET',
        url: 'data/catalog.xml?t=' + Date.now(),
        dataType: 'xml',
        success(xml) {
          parseCatalogXml(xml);
          loaded = true;
          resolve({ categories, items });
        },
        error() {
          reject(new Error('Impossible de charger le catalogue'));
        },
      });
    });

    return loadPromise;
  }

  function getCategory(slug) {
    return categories.find((c) => c.slug === slug) || null;
  }

  function getItem(slug) {
    return items.find((i) => i.slug === slug) || null;
  }

  function getItemsByCategory(categorySlug) {
    return items.filter((i) => i.categorySlug === categorySlug);
  }

  function getFeaturedItems() {
    return items.filter((i) => i.featured);
  }

  function scoreMatch(haystack, query) {
    const h = normalize(haystack);
    const q = normalize(query).trim();
    if (!q) return 1;
    if (h === q) return 100;
    if (h.startsWith(q)) return 80;
    if (h.includes(q)) return 50;
    const parts = q.split(/\s+/).filter(Boolean);
    if (parts.every((p) => h.includes(p))) return 40;
    return 0;
  }

  function searchAll(query, limit = 12) {
    const q = query.trim();
    if (!q) return { categories: [], items: [] };

    const catResults = categories
      .map((c) => ({
        type: 'category',
        ...c,
        score: Math.max(
          scoreMatch(c.name, q),
          scoreMatch(c.keywords, q)
        ),
      }))
      .filter((c) => c.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    const itemResults = items
      .map((i) => ({
        type: 'item',
        ...i,
        score: Math.max(
          scoreMatch(i.name, q),
          scoreMatch(i.subtitle, q),
          scoreMatch(i.categoryName, q),
          scoreMatch(i.keywords, q),
          scoreMatch(i.description, q)
        ),
      }))
      .filter((i) => i.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    return { categories: catResults, items: itemResults };
  }

  function filterCategories(query, activeSlug) {
    return categories.filter((c) => {
      if (activeSlug && activeSlug !== 'all' && c.slug !== activeSlug) return false;
      if (!query.trim()) return true;
      const score = Math.max(scoreMatch(c.name, query), scoreMatch(c.keywords, query));
      return score > 0;
    });
  }

  function filterItems(categorySlug, query) {
    return items.filter((i) => {
      if (categorySlug && categorySlug !== 'all' && i.categorySlug !== categorySlug) return false;
      if (!query.trim()) return true;
      const score = Math.max(
        scoreMatch(i.name, query),
        scoreMatch(i.subtitle, query),
        scoreMatch(i.keywords, query)
      );
      return score > 0;
    });
  }

  function categoryUrl(slug) {
    return `element.html?c=${encodeURIComponent(slug)}`;
  }

  function productUrl(slug) {
    return `prduct.html?id=${encodeURIComponent(slug)}`;
  }

  function homeUrl(hash) {
    return hash ? `index.html${hash}` : 'index.html';
  }

  function saveRecent(query) {
    const q = query.trim();
    if (q.length < 2) return;
    let recent = [];
    try {
      recent = JSON.parse(localStorage.getItem(STORAGE_RECENT) || '[]');
    } catch (_) {}
    recent = [q, ...recent.filter((r) => r !== q)].slice(0, 5);
    localStorage.setItem(STORAGE_RECENT, JSON.stringify(recent));
  }

  function getRecent() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_RECENT) || '[]');
    } catch (_) {
      return [];
    }
  }

  /* ——— Search overlay UI ——— */
  function ensureSearchModal() {
    if (document.getElementById('yamahaSearchModal')) return;

    const html = `
      <div class="search-modal" id="yamahaSearchModal" aria-hidden="true" role="dialog" aria-label="Recherche">
        <div class="search-modal__backdrop" data-close-search></div>
        <div class="search-modal__panel">
          <div class="search-modal__header">
            <div class="search-modal__input-wrap">
              <i class="bi bi-search search-modal__icon" aria-hidden="true"></i>
              <input type="search" class="search-modal__input" id="yamahaSearchInput"
                placeholder="Pianos, claviers, CFX, saxophone…" autocomplete="off" />
              <kbd class="search-modal__kbd d-none d-md-inline">ESC</kbd>
            </div>
            <button type="button" class="search-modal__close" data-close-search aria-label="Fermer">
              <i class="bi bi-x-lg"></i>
            </button>
          </div>
          <div class="search-modal__body" id="yamahaSearchResults">
            <p class="search-modal__empty">Tapez pour rechercher dans le catalogue Yamaha</p>
          </div>
        </div>
      </div>`;
    document.body.insertAdjacentHTML('beforeend', html);

    const modal = document.getElementById('yamahaSearchModal');
    const input = document.getElementById('yamahaSearchInput');
    const results = document.getElementById('yamahaSearchResults');

    modal.querySelectorAll('[data-close-search]').forEach((el) => {
      el.addEventListener('click', closeSearch);
    });

    input.addEventListener('input', () => renderSearchResults(input.value, results));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeSearch();
      if (e.key === 'Enter' && input.value.trim()) {
        saveRecent(input.value);
        const first = modal.querySelector('.search-result__link');
        if (first) {
          window.location.href = first.getAttribute('href');
        }
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === '/' && !isInputFocused() && !modal.classList.contains('is-open')) {
        e.preventDefault();
        openSearch();
      }
      if (e.key === 'Escape' && modal.classList.contains('is-open')) closeSearch();
    });
  }

  function isInputFocused() {
    const el = document.activeElement;
    return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
  }

  function openSearch() {
    ensureSearchModal();
    const modal = document.getElementById('yamahaSearchModal');
    const input = document.getElementById('yamahaSearchInput');
    const results = document.getElementById('yamahaSearchResults');
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('search-open');
    renderSearchResults('', results, true);
    setTimeout(() => input.focus(), 80);
  }

  function closeSearch() {
    const modal = document.getElementById('yamahaSearchModal');
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('search-open');
  }

  function renderSearchResults(query, container, showRecent) {
    load().then(() => {
      const q = query.trim();
      if (!q && showRecent) {
        const recent = getRecent();
        if (!recent.length) {
          container.innerHTML =
            '<p class="search-modal__hint"><i class="bi bi-stars"></i> Astuce : appuyez sur <kbd>/</kbd> pour ouvrir la recherche</p>';
          return;
        }
        container.innerHTML =
          '<p class="search-modal__label">Recherches récentes</p>' +
          recent
            .map(
              (r) =>
                `<button type="button" class="search-recent" data-recent="${encodeURIComponent(r)}">${escapeHtml(r)}</button>`
            )
            .join('');
        container.querySelectorAll('[data-recent]').forEach((btn) => {
          btn.addEventListener('click', () => {
            document.getElementById('yamahaSearchInput').value = decodeURIComponent(
              btn.getAttribute('data-recent')
            );
            renderSearchResults(decodeURIComponent(btn.getAttribute('data-recent')), container);
          });
        });
        return;
      }

      if (!q) {
        container.innerHTML = '<p class="search-modal__empty">Tapez pour rechercher…</p>';
        return;
      }

      const { categories: cats, items: its } = searchAll(q, 8);
      if (!cats.length && !its.length) {
        container.innerHTML = `<p class="search-modal__empty">Aucun résultat pour « ${escapeHtml(q)} »</p>`;
        return;
      }

      let html = '';
      if (cats.length) {
        html += '<p class="search-modal__label">Catégories</p><ul class="search-results">';
        cats.forEach((c) => {
          html += `<li><a class="search-result__link" href="${categoryUrl(c.slug)}">
            <img src="${c.image}" alt="" /><span><strong>${escapeHtml(c.name)}</strong><small>Catégorie</small></span>
            <i class="bi bi-arrow-right"></i></a></li>`;
        });
        html += '</ul>';
      }
      if (its.length) {
        html += '<p class="search-modal__label">Produits</p><ul class="search-results">';
        its.forEach((i) => {
          html += `<li><a class="search-result__link" href="${productUrl(i.slug)}">
            <img src="${i.image}" alt="" /><span><strong>${escapeHtml(i.name)}</strong><small>${escapeHtml(i.categoryName)} · ${escapeHtml(i.price)}</small></span>
            <i class="bi bi-arrow-right"></i></a></li>`;
        });
        html += '</ul>';
      }
      container.innerHTML = html;
      container.querySelectorAll('.search-result__link').forEach((link) => {
        link.addEventListener('click', () => saveRecent(q));
      });
    });
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function bindSearchTriggers() {
    document.querySelectorAll('[data-open-search], .search-icon').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        openSearch();
      });
    });
  }

  /* ——— Home page ——— */
  function initHome() {
    const grid = document.getElementById('productGrid');
    const filterInput = document.getElementById('productFilterInput');
    const chips = document.getElementById('productFilterChips');
    const emptyMsg = document.getElementById('productGridEmpty');
    const productRow = document.querySelector('.product-row');

    load().then(() => {
      renderHomeCategories(grid, chips, filterInput, emptyMsg);
      if (productRow) renderFeaturedCarousel(productRow);
    });

    if (filterInput) {
      filterInput.addEventListener('input', () => {
        const active = chips?.querySelector('.filter-chip.is-active')?.dataset.filter || 'all';
        applyHomeFilter(grid, filterInput.value, active, emptyMsg);
      });
    }
  }

  function renderHomeCategories(grid, chips, filterInput, emptyMsg) {
    if (!grid) return;

    if (chips) {
      chips.innerHTML =
        '<button type="button" class="filter-chip is-active" data-filter="all">Tous</button>' +
        categories
          .map(
            (c) =>
              `<button type="button" class="filter-chip" data-filter="${c.slug}">${escapeHtml(c.name)}</button>`
          )
          .join('');
      chips.querySelectorAll('.filter-chip').forEach((btn) => {
        btn.addEventListener('click', () => {
          chips.querySelectorAll('.filter-chip').forEach((b) => b.classList.remove('is-active'));
          btn.classList.add('is-active');
          applyHomeFilter(grid, filterInput?.value || '', btn.dataset.filter, emptyMsg);
        });
      });
    }

    grid.innerHTML = categories
      .map(
        (c) => `
      <div class="col-md-4 col-sm-6 mb-4 product-grid-cell" data-category="${c.slug}" data-name="${escapeHtml(c.name)}" data-keywords="${escapeHtml(c.keywords)}">
        <a href="${categoryUrl(c.slug)}" class="product">
          <div class="product_img">
            <img src="${c.image}" alt="${escapeHtml(c.name)}" class="img-fluid rounded" loading="lazy" />
            <div class="product_title_overlay"><h5>${escapeHtml(c.name)}</h5></div>
          </div>
        </a>
      </div>`
      )
      .join('');
  }

  function applyHomeFilter(grid, query, activeSlug, emptyMsg) {
    if (!grid) return;
    const visible = filterCategories(query, activeSlug);
    const slugs = new Set(visible.map((c) => c.slug));
    let count = 0;
    grid.querySelectorAll('.product-grid-cell').forEach((cell) => {
      const show = slugs.has(cell.dataset.category);
      cell.style.display = show ? '' : 'none';
      if (show) count++;
    });
    if (emptyMsg) emptyMsg.hidden = count > 0;
  }

  function renderFeaturedCarousel(container) {
    const featured = getFeaturedItems().length ? getFeaturedItems() : items.slice(0, 3);
    container.innerHTML = featured
      .map(
        (p) => `
      <div class="product-item">
        <div class="product-item__outer h-100">
          <div class="product-item__inner px-wd-4 p-2 p-md-3">
            <div class="product-item__body pb-xl-2">
              <div class="mb-2">
                <a href="${productUrl(p.slug)}" class="d-block text-left product-image">
                  <img class="img-fluid mx-auto product_new_img" src="${p.image}" alt="${escapeHtml(p.name)}" />
                </a>
              </div>
            </div>
            <a href="${productUrl(p.slug)}" class="text1">
              <h5>${escapeHtml(p.name)}</h5>
              <p class="text2">${escapeHtml(p.description)}</p>
            </a>
            <div class="flex-center-between mb-1">
              <div class="product-price">
                <div class="subprice">Prix recommandé</div>
                <div class="prix">${escapeHtml(p.price)}</div>
              </div>
            </div>
          </div>
        </div>
      </div>`
      )
      .join('');
    document.dispatchEvent(new CustomEvent('catalog:featured-rendered'));
  }

  /* ——— Category page (element.html) ——— */
  function initCategoryPage() {
    const params = new URLSearchParams(window.location.search);
    const slug = params.get('c') || 'pianos';

    load().then(() => {
      const cat = getCategory(slug) || categories[0];
      if (!cat) return;

      document.title = `${cat.name} - Yamaha - mediazone`;

      const heroImg = document.getElementById('categoryHeroImg');
      if (heroImg) {
        heroImg.src = cat.hero;
        heroImg.alt = cat.name;
      }

      const bcCat = document.getElementById('breadcrumbCategory');
      if (bcCat) bcCat.textContent = cat.name;

      renderCategorySidebar(slug);
      renderCategoryItems(slug, '');

      const filterInput = document.getElementById('categoryItemFilter');
      if (filterInput) {
        filterInput.addEventListener('input', () => renderCategoryItems(slug, filterInput.value));
      }

      const q = params.get('q');
      if (q && filterInput) {
        filterInput.value = q;
        renderCategoryItems(slug, q);
      }
    });
  }

  function renderCategorySidebar(activeSlug) {
    const accordion = document.getElementById('mainAccordion');
    if (!accordion) return;

    accordion.innerHTML = categories
      .map((c, i) => {
        const isActive = c.slug === activeSlug;
        const catItems = getItemsByCategory(c.slug);
        const links = catItems
          .map(
            (it) =>
              `<li><a href="${productUrl(it.slug)}" class="accordion-link">${escapeHtml(it.name)}</a></li>`
          )
          .join('');
        return `
        <div class="accordion-item">
          <h2 class="accordion-header">
            <button class="accordion-button custom-button ${isActive ? '' : 'collapsed'}" type="button"
              data-bs-toggle="collapse" data-bs-target="#collapse-${c.slug}" aria-expanded="${isActive}">
              ${escapeHtml(c.name)}
            </button>
          </h2>
          <div id="collapse-${c.slug}" class="accordion-collapse collapse ${isActive ? 'show' : ''}" data-bs-parent="#mainAccordion">
            <div class="accordion-body">
              <ul class="list-unstyled">
                <li><a href="${categoryUrl(c.slug)}" class="accordion-link">Voir tout</a></li>
                ${links}
              </ul>
            </div>
          </div>
        </div>`;
      })
      .join('');
  }

  function renderCategoryItems(categorySlug, query) {
    const row = document.getElementById('categoryItemsRow');
    const empty = document.getElementById('categoryItemsEmpty');
    if (!row) return;

    const list = filterItems(categorySlug, query);
    if (!list.length) {
      row.innerHTML = '';
      if (empty) empty.hidden = false;
      return;
    }
    if (empty) empty.hidden = true;

    row.innerHTML = list
      .map(
        (p) => `
      <div class="col-md-6 category-item-card">
        <a href="${productUrl(p.slug)}" class="no-link">
          <div class="custom-card">
            <img src="${p.image}" alt="${escapeHtml(p.name)}">
            <h5>${escapeHtml(p.name)}</h5>
            <p>${escapeHtml(p.subtitle)}</p>
            <p class="prix-recommande">Prix Recommandé</p>
            <p><strong>${escapeHtml(p.price)}</strong></p>
          </div>
        </a>
      </div>`
      )
      .join('');
  }

  /* ——— Product detail (prduct.html) ——— */
  function initProductPage() {
    const params = new URLSearchParams(window.location.search);
    const slug = params.get('id');

    load().then(() => {
      let item = slug ? getItem(slug) : null;
      if (!item && items.length) {
        window.location.replace(productUrl(items[0].slug));
        return;
      }
      if (!item) {
        const main = document.getElementById('productDetailRoot');
        if (main) main.innerHTML = '<p class="p-5 text-center">Produit introuvable. <a href="index.html">Retour accueil</a></p>';
        return;
      }

      document.title = `${item.name} - Yamaha - mediazone`;

      const cat = getCategory(item.categorySlug);
      const bc = document.getElementById('productBreadcrumb');
      if (bc) {
        bc.innerHTML = `
          <li class="breadcrumb-item"><a href="index.html">Accueil</a></li>
          <li class="breadcrumb-item"><a href="${categoryUrl(item.categorySlug)}">Produits</a></li>
          <li class="breadcrumb-item"><a href="${categoryUrl(item.categorySlug)}">${escapeHtml(cat?.name || '')}</a></li>
          <li class="breadcrumb-item active">${escapeHtml(item.name)}</li>`;
      }

      const hero = document.getElementById('productHeroImg');
      if (hero) {
        hero.src = cat?.hero || item.image;
        hero.alt = item.name;
      }

      const mainImg = document.getElementById('mainImage');
      const thumbs = document.getElementById('productThumbs');
      const gallery = item.gallery.length ? item.gallery : [item.image];

      if (mainImg) {
        mainImg.src = gallery[0];
        mainImg.alt = item.name;
      }
      if (thumbs) {
        thumbs.innerHTML = gallery
          .map(
            (src, idx) =>
              `<img src="${src}" class="img-thumbnail me-2 thumb ${idx === 0 ? 'active' : ''}" data-src="${src}" alt="" />`
          )
          .join('');
        thumbs.querySelectorAll('.thumb').forEach((thumb) => {
          thumb.addEventListener('click', () => {
            thumbs.querySelectorAll('.thumb').forEach((t) => t.classList.remove('active'));
            thumb.classList.add('active');
            if (mainImg) mainImg.src = thumb.getAttribute('data-src');
          });
        });
      }

      const title = document.getElementById('productTitle');
      if (title) title.innerHTML = `${escapeHtml(item.subtitle)} — <span class="text-dark">${escapeHtml(item.name)}</span>`;

      const boxTitle = document.getElementById('productBoxTitle');
      if (boxTitle) boxTitle.textContent = `${item.name} - ${item.subtitle}`.toUpperCase();

      const desc = document.getElementById('productDescription');
      if (desc) desc.textContent = item.description;

      const price = document.getElementById('productPrice');
      if (price) price.textContent = item.price;
    });
  }

  function initGlobalNav() {
    document.querySelectorAll('.navbar-brand, [data-home-link]').forEach((a) => {
      a.setAttribute('href', homeUrl());
    });

    document.querySelectorAll('[data-scroll-nouveautes]').forEach((a) => {
      a.setAttribute('href', homeUrl('#nouveautes'));
    });

    document.querySelectorAll('[data-catalog-slug]').forEach((el) => {
      el.setAttribute('href', categoryUrl(el.getAttribute('data-catalog-slug')));
    });
  }

  function scrollToHash() {
    const hash = window.location.hash;
    if (!hash) return;
    const el = document.querySelector(hash);
    if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
  }

  function init(page) {
    ensureSearchModal();
    bindSearchTriggers();

    load()
      .then(() => {
        initGlobalNav();
        if (page === 'home') {
          initHome();
          scrollToHash();
        }
        if (page === 'category') initCategoryPage();
        if (page === 'product') initProductPage();
      })
      .catch((err) => console.error(err));
  }

  return {
    load,
    searchAll,
    filterCategories,
    filterItems,
    getCategory,
    getItem,
    categoryUrl,
    productUrl,
    homeUrl,
    openSearch,
    closeSearch,
    saveRecent,
    init,
  };
})();
