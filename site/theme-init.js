(function () {
  var saved;
  try {
    saved = localStorage.getItem('taro_plugins_theme');
  } catch (e) {}
  var dark =
    saved === 'dark' ||
    (saved !== 'light' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  var root = document.documentElement;
  root.classList.toggle('dark', dark);
  root.style.colorScheme = dark ? 'dark' : 'light';
  var meta = document.querySelector('meta[name="theme-color"]');
  var chrome = meta && (dark ? meta.dataset.dark : meta.dataset.light);
  if (chrome) {
    root.style.backgroundColor = chrome;
    meta.setAttribute('content', chrome);
  }
})();
