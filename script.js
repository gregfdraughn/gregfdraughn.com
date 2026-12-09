(function () {
  var root = document.documentElement;

  // Theme toggle
  var toggle = document.querySelector('.theme-toggle');
  function isDark() {
    if (root.dataset.theme) return root.dataset.theme === 'dark';
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  toggle.addEventListener('click', function () {
    var next = isDark() ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem('theme', next); } catch (e) {}
  });

  // Mobile nav
  var navToggle = document.querySelector('.nav-toggle');
  var links = document.getElementById('nav-links');
  navToggle.addEventListener('click', function () {
    var open = links.classList.toggle('open');
    navToggle.setAttribute('aria-expanded', String(open));
  });
  links.querySelectorAll('a').forEach(function (a) {
    a.addEventListener('click', function () {
      links.classList.remove('open');
      navToggle.setAttribute('aria-expanded', 'false');
    });
  });

  // Expand / collapse all experience items
  var expand = document.getElementById('expand-all');
  var items = document.querySelectorAll('.timeline details');
  expand.addEventListener('click', function () {
    var allOpen = Array.prototype.every.call(items, function (d) { return d.open; });
    items.forEach(function (d) { d.open = !allOpen; });
    expand.textContent = allOpen ? 'Expand all' : 'Collapse all';
  });

  // Copy email
  var copy = document.getElementById('copy-email');
  copy.addEventListener('click', function () {
    var email = copy.dataset.email;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(email).then(function () {
        copy.textContent = 'Copied!';
        setTimeout(function () { copy.textContent = 'Copy email'; }, 1800);
      });
    }
  });

  // Reveal on scroll
  var reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { threshold: 0.12 });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('in'); });
  }

  // Active nav link
  var sections = document.querySelectorAll('main section[id]');
  var navLinks = document.querySelectorAll('.nav-links a');
  if ('IntersectionObserver' in window) {
    var so = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          navLinks.forEach(function (a) {
            a.classList.toggle('active', a.getAttribute('href') === '#' + e.target.id);
          });
        }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach(function (s) { so.observe(s); });
  }

  var photos = Array.prototype.slice.call(document.querySelectorAll('.photo'));

  // Travel: lightbox
  var lb = document.querySelector('.lightbox');
  var lbImg = lb.querySelector('img');
  var lbCap = lb.querySelector('figcaption');
  var current = 0;
  function visible() { return photos.filter(function (p) { return !p.hidden; }); }
  function show(photo) {
    var btn = photo.querySelector('.photo-btn');
    var img = photo.querySelector('img');
    lbImg.src = btn.dataset.full;
    lbImg.alt = img.alt;
    lbCap.textContent = photo.querySelector('figcaption').textContent;
    current = visible().indexOf(photo);
  }
  function step(d) {
    var list = visible();
    if (!list.length) return;
    show(list[(current + d + list.length) % list.length]);
  }
  photos.forEach(function (p) {
    p.querySelector('.photo-btn').addEventListener('click', function () {
      show(p);
      if (lb.showModal) lb.showModal(); else lb.setAttribute('open', '');
    });
  });
  lb.querySelector('.lb-close').addEventListener('click', function () { lb.close(); });
  lb.querySelector('.lb-prev').addEventListener('click', function () { step(-1); });
  lb.querySelector('.lb-next').addEventListener('click', function () { step(1); });
  lb.addEventListener('click', function (e) { if (e.target === lb) lb.close(); });
  lb.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') step(-1);
    if (e.key === 'ArrowRight') step(1);
  });
  lb.addEventListener('close', function () { lbImg.removeAttribute('src'); });

  document.getElementById('year').textContent = new Date().getFullYear();
})();
