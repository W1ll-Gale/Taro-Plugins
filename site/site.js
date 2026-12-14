(function () {
  // 1. Light / dark theme toggle
  var toggle = document.querySelector('[data-theme-toggle]');
  if (toggle) {
    toggle.addEventListener('click', function () {
      var root = document.documentElement;
      var nextDark = !root.classList.contains('dark');
      root.classList.toggle('dark', nextDark);
      root.style.colorScheme = nextDark ? 'dark' : 'light';
      try {
        localStorage.setItem('taro_plugins_theme', nextDark ? 'dark' : 'light');
      } catch (e) {}
      var meta = document.querySelector('meta[name="theme-color"]');
      var chrome = meta && (nextDark ? meta.dataset.dark : meta.dataset.light);
      if (chrome) {
        root.style.backgroundColor = chrome;
        meta.setAttribute('content', chrome);
      }
      toggle.setAttribute('aria-label', nextDark ? 'Switch to light mode' : 'Switch to dark mode');
    });
  }

  // 2. Copy-to-clipboard buttons
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-copy]');
    if (!btn) return;
    var value = btn.getAttribute('data-copy');
    if (value === null) return;

    function markCopied() {
      var labelEl = btn.querySelector('[data-copy-label]') || btn;
      var prev = btn.getAttribute('data-orig-label') || labelEl.textContent;
      btn.setAttribute('data-orig-label', prev);
      btn.setAttribute('data-copied', 'true');
      labelEl.textContent = 'Copied';
      clearTimeout(btn._copyTimer);
      btn._copyTimer = setTimeout(function () {
        btn.removeAttribute('data-copied');
        labelEl.textContent = prev;
      }, 1600);
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(value).then(markCopied).catch(function () {});
    } else {
      var ta = document.createElement('textarea');
      ta.value = value;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        markCopied();
      } catch (err) {}
      document.body.removeChild(ta);
    }
  });

  // 3. Directory search & tag filter
  var searchInput = document.querySelector('[data-plugin-search]');
  var cards = Array.prototype.slice.call(document.querySelectorAll('[data-plugin-card]'));
  var filterBtns = Array.prototype.slice.call(document.querySelectorAll('[data-plugin-filter]'));
  var emptyState = document.querySelector('[data-plugin-empty]');
  var countEl = document.querySelector('[data-plugin-count]');

  if (cards.length > 0 && (searchInput || filterBtns.length > 0)) {
    var activeFilter = 'all';

    function applyFilter() {
      var q = searchInput ? searchInput.value.trim().toLowerCase() : '';
      var visible = 0;
      cards.forEach(function (card) {
        var haystack = (card.getAttribute('data-search') || '').toLowerCase();
        var tags = (card.getAttribute('data-tags') || '').toLowerCase().split(',').filter(Boolean);
        var isOfficial = card.getAttribute('data-official') === 'true';

        var matchesQuery = !q || haystack.indexOf(q) !== -1;
        var matchesFilter =
          activeFilter === 'all' ||
          (activeFilter === 'official' ? isOfficial : tags.indexOf(activeFilter) !== -1);

        var show = matchesQuery && matchesFilter;
        card.hidden = !show;
        if (show) visible++;
      });

      if (emptyState) emptyState.hidden = visible > 0;
      if (countEl) countEl.textContent = String(visible);
    }

    if (searchInput) {
      searchInput.addEventListener('input', applyFilter);
    }

    filterBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        activeFilter = btn.getAttribute('data-plugin-filter') || 'all';
        filterBtns.forEach(function (b) {
          b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
        });
        applyFilter();
      });
    });
  }
})();
