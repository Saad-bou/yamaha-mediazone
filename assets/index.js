$(window).on('load', function () {
  const siteHeader = document.querySelector('.site-header');
  if (siteHeader) {
    const onScroll = () => siteHeader.classList.toggle('is-scrolled', window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  const dropdownToggle = document.querySelector('#navbarDropdown');
  const dropdownMenu = document.querySelector('#navbarNav .dropdown-menu');
  const navItems = document.querySelectorAll('#navbarNav .navbar-nav > .nav-item:not(.dropdown)');

  if (dropdownToggle && dropdownMenu) {
    dropdownToggle.addEventListener('click', function (e) {
      if (window.innerWidth >= 992) return;
      e.preventDefault();
      dropdownMenu.classList.toggle('show');
      navItems.forEach((item) => item.classList.toggle('hide'));
    });
    document.addEventListener('click', function (e) {
      if (!dropdownToggle.contains(e.target) && !dropdownMenu.contains(e.target)) {
        dropdownMenu.classList.remove('show');
        navItems.forEach((item) => item.classList.remove('hide'));
      }
    });
  }

  const mobileProduitsToggle = document.querySelector('[data-mobile-dropdown="produits"]');
  const mobileProduitsPanel = document.getElementById('mobileProduitsPanel');
  const mobileDropdownWrap = mobileProduitsToggle?.closest('.site-mobile-nav__dropdown');

  if (mobileProduitsToggle && mobileProduitsPanel) {
    mobileProduitsToggle.addEventListener('click', function () {
      const isOpen = mobileDropdownWrap.classList.toggle('is-open');
      mobileProduitsToggle.setAttribute('aria-expanded', isOpen);
      mobileProduitsPanel.hidden = !isOpen;
    });
  }

  const mobileNav = document.getElementById('mobileNav');
  if (mobileNav) {
    mobileNav.querySelectorAll('a.nav-link, a.dropdown-item').forEach((link) => {
      link.addEventListener('click', () => {
        const instance = bootstrap.Offcanvas.getInstance(mobileNav);
        if (instance) instance.hide();
      });
    });
  }

  const prevButton = document.querySelector('.arrow-left');
  const nextButton = document.querySelector('.arrow-right');

  function bindCarousel() {
    const productItems = document.querySelectorAll('.product-row .product-item');
    if (!prevButton || !nextButton || !productItems.length) return;

    let currentIndex = 0;
    const itemsToShow = Math.min(3, productItems.length);

    function showItems() {
      productItems.forEach((item, index) => {
        item.classList.toggle('show', index >= currentIndex && index < currentIndex + itemsToShow);
      });
    }

    prevButton.onclick = () => {
      if (currentIndex > 0) {
        currentIndex--;
        showItems();
      }
    };
    nextButton.onclick = () => {
      if (currentIndex + itemsToShow < productItems.length) {
        currentIndex++;
        showItems();
      }
    };
    showItems();
  }

  bindCarousel();
  document.addEventListener('catalog:featured-rendered', bindCarousel);
});
