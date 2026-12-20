/* Mobile Price Nepal - search, finder, compare, EMI. No dependencies. */
(function () {
  'use strict';

  /* ---------- pure helpers (also exported for tests) ---------- */

  // Nepali digit grouping: 279900 -> "Rs. 2,79,900"
  function rs(n) {
    var s = String(Math.round(n));
    if (s.length <= 3) return 'Rs. ' + s;
    var last3 = s.slice(-3);
    var rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    return 'Rs. ' + rest + ',' + last3;
  }

  function norm(s) {
    return String(s).toLowerCase()
      .replace(/\+/g, ' plus ')
      .replace(/(\d)\s+(gb|tb)\b/g, '$1$2')
      .replace(/[^a-z0-9]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function searchPhones(list, q) {
    var toks = norm(q).split(' ').filter(Boolean);
    if (!toks.length) return [];
    var out = list.filter(function (p) {
      return toks.every(function (t) { return p._n.indexOf(t) !== -1; });
    });
    out.sort(function (a, b) {
      return a.model.length - b.model.length || a.price - b.price;
    });
    return out;
  }

  // method: 'reducing' (bank style) or 'flat' (some stores)
  function emi(principal, annualRate, months, method) {
    var r = annualRate / 12 / 100, m, total;
    if (months <= 0 || principal <= 0) return { emi: 0, total: 0, interest: 0 };
    if (method === 'flat') {
      var interest = principal * (annualRate / 100) * (months / 12);
      total = principal + interest;
      m = total / months;
    } else if (r === 0) {
      m = principal / months;
      total = principal;
    } else {
      var f = Math.pow(1 + r, months);
      m = principal * r * f / (f - 1);
      total = m * months;
    }
    return { emi: m, total: total, interest: total - principal };
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { rs: rs, norm: norm, searchPhones: searchPhones, emi: emi };
  }
  if (typeof document === 'undefined') return;

  /* ---------- DOM helpers ---------- */

  function $(id) { return document.getElementById(id); }
  var PH = window.PHONES || [];
  PH.forEach(function (p) { p._n = norm(p.name); });
  var byId = {};
  PH.forEach(function (p) { byId[p.id] = p; });

  function setParams(obj) {
    try {
      var u = new URL(location.href);
      Object.keys(obj).forEach(function (k) {
        if (obj[k] === '' || obj[k] == null) u.searchParams.delete(k);
        else u.searchParams.set(k, obj[k]);
      });
      history.replaceState(null, '', u.pathname + (u.search ? u.search : ''));
    } catch (e) { /* ignore */ }
  }
  function getParam(k) {
    try { return new URL(location.href).searchParams.get(k) || ''; } catch (e) { return ''; }
  }

  function badge(p) {
    if (!p.chg) return '';
    var d = p.price - p.chg.prev;
    if (!d) return '';
    return '<span class="chg ' + (d > 0 ? 'up' : 'down') + '" title="Changed ' + esc(p.chg.date) + '">' +
      (d > 0 ? 'Up ' : 'Down ') + rs(Math.abs(d)).replace('Rs. ', '') + '</span>';
  }

  function row(p, extra) {
    return '<li><div class="rowmain"><a class="nm" href="' + esc(p.url) + '">' + esc(p.model) +
      ' <span class="var">' + esc(p.label) + '</span></a>' + badge(p) +
      '<span class="lead" aria-hidden="true"></span><span class="pr">' + rs(p.price) + '</span></div>' +
      '<div class="acts"><a href="' + esc(p.url) + '">Details</a>' +
      '<a href="/compare/?a=' + encodeURIComponent(p.id) + '">Compare</a>' +
      '<a href="/emi-calculator/?price=' + p.price + '">EMI</a>' + (extra || '') + '</div></li>';
  }

  /* ---------- home search ---------- */

  var searchForm = $('search-form');
  if (searchForm) {
    var box = $('q'), out = $('results'), shown = 30;
    var render = function () {
      var q = box.value;
      if (!norm(q)) { out.innerHTML = ''; return; }
      var list = searchPhones(PH, q);
      if (!list.length) {
        out.innerHTML = '<p class="hint">No phone matches "' + esc(q.trim()) + '". Try the model name only, like "A17" or "iPhone 16".</p>';
        return;
      }
      var html = '<p class="count">' + list.length + (list.length === 1 ? ' variant' : ' variants') + ' found</p><ul class="ledger">';
      list.slice(0, shown).forEach(function (p) { html += row(p); });
      html += '</ul>';
      if (list.length > shown) html += '<p><button type="button" class="btn alt" id="more">Show all ' + list.length + '</button></p>';
      out.innerHTML = html;
      var more = $('more');
      if (more) more.onclick = function () { shown = 9999; render(); };
    };
    box.addEventListener('input', function () { shown = 30; render(); setParams({ q: box.value.trim() }); });
    searchForm.addEventListener('submit', function (e) { e.preventDefault(); render(); out.scrollIntoView({ block: 'start' }); });
    document.querySelectorAll('[data-q]').forEach(function (a) {
      a.addEventListener('click', function (e) { e.preventDefault(); box.value = a.getAttribute('data-q'); shown = 30; render(); setParams({ q: box.value }); box.focus(); });
    });
    var q0 = getParam('q');
    if (q0) { box.value = q0; render(); }
  }

  /* ---------- sort toggle for static lists ---------- */

  document.querySelectorAll('[data-sort-for]').forEach(function (btn) {
    var ul = $(btn.getAttribute('data-sort-for'));
    if (!ul) return;
    var asc = true;
    btn.addEventListener('click', function () {
      var items = Array.prototype.slice.call(ul.children);
      asc = !asc;
      items.sort(function (a, b) { return (asc ? 1 : -1) * (a.getAttribute('data-price') - b.getAttribute('data-price')); });
      items.forEach(function (li) { ul.appendChild(li); });
      btn.textContent = asc ? 'Showing lowest price first. Reverse' : 'Showing highest price first. Reverse';
    });
  });

  /* ---------- find a phone ---------- */

  var finder = $('finder');
  if (finder) {
    var fb = $('f-budget'), fr = $('f-ram'), fs = $('f-storage'), fo = $('f-sort');
    var brandBoxes = finder.querySelectorAll('input[name=brand]');
    var res = $('f-results'), cnt = $('f-count');

    var readBrands = function () {
      var b = [];
      brandBoxes.forEach(function (c) { if (c.checked) b.push(c.value); });
      return b;
    };
    var run = function () {
      var max = parseInt(fb.value, 10) || 0;
      var ram = parseInt(fr.value, 10) || 0;
      var sto = parseInt(fs.value, 10) || 0;
      var brands = readBrands();
      var list = PH.filter(function (p) {
        if (max && p.price > max) return false;
        if (ram && (p.ram == null || p.ram < ram)) return false;
        if (sto && (p.storage == null || p.storage < sto)) return false;
        if (brands.length && brands.indexOf(p.brand) === -1) return false;
        return true;
      });
      var mode = fo.value;
      list.sort(function (a, b) {
        if (mode === 'high') return b.price - a.price;
        if (mode === 'gb') return (a.price / (a.storage || 1e9)) - (b.price / (b.storage || 1e9));
        return a.price - b.price;
      });
      cnt.textContent = list.length ? list.length + (list.length === 1 ? ' variant fits' : ' variants fit') : '';
      if (!list.length) {
        res.innerHTML = '<p class="hint">Nothing matches these filters. Raise the budget or lower the RAM and storage minimum.</p>';
      } else {
        var h = '<ul class="ledger">';
        list.forEach(function (p) {
          var per = p.storage ? '<span>' + rs(p.price / p.storage) + ' per GB of storage</span>' : '';
          h += row(p, per);
        });
        res.innerHTML = h + '</ul>';
      }
      setParams({
        max: max || '', ram: ram || '', storage: sto || '', sort: mode === 'low' ? '' : mode,
        brand: brands.join(',')
      });
    };
    var p0 = { max: getParam('max'), ram: getParam('ram'), storage: getParam('storage'), sort: getParam('sort'), brand: getParam('brand') };
    if (p0.max) fb.value = p0.max;
    if (p0.ram) fr.value = p0.ram;
    if (p0.storage) fs.value = p0.storage;
    if (p0.sort) fo.value = p0.sort;
    if (p0.brand) {
      var want = p0.brand.split(',');
      brandBoxes.forEach(function (c) { c.checked = want.indexOf(c.value) !== -1; });
    }
    [fb, fr, fs, fo].forEach(function (el) { el.addEventListener('input', run); el.addEventListener('change', run); });
    brandBoxes.forEach(function (c) { c.addEventListener('change', run); });
    finder.querySelectorAll('[data-budget]').forEach(function (b) {
      b.addEventListener('click', function () { fb.value = b.getAttribute('data-budget'); run(); });
    });
    run();
  }

  /* ---------- compare ---------- */

  var cmp = $('compare');
  if (cmp) {
    var sels = [$('c1'), $('c2'), $('c3')];
    var groups = {};
    PH.forEach(function (p) { (groups[p.brand] = groups[p.brand] || []).push(p); });
    var opts = '<option value="">Choose a phone</option>';
    Object.keys(groups).sort().forEach(function (b) {
      opts += '<optgroup label="' + esc(b) + '">';
      groups[b].slice().sort(function (x, y) { return x.name < y.name ? -1 : 1; }).forEach(function (p) {
        opts += '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>';
      });
      opts += '</optgroup>';
    });
    var keys = ['a', 'b', 'c'];
    sels.forEach(function (s, i) {
      s.innerHTML = opts;
      var v = getParam(keys[i]);
      if (v && byId[v]) s.value = v;
      s.addEventListener('change', show);
    });
    function show() {
      var chosen = sels.map(function (s) { return byId[s.value]; }).filter(Boolean);
      var params = {};
      sels.forEach(function (s, i) { params[keys[i]] = s.value; });
      setParams(params);
      var box = $('c-out');
      if (chosen.length < 2) {
        box.innerHTML = '<p class="hint">Pick at least two phones to compare.</p>';
        return;
      }
      var min = Math.min.apply(null, chosen.map(function (p) { return p.price; }));
      var perGb = chosen.map(function (p) { return p.storage ? p.price / p.storage : null; });
      var minPer = Math.min.apply(null, perGb.filter(function (x) { return x != null; }));
      var specKeys = [];
      chosen.forEach(function (p) {
        var sp = (window.SPECS || {})[p.model];
        if (sp) Object.keys(sp).forEach(function (k) { if (specKeys.indexOf(k) === -1) specKeys.push(k); });
      });
      var h = '<div class="scroll"><table class="t"><thead><tr><th></th>';
      chosen.forEach(function (p) {
        h += '<th><a href="' + esc(p.url) + '">' + esc(p.model) + '</a><br><span class="var" style="margin:0">' + esc(p.label) + '</span></th>';
      });
      h += '</tr></thead><tbody>';
      var line = function (label, fn, bestFn) {
        h += '<tr><th scope="row">' + label + '</th>';
        chosen.forEach(function (p, i) {
          h += '<td class="' + (bestFn && bestFn(p, i) ? 'best' : '') + '">' + fn(p, i) + '</td>';
        });
        h += '</tr>';
      };
      line('Brand', function (p) { return esc(p.brand); });
      line('Price', function (p) { return rs(p.price); }, function (p) { return p.price === min && chosen.length > 1; });
      line('Extra over cheapest', function (p) { return p.price === min ? 'Cheapest' : '+ ' + rs(p.price - min); });
      line('RAM', function (p) { return p.ram ? p.ram + ' GB' : 'Not listed'; });
      line('Storage', function (p) { return p.storage ? (p.storage >= 1024 ? p.storage / 1024 + ' TB' : p.storage + ' GB') : 'Not listed'; });
      line('Price per GB of storage', function (p, i) { return perGb[i] ? rs(perGb[i]) : '-'; },
        function (p, i) { return perGb[i] != null && perGb[i] === minPer; });
      specKeys.forEach(function (k) {
        line(esc(k), function (p) { var sp = (window.SPECS || {})[p.model]; return sp && sp[k] ? esc(sp[k]) : '-'; });
      });
      h += '</tbody></table></div>';
      box.innerHTML = h;
    }
    show();
  }

  /* ---------- EMI ---------- */

  var emiForm = $('emi');
  if (emiForm) {
    var ep = $('e-price'), ed = $('e-down'), em = $('e-months'), er = $('e-rate'), eM = $('e-method'), eo = $('e-out');
    var p1 = parseInt(getParam('price'), 10);
    if (p1 > 0) ep.value = p1;
    var calc = function () {
      var price = parseFloat(ep.value) || 0;
      var downPct = Math.min(Math.max(parseFloat(ed.value) || 0, 0), 90);
      var months = parseInt(em.value, 10);
      var rate = Math.max(parseFloat(er.value) || 0, 0);
      var down = price * downPct / 100;
      var loan = price - down;
      var r = emi(loan, rate, months, eM.value);
      var kv = function (k, v, strong) {
        return '<li><div class="rowmain"><span class="nm" style="font-weight:' + (strong ? 700 : 500) + '">' + k + '</span><span class="lead" aria-hidden="true"></span><span class="pr">' + v + '</span></div></li>';
      };
      eo.innerHTML = '<div class="lab">Monthly EMI for ' + months + ' months</div><div class="big">' + rs(r.emi) + '</div>' +
        '<ul class="ledger">' + kv('Phone price', rs(price)) + kv('Down payment (' + downPct + '%)', rs(down)) +
        kv('Amount financed', rs(loan)) + kv('Total interest', rs(r.interest)) +
        kv('Total you pay, including down payment', rs(r.total + down), true) + '</ul>';
      setParams({ price: price || '' });
    };
    [ep, ed, em, er, eM].forEach(function (el) { el.addEventListener('input', calc); el.addEventListener('change', calc); });
    calc();
  }
})();
