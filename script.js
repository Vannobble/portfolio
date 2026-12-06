// Portfolio: menu, count-up, reveal, data rendering, filters, project modal and contact form.
(function () {
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Visitors can pause every looping animation with the button in the hero.
    var motionPaused = false;
    try { motionPaused = localStorage.getItem('motion-paused') === '1'; } catch (e) {}
    var motionHooks = [];
    // Data sources live in scripts/content-config.js.
    var SOURCES = window.CONTENT_SOURCES || {};
    var EMAILJS = { publicKey: 'SAgyJYBURfhW8zjz9', service: 'service_bflauor', template: 'template_10cy6yb' };

    // ---------- helpers ----------
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function safeUrl(u) { return /^(https?:\/\/|\.\/|\/)/i.test(u || '') ? u : ''; }

    // Minimal CSV parser that understands quoted fields.
    function parseCsv(text) {
        var rows = [], row = [], field = '', q = false;
        for (var i = 0; i < text.length; i++) {
            var c = text[i];
            if (q) {
                if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
                else if (c === '"') q = false;
                else field += c;
            } else if (c === '"') q = true;
            else if (c === ',') { row.push(field); field = ''; }
            else if (c === '\n' || c === '\r') {
                if (c === '\r' && text[i + 1] === '\n') i++;
                row.push(field); rows.push(row); row = []; field = '';
            } else field += c;
        }
        if (field || row.length) { row.push(field); rows.push(row); }
        var head = rows.shift() || [];
        return rows.filter(function (r) { return r.some(Boolean); }).map(function (r) {
            var o = {}; head.forEach(function (h, k) { o[h.trim()] = (r[k] || '').trim(); }); return o;
        });
    }

    // ---------- light / dark theme ----------
    // The starting theme is set by an inline script in <head>; this only handles the toggle.
    var themeBtn = document.querySelector('.theme-toggle');
    function applyTheme(theme, save) {
        var root = document.documentElement;
        root.setAttribute('data-theme', theme);
        if (save) { try { localStorage.setItem('theme', theme); } catch (e) {} }
        if (themeBtn) {
            var dark = theme === 'dark';
            themeBtn.setAttribute('aria-pressed', String(dark));
            themeBtn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
            themeBtn.querySelector('i').className = 'fas ' + (dark ? 'fa-sun' : 'fa-moon');
        }
    }
    applyTheme(document.documentElement.getAttribute('data-theme') || 'light', false);
    if (themeBtn) themeBtn.addEventListener('click', function () {
        var root = document.documentElement;
        root.classList.add('theme-anim');
        applyTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark', true);
        setTimeout(function () { root.classList.remove('theme-anim'); }, 400);
    });
    // Follow the system setting until the visitor picks a theme.
    var systemDark = window.matchMedia('(prefers-color-scheme: dark)');
    var onSystem = function (e) {
        var saved = null;
        try { saved = localStorage.getItem('theme'); } catch (err) {}
        if (!saved) applyTheme(e.matches ? 'dark' : 'light', false);
    };
    if (systemDark.addEventListener) systemDark.addEventListener('change', onSystem);

    // ---------- broken image fallback ----------
    document.addEventListener('error', function (e) {
        var img = e.target;
        if (!img || img.tagName !== 'IMG' || img.dataset.failed) return;
        img.dataset.failed = '1';
        var box = document.createElement('span');
        box.className = 'img-fallback';
        box.setAttribute('role', 'img');
        box.setAttribute('aria-label', img.alt || 'Image unavailable');
        box.innerHTML = '<i class="fas fa-image" aria-hidden="true"></i>';
        img.replaceWith(box);
    }, true);

    // ---------- mobile menu ----------
    var menuBtn = document.querySelector('.menu-btn');
    var links = document.getElementById('nav-links');
    if (menuBtn && links) {
        function setMenu(open) {
            menuBtn.setAttribute('aria-expanded', String(open));
            menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
            document.body.classList.toggle('menu-open', open);
        }
        menuBtn.addEventListener('click', function () { setMenu(menuBtn.getAttribute('aria-expanded') !== 'true'); });
        links.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });
    }

    // Header gets a stronger background once the page scrolls.
    var header = document.querySelector('.site-header');
    function onScroll() { if (header) header.classList.toggle('scrolled', window.scrollY > 10); }
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();

    // ---------- count-up ----------
    document.querySelectorAll('[data-count]').forEach(function (el) {
        var target = parseFloat(el.dataset.count);
        var decimals = parseInt(el.dataset.decimals || '0', 10);
        if (reduce) { el.textContent = target.toFixed(decimals); return; }
        var start = null;
        function tick(now) {
            if (!start) start = now;
            var p = Math.min((now - start) / 1400, 1);
            el.textContent = (target * (1 - Math.pow(1 - p, 3))).toFixed(decimals);
            if (p < 1) requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
    });

    // ---------- reveal on scroll (also for cards rendered later) ----------
    var io = null;
    if (!reduce && 'IntersectionObserver' in window) {
        document.documentElement.classList.add('js-reveal');
        io = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (entry.isIntersecting) { entry.target.classList.add('in'); io.unobserve(entry.target); }
            });
        }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    }
    // Cards in a grid appear one after another instead of all at once.
    var GROUPS = '.bento, .certs, .glass-quotes, .project-grid';
    function stagger(root) {
        var groups = [].slice.call(root.querySelectorAll(GROUPS));
        if (root.matches && root.matches(GROUPS)) groups.push(root);
        groups.forEach(function (g) {
            [].forEach.call(g.children, function (el, i) {
                if (!el.classList.contains('reveal') || el.classList.contains('in')) return;
                el.style.transitionDelay = (i % 4) * 110 + 'ms';
                el.addEventListener('transitionend', function clear() {
                    el.style.transitionDelay = '';
                    el.removeEventListener('transitionend', clear);
                });
            });
        });
    }
    function reveal(root) {
        if (io) stagger(root || document);
        (root || document).querySelectorAll('.reveal:not(.in)').forEach(function (el) {
            if (io) io.observe(el); else el.classList.add('in');
        });
    }
    reveal();

    // ---------- projects ----------
    // Category per project id, used by the filter on projects.html.
    var CATEGORY = {
        'lora-telemetry': ['iot'],
        'smart-plant-care': ['iot'],
        'self-balancing-robot': ['robotics'],
        'automatic-sorting-tomato': ['robotics', 'iot'],
        'pose-striker': ['ai'],
        'fuzzy-library-recommender': ['ai'],
        'fuzzy-school-recommender': ['ai'],
        'voice-noise-filtering': ['ai']
    };
    var projects = [];
    var projectsReady = fetch(SOURCES.projectsFallbackUrl || './data/projects.json')
        .then(function (r) { return r.json(); })
        .then(function (d) { projects = d; return d; })
        .catch(function () { return []; });

    function projectCard(p) {
        var cats = (CATEGORY[p.id] || []).join(' ');
        var links = '<button class="p-link dark" data-project="' + esc(p.id) + '"><i class="fas fa-circle-info" aria-hidden="true"></i> Details</button>';
        if (safeUrl(p.github)) links += '<a class="p-link dark" href="' + esc(p.github) + '" target="_blank" rel="noopener noreferrer"><i class="fab fa-github" aria-hidden="true"></i> Code</a>';
        if (safeUrl(p.demo)) links += '<a class="p-link dark" href="' + esc(p.demo) + '" target="_blank" rel="noopener noreferrer"><i class="fas fa-play" aria-hidden="true"></i> Demo</a>';
        return '<article class="tilt p-card reveal" data-cats="' + cats + '">' +
            '<div class="p-img"><img src="' + esc(safeUrl(p.image)) + '" alt="' + esc(p.alt || p.title) + '" width="800" height="500" loading="lazy"></div>' +
            '<div class="p-body">' +
            '<ul class="chips light">' + (p.tags || []).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' +
            '<h3>' + esc(p.title) + '</h3><p>' + esc(p.description || p.summary) + '</p>' +
            '<div class="p-actions">' + links + '</div></div></article>';
    }

    var projectGrid = document.querySelector('[data-projects]');
    if (projectGrid) {
        projectsReady.then(function (list) {
            projectGrid.innerHTML = list.length ? list.map(projectCard).join('') : '<p class="loading">Projects could not be loaded.</p>';
            reveal(projectGrid);
            setupFilter(projectGrid, '.p-card', function (card, f) { return card.dataset.cats.split(' ').indexOf(f) !== -1; }, 'project');
        });
    }

    // ---------- project modal ----------
    var modal = document.getElementById('projectModal');
    var lastFocus = null;
    function openProject(id) {
        projectsReady.then(function () {
            var p = projects.filter(function (x) { return x.id === id; })[0];
            if (!p || !modal) return;
            var panel = modal.querySelector('.modal-panel');
            var actions = '';
            if (safeUrl(p.github)) actions += '<a class="btn btn-primary" href="' + esc(p.github) + '" target="_blank" rel="noopener noreferrer"><i class="fab fa-github" aria-hidden="true"></i> View code</a>';
            if (safeUrl(p.demo)) actions += '<a class="btn btn-outline" href="' + esc(p.demo) + '" target="_blank" rel="noopener noreferrer"><i class="fas fa-play" aria-hidden="true"></i> Watch demo</a>';
            panel.innerHTML =
                '<button class="modal-close" data-close aria-label="Close"><i class="fas fa-xmark" aria-hidden="true"></i></button>' +
                '<div class="modal-img"><img src="' + esc(safeUrl(p.image)) + '" alt="' + esc(p.alt || p.title) + '" width="820" height="410"></div>' +
                '<div class="modal-body">' +
                '<ul class="chips light">' + (p.tags || []).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' +
                '<h2 id="modalTitle">' + esc(p.title) + '</h2>' +
                '<p>' + esc(p.description) + '</p>' +
                '<dl class="facts">' +
                '<div><dt><i class="fas fa-user-gear" aria-hidden="true"></i> My role</dt><dd>' + esc(p.role) + '</dd></div>' +
                '<div><dt><i class="fas fa-screwdriver-wrench" aria-hidden="true"></i> Tools</dt><dd><ul class="chips light">' + (p.tools || []).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></dd></div>' +
                '<div><dt><i class="fas fa-chart-line" aria-hidden="true"></i> Result</dt><dd>' + esc(p.result) + '</dd></div>' +
                '</dl>' +
                (actions ? '<div class="modal-actions">' + actions + '</div>' : '') +
                '</div>';
            lastFocus = document.activeElement;
            modal.hidden = false;
            document.body.classList.add('modal-open');
            setInert(true);
            var url = new URL(window.location.href);
            url.searchParams.set('project', p.id);
            history.replaceState(null, '', url);
            panel.querySelector('.modal-close').focus();
        });
    }
    function closeProject() {
        if (!modal || modal.hidden) return;
        modal.hidden = true;
        document.body.classList.remove('modal-open');
        setInert(false);
        var url = new URL(window.location.href);
        url.searchParams.delete('project');
        history.replaceState(null, '', url);
        if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
    }
    // Keep keyboard focus inside the dialog: everything behind it becomes inert.
    function setInert(on) {
        document.querySelectorAll('body > header, body > main, body > footer, body > .to-top, body > .skip-link').forEach(function (el) {
            if (on) el.setAttribute('inert', ''); else el.removeAttribute('inert');
        });
    }
    // all-projects.html?project=<id> (and old project-details.html links) open that project.
    var deepProject = new URLSearchParams(window.location.search).get('project');
    if (deepProject && modal) openProject(deepProject);
    document.addEventListener('click', function (e) {
        var b = e.target.closest('[data-project]');
        if (b) { openProject(b.dataset.project); return; }
        if (e.target.closest('[data-close]')) closeProject();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeProject(); });

    // ---------- certificates ----------
    var TYPE_STYLE = {
        Award: ['award', 'fa-trophy'], Internship: ['intern', 'fa-briefcase'], Copyright: ['ip', 'fa-file-shield'],
        Assistantship: ['assist', 'fa-chalkboard-user'], Organization: ['org', 'fa-people-group'],
        Workshop: ['work', 'fa-screwdriver-wrench'], Course: ['work', 'fa-book-open']
    };
    function certCard(c) {
        var st = TYPE_STYLE[c.type] || ['work', 'fa-certificate'];
        return '<article class="tilt c-card reveal" data-type="' + esc(c.type) + '">' +
            '<div class="c-img"><img src="' + esc(safeUrl(c.image)) + '" alt="' + esc(c.alt || c.title + ' certificate') + '" width="800" height="600" loading="lazy" referrerpolicy="no-referrer"></div>' +
            '<div class="c-body"><span class="c-type ' + st[0] + '"><i class="fas ' + st[1] + '" aria-hidden="true"></i> ' + esc(c.type) + '</span>' +
            '<h3>' + esc(c.title) + '</h3><p>' + esc(c.org) + '</p><small>' + esc(c.date) + '</small></div></article>';
    }
    function loadCerts() {
        if (!SOURCES.certificationsCsvUrl) return fetch(SOURCES.certificationsFallbackUrl || './data/certifications.json').then(function (r) { return r.json(); });
        return fetch(SOURCES.certificationsCsvUrl)
            .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
            .then(function (t) {
                var rows = parseCsv(t).map(function (r) {
                    r.featured = String(r.featured).toUpperCase() === 'TRUE'; return r;
                }).filter(function (r) { return r.title; });
                if (!rows.length) throw new Error('empty');
                return rows;
            })
            .catch(function () { return fetch(SOURCES.certificationsFallbackUrl || './data/certifications.json').then(function (r) { return r.json(); }); });
    }
    var certGrid = document.querySelector('[data-certs]');
    if (certGrid) {
        loadCerts().then(function (list) {
            if (certGrid.dataset.certs === 'featured') list = list.filter(function (c) { return c.featured; }).slice(0, 4);
            certGrid.innerHTML = list.length ? list.map(certCard).join('') : '<p class="loading">Certificates could not be loaded.</p>';
            reveal(certGrid);
            setupFilter(certGrid, '.c-card', function (card, f) {
                var t = card.dataset.type;
                if (f === 'other') return ['Award', 'Internship', 'Assistantship', 'Organization'].indexOf(t) === -1;
                return t === f;
            }, 'certificate');
        });
    }

    // ---------- filter buttons ----------
    function setupFilter(grid, sel, match, noun) {
        var group = document.querySelector('.filters');
        var count = document.querySelector('.result-count');
        if (!group) return;
        function apply(f) {
            var n = 0;
            grid.querySelectorAll(sel).forEach(function (card) {
                var show = f === 'all' || match(card, f);
                card.hidden = !show; if (show) { n++; card.classList.add('in'); }
            });
            if (count) count.textContent = n + ' ' + noun + (n === 1 ? '' : 's');
            var empty = grid.querySelector('.empty-state');
            if (!n && !empty) {
                empty = document.createElement('p');
                empty.className = 'empty-state';
                empty.textContent = 'Nothing in this category yet. Choose “All” to see every ' + noun + '.';
                grid.appendChild(empty);
            }
            if (empty) empty.hidden = n > 0;
        }
        function select(b, push) {
            group.querySelectorAll('.filter').forEach(function (x) {
                var on = x === b; x.classList.toggle('active', on); x.setAttribute('aria-pressed', String(on));
            });
            apply(b.dataset.filter);
            if (push) {
                var url = new URL(window.location.href);
                if (b.dataset.filter === 'all') url.searchParams.delete('filter'); else url.searchParams.set('filter', b.dataset.filter);
                history.replaceState(null, '', url);
            }
        }
        group.addEventListener('click', function (e) {
            var b = e.target.closest('.filter'); if (b) select(b, true);
        });
        // Open with the filter from the URL, so a filtered view can be shared as a link.
        var wanted = new URLSearchParams(window.location.search).get('filter');
        var start = [].filter.call(group.querySelectorAll('.filter'), function (b) { return b.dataset.filter === wanted; })[0];
        select(start || group.querySelector('.filter'), false);
    }

    // ---------- motion layer ----------
    var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    // Scroll progress bar, back-to-top button and the journey line that fills as you scroll.
    var bar = document.querySelector('.scroll-progress');
    var toTop = document.querySelector('.to-top');
    var journey = document.querySelector('.journey');
    var ticking = false;
    function onScrollFx() {
        ticking = false;
        var max = document.documentElement.scrollHeight - window.innerHeight;
        if (bar) bar.style.setProperty('--p', (max > 0 ? window.scrollY / max : 0).toFixed(4));
        if (toTop) toTop.classList.toggle('show', window.scrollY > window.innerHeight * 0.8);
        if (journey) {
            // Reads first, writes after, so the browser lays out the page only once per frame.
            var r = journey.getBoundingClientRect();
            var cards = [].slice.call(journey.querySelectorAll('.j-card'));
            var tops = cards.map(function (card) { return card.getBoundingClientRect().top; });
            var f = Math.max(0, Math.min(1, (window.innerHeight * 0.6 - r.top) / r.height));
            var lineEnd = r.top + f * r.height;
            journey.style.setProperty('--fill', f.toFixed(4));
            cards.forEach(function (card, i) { card.classList.toggle('lit', tops[i] + 30 <= lineEnd); });
        }
    }
    window.addEventListener('scroll', function () {
        if (!ticking) { ticking = true; requestAnimationFrame(onScrollFx); }
    }, { passive: true });
    window.addEventListener('resize', onScrollFx);
    onScrollFx();

    // 3D tilt with glare on cards and the photo; cursor spotlight in the hero and on quote cards.
    if (finePointer && !reduce) {
        document.addEventListener('pointermove', function (e) {
            if (!e.target.closest) return;
            var t = e.target.closest('.tilt');
            var s = e.target.closest('.glass, .hero');
            var r = t ? t.getBoundingClientRect() : null;
            var r2 = s ? s.getBoundingClientRect() : null;
            if (t) {
                var x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
                var max = t.classList.contains('photo-ring') ? 9 : 5;
                t.style.setProperty('--ry', ((x - 0.5) * max * 2).toFixed(2) + 'deg');
                t.style.setProperty('--rx', ((0.5 - y) * max * 2).toFixed(2) + 'deg');
                t.style.setProperty('--gx', (x * 100).toFixed(1) + '%');
                t.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
            }
            if (s) {
                s.style.setProperty('--mx', (e.clientX - r2.left) + 'px');
                s.style.setProperty('--my', (e.clientY - r2.top) + 'px');
            }
        }, { passive: true });
        document.addEventListener('pointerout', function (e) {
            var t = e.target.closest && e.target.closest('.tilt');
            if (t && !t.contains(e.relatedTarget)) { t.style.removeProperty('--rx'); t.style.removeProperty('--ry'); }
        });
    }

    // Typing line under the name.
    var typer = document.querySelector('.typer');
    if (typer && !reduce) {
        var words = typer.dataset.words.split('|'), wi = 0, ci = words[0].length, deleting = true;
        function step() {
            if (motionPaused) return setTimeout(step, 400);
            var w = words[wi];
            if (deleting) {
                typer.textContent = w.slice(0, --ci);
                if (ci === 0) { deleting = false; wi = (wi + 1) % words.length; return setTimeout(step, 300); }
                return setTimeout(step, 32);
            }
            typer.textContent = w.slice(0, ++ci);
            if (ci === w.length) { deleting = true; return setTimeout(step, 1900); }
            return setTimeout(step, 60);
        }
        setTimeout(step, 2200);
    }

    // Hero background: a slowly moving network of nodes, like devices talking to each other.
    var cv = document.querySelector('.hero-net');
    if (cv && cv.getContext && !reduce) {
        var ctx = cv.getContext('2d'), pts = [], W = 0, H = 0, running = false, raf = 0;
        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        var mouse = { x: -9999, y: -9999 };
        var heroEl = cv.parentElement;
        function size() {
            var r = cv.getBoundingClientRect();
            W = r.width; H = r.height;
            cv.width = W * dpr; cv.height = H * dpr;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            var n = Math.min(85, Math.round(W * H / 15000));
            pts = [];
            for (var i = 0; i < n; i++) {
                pts.push({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - 0.5) * 0.4, vy: (Math.random() - 0.5) * 0.4, r: Math.random() * 1.6 + 0.8 });
            }
        }
        function frame() {
            ctx.clearRect(0, 0, W, H);
            var i, j, p, q, dx, dy, d;
            for (i = 0; i < pts.length; i++) {
                p = pts[i];
                dx = mouse.x - p.x; dy = mouse.y - p.y; d = Math.sqrt(dx * dx + dy * dy);
                if (d < 180 && d > 1) { p.x -= dx / d * 0.6; p.y -= dy / d * 0.6; }
                p.x += p.vx; p.y += p.vy;
                if (p.x < 0 || p.x > W) p.vx *= -1;
                if (p.y < 0 || p.y > H) p.vy *= -1;
            }
            for (i = 0; i < pts.length; i++) {
                p = pts[i];
                for (j = i + 1; j < pts.length; j++) {
                    q = pts[j]; dx = p.x - q.x; dy = p.y - q.y; d = dx * dx + dy * dy;
                    if (d < 15000) {
                        ctx.strokeStyle = 'rgba(165,180,252,' + (0.22 * (1 - d / 15000)).toFixed(3) + ')';
                        ctx.lineWidth = 1;
                        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
                    }
                }
                dx = mouse.x - p.x; dy = mouse.y - p.y; d = dx * dx + dy * dy;
                if (d < 40000) {
                    ctx.strokeStyle = 'rgba(103,232,249,' + (0.45 * (1 - d / 40000)).toFixed(3) + ')';
                    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
                }
                ctx.fillStyle = 'rgba(199,210,254,0.75)';
                ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.2832); ctx.fill();
            }
            if (running && !motionPaused) raf = requestAnimationFrame(frame);
        }
        size();
        heroEl.addEventListener('pointermove', function (e) {
            var r = cv.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
        }, { passive: true });
        heroEl.addEventListener('pointerleave', function () { mouse.x = mouse.y = -9999; });
        var rt;
        window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(size, 200); });
        // Only animate while the hero is on screen.
        new IntersectionObserver(function (entries) {
            running = entries[0].isIntersecting;
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(frame); // draws one frame even when paused
        }).observe(cv);
        motionHooks.push(function () { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); });
    }

    // Back to top also works on pages whose link is just "#".
    if (toTop) toTop.addEventListener('click', function (e) {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    });

    // ---------- hero photo slider ----------
    var slidesEl = document.getElementById('heroSlides');
    if (slidesEl) {
        var slides = [].slice.call(slidesEl.querySelectorAll('.slide'));
        var dots = [].slice.call(document.querySelectorAll('.slide-dot'));
        var visual = slidesEl.closest('.hero-visual');
        var DELAY = 5000, current = 0, timer = 0;
        visual.style.setProperty('--slide-ms', DELAY + 'ms');
        if (reduce) visual.classList.add('slide-static');

        function show(i) {
            current = (i + slides.length) % slides.length;
            var img = slides[current].querySelector('img');
            slidesEl.setAttribute('aria-label', 'Photo ' + (current + 1) + ' of ' + slides.length + ': ' +
                (img ? img.alt : '') + '. Press for the next photo.');
            slides.forEach(function (s, k) {
                var on = k === current;
                s.classList.toggle('active', on);
                if (on) s.removeAttribute('aria-hidden'); else s.setAttribute('aria-hidden', 'true');
            });
            dots.forEach(function (d, k) {
                // Re-adding the class restarts the progress animation on the active dot.
                d.classList.remove('active'); d.removeAttribute('aria-current');
                if (k === current) { void d.offsetWidth; d.classList.add('active'); d.setAttribute('aria-current', 'true'); }
            });
            schedule();
        }
        function schedule() {
            clearTimeout(timer);
            if (!reduce && !motionPaused && !visual.classList.contains('slides-paused')) timer = setTimeout(function () { show(current + 1); }, DELAY);
        }
        function pause(on) {
            visual.classList.toggle('slides-paused', on);
            if (on) clearTimeout(timer); else show(current);
        }

        // Click or tap the photo to see the next one; Enter, Space and arrow keys work too.
        slidesEl.addEventListener('click', function () { show(current + 1); });
        slidesEl.addEventListener('keydown', function (e) {
            if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(current + 1); }
            if (e.key === 'ArrowLeft') { e.preventDefault(); show(current - 1); }
        });
        // Pause while the visitor looks at or interacts with the photo.
        visual.addEventListener('mouseenter', function () { pause(true); });
        visual.addEventListener('mouseleave', function () { pause(false); });
        visual.addEventListener('focusin', function () { pause(true); });
        visual.addEventListener('focusout', function (e) { if (!visual.contains(e.relatedTarget)) pause(false); });
        document.addEventListener('visibilitychange', function () { if (document.hidden) clearTimeout(timer); else schedule(); });

        motionHooks.push(function (paused) { if (paused) clearTimeout(timer); else show(current); });
        schedule();
    }

    // ---------- pause-all-motion button ----------
    var motionBtn = document.querySelector('.motion-toggle');
    function setMotion(paused, save) {
        motionPaused = paused;
        document.documentElement.classList.toggle('motion-paused', paused);
        if (motionBtn) {
            motionBtn.setAttribute('aria-pressed', String(paused));
            motionBtn.querySelector('span').textContent = paused ? 'Play animations' : 'Pause animations';
            motionBtn.querySelector('i').className = 'fas ' + (paused ? 'fa-play' : 'fa-pause');
        }
        if (save) { try { localStorage.setItem('motion-paused', paused ? '1' : '0'); } catch (e) {} }
        motionHooks.forEach(function (fn) { fn(paused); });
    }
    if (motionBtn) motionBtn.addEventListener('click', function () { setMotion(!motionPaused, true); });
    if (motionPaused) setMotion(true, false);

    // ---------- contact form (mockup: opens the mail app; the real site uses EmailJS) ----------
    var form = document.getElementById('contactForm');
    if (form) {
        var MESSAGES = {
            name: 'Enter your name so I know who to reply to.',
            email: 'Enter an email address like name@example.com.',
            message: 'Write a short message, even one line is fine.'
        };
        function check(field) {
            var bad = !field.checkValidity();
            field.setAttribute('aria-invalid', String(bad));
            document.getElementById('err-' + field.name).textContent = bad ? MESSAGES[field.name] : '';
            return !bad;
        }
        var dirty = false;
        window.addEventListener('beforeunload', function (e) {
            if (dirty) { e.preventDefault(); e.returnValue = ''; }
        });
        // Re-check a field as soon as the visitor fixes it.
        form.addEventListener('input', function (e) {
            dirty = [form.elements.name, form.elements.email, form.elements.message].some(function (f) { return f.value.trim(); });
            if (e.target.getAttribute('aria-invalid') === 'true') check(e.target);
        });
        form.addEventListener('submit', function (e) {
            e.preventDefault();
            var note = form.querySelector('.form-note');
            var firstBad = null;
            [form.elements.name, form.elements.email, form.elements.message].forEach(function (f) {
                if (!check(f) && !firstBad) firstBad = f;
            });
            if (firstBad) { note.textContent = ''; firstBad.focus(); return; }
            var btn = form.querySelector('button[type="submit"]');
            var label = btn.innerHTML;
            form.elements.subject.value = 'Portfolio contact from ' + form.elements.name.value;
            form.elements.time.value = new Date().toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'short' });
            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin" aria-hidden="true"></i> Sending…';
            note.className = 'form-note';
            note.textContent = '';
            if (!window.emailjs) {
                note.textContent = 'The mail service did not load. Email me directly at doshansel3@gmail.com.';
                note.className = 'form-note error';
                btn.disabled = false; btn.innerHTML = label;
                return;
            }
            window.emailjs.init(EMAILJS.publicKey);
            window.emailjs.sendForm(EMAILJS.service, EMAILJS.template, form).then(function () {
                note.textContent = 'Message sent. I will reply to your email soon.';
                note.className = 'form-note ok';
                form.reset();
                dirty = false;
            }, function () {
                note.textContent = 'Your message was not sent. Check your connection and try again, or email doshansel3@gmail.com.';
                note.className = 'form-note error';
            }).then(function () {
                btn.disabled = false; btn.innerHTML = label;
            });
        });
    }
})();
