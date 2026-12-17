(() => {
  const TOKEN_KEY = 'webbook_auth_token';
  const CATEGORIES = ['ทั้งหมด', 'แฟนตาซี', 'โรแมนติก', 'เทคโนโลยี', 'พัฒนาตนเอง', 'ระทึกขวัญ', 'การ์ตูนความรู้'];

  const state = {
    view: 'home',
    user: null,
    books: [],
    allBooks: [],
    summary: { total: 0, available: 0, borrowed: 0 },
    filterCategory: 'ทั้งหมด',
    filterStatus: 'all',
    searchQuery: '',
    sort: 'newest',
    heroIndex: 0,
    historyRecords: [],
    historyFilter: 'all',
    adminTab: 'borrowed',
    adminStats: null,
    adminMembers: [],
    adminMemberQuery: '',
    adminBorrowed: [],
  };

  let heroTimer = null;

  // ==================== HELPERS ====================
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getToken() {
    return localStorage.getItem(TOKEN_KEY) || '';
  }

  function setToken(token) {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  }

  function defaultDueDate(days = 7) {
    const d = new Date(Date.now() + days * 86400000);
    return d.toISOString().slice(0, 10);
  }

  function todayDate() {
    return new Date().toISOString().slice(0, 10);
  }

  function showToast(message, isError = false) {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `wt-toast${isError ? ' error' : ''}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3600);
  }

  async function apiFetch(url, options = {}) {
    const headers = { ...(options.headers || {}) };
    const token = getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    if (options.body && !(options.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(url, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์');
    }
    return data;
  }

  function openModal(html) {
    const backdrop = document.getElementById('modalBackdrop');
    const content = document.getElementById('modalContent');
    content.innerHTML = html;
    backdrop.classList.remove('hidden');
  }

  function closeModal() {
    document.getElementById('modalBackdrop').classList.add('hidden');
    document.getElementById('modalContent').innerHTML = '';
  }

  function badgeClass(badge) {
    if (badge === 'HOT') return 'is-hot';
    if (badge === 'UP') return 'is-up';
    if (badge === 'NEW') return 'is-new';
    return '';
  }

  function statusLabel(status) {
    return status === 'available' ? 'ว่าง • ยืมได้' : 'ถูกยืมแล้ว';
  }

  // ==================== DATA LOADERS ====================
  async function loadSession() {
    if (!getToken()) {
      state.user = null;
      return;
    }
    try {
      const data = await apiFetch('/api/auth/me');
      state.user = data.user || null;
      if (!state.user) setToken('');
    } catch {
      state.user = null;
      setToken('');
    }
  }

  async function loadBooks() {
    const params = new URLSearchParams();
    if (state.filterCategory && state.filterCategory !== 'ทั้งหมด') {
      params.set('category', state.filterCategory);
    }
    if (state.filterStatus === 'available' || state.filterStatus === 'borrowed') {
      params.set('status', state.filterStatus);
    }
    if (state.searchQuery) {
      params.set('q', state.searchQuery);
    }
    if (state.sort) {
      params.set('sort', state.sort);
    }
    const hasFilter = params.toString().length > 0 && params.toString() !== 'sort=newest';
    const [filteredRes, allRes] = await Promise.all([
      apiFetch(`/api/books?${params.toString()}`),
      hasFilter ? apiFetch('/api/books') : Promise.resolve(null),
    ]);
    state.books = filteredRes.books || [];
    state.allBooks = allRes ? allRes.books || [] : state.books;
    state.summary = filteredRes.summary || { total: 0, available: 0, borrowed: 0 };
  }

  async function loadHistory() {
    if (!state.user || state.user.role !== 'member') {
      state.historyRecords = [];
      return;
    }
    const q = state.historyFilter !== 'all' ? `?status=${state.historyFilter}` : '';
    const data = await apiFetch(`/api/history${q}`);
    state.historyRecords = data.records || [];
  }

  async function loadAdminData() {
    if (!state.user || state.user.role !== 'admin') return;
    const memberQ = state.adminMemberQuery ? `?q=${encodeURIComponent(state.adminMemberQuery)}` : '';
    const [statsRes, membersRes, borrowedRes] = await Promise.all([
      apiFetch('/api/admin/stats'),
      apiFetch(`/api/admin/members${memberQ}`),
      apiFetch('/api/admin/borrowed'),
    ]);
    state.adminStats = statsRes.stats;
    state.adminMembers = membersRes.members || [];
    state.adminBorrowed = borrowedRes.borrowed || [];
  }

  // ==================== NAVIGATION & HEADER ====================
  function updateActiveNav() {
    document.querySelectorAll('.wt-nav-link, .wt-bottom-item').forEach((el) => {
      el.classList.toggle('active', el.dataset.view === state.view);
    });
  }

  function renderHeaderAuth() {
    const area = document.getElementById('headerAuthArea');
    if (state.user) {
      const displayName = escapeHtml(state.user.full_name || state.user.username);
      const initial = displayName.charAt(0).toUpperCase();
      const bg = state.user.role === 'admin' ? '#111827' : state.user.avatar_color || '#00DC64';
      const roleTag = state.user.role === 'admin' ? 'แอดมิน' : 'สมาชิก';
      area.innerHTML = `
        <div class="wt-user-pill">
          <span class="wt-avatar" style="background:${escapeHtml(bg)}">${initial}</span>
          <span>${displayName} <small style="color:var(--wt-muted)">(${roleTag})</small></span>
        </div>
        <button class="wt-btn wt-btn-outline wt-btn-sm" id="logoutBtn" type="button">ออกจากระบบ</button>
      `;
      document.getElementById('logoutBtn').addEventListener('click', () => {
        setToken('');
        state.user = null;
        showToast('ออกจากระบบเรียบร้อยแล้ว');
        render();
      });
    } else {
      area.innerHTML = `
        <button class="wt-btn wt-btn-outline wt-btn-sm" id="openLoginBtn" type="button">เข้าสู่ระบบ</button>
        <button class="wt-btn wt-btn-primary wt-btn-sm" id="openRegisterBtn" type="button">สมัครสมาชิก</button>
      `;
      document.getElementById('openLoginBtn').addEventListener('click', openLoginModal);
      document.getElementById('openRegisterBtn').addEventListener('click', openRegisterModal);
    }
  }

  async function navigate(view) {
    state.view = view;
    updateActiveNav();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    await render();
  }

  // ==================== BOOK CARD COMPONENT ====================
  function renderBookCard(book) {
    return `
      <article class="wt-book-card" data-book-id="${book.book_id}" tabindex="0" role="button" aria-label="${escapeHtml(book.title)}">
        <div class="wt-book-thumb">
          ${window.WebbookCovers.renderCoverArt(book, 'grid')}
          <span class="wt-badge-left ${badgeClass(book.cover_badge)}">${escapeHtml(book.cover_badge)}</span>
          <span class="wt-status-pill wt-badge-right ${book.status}">${statusLabel(book.status)}</span>
        </div>
        <div class="wt-book-meta">
          <div class="wt-book-cat">${escapeHtml(book.category)}</div>
          <h3 class="wt-book-title">${escapeHtml(book.title)}</h3>
          <div class="wt-book-author">
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(book.author)}</span>
            <span class="wt-likes">♥ ${Number(book.borrow_count || 0)}</span>
          </div>
          <div class="wt-book-cta ${book.status}">
            ${book.status === 'available' ? '📖 ยืมหนังสือเล่มนี้' : '🔒 ถูกยืมแล้ว'}
          </div>
        </div>
      </article>
    `;
  }

  function bindBookCardClicks(root) {
    root.querySelectorAll('[data-book-id]').forEach((card) => {
      const open = () => openBookModal(Number(card.dataset.bookId));
      card.addEventListener('click', open);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      });
    });
  }

  // ==================== HOME VIEW (2.2.3, 2.2.6, 2.2.7) ====================
  function renderFilterBar() {
    return `
      <section class="wt-filter-bar">
        <div class="wt-container">
          <div class="wt-tabs-scroll" id="categoryTabs">
            ${CATEGORIES.map(
              (cat) => `
              <button
                type="button"
                class="wt-tab-pill ${state.filterCategory === cat && state.filterStatus === 'all' ? 'active' : ''}"
                data-cat="${escapeHtml(cat)}"
              >${escapeHtml(cat)}</button>
            `
            ).join('')}
            <button
              type="button"
              class="wt-tab-pill ${state.filterStatus === 'available' ? 'active' : ''}"
              data-status-filter="available"
            >✓ ว่างให้ยืม (${state.summary.available || 0})</button>
            <button
              type="button"
              class="wt-tab-pill ${state.filterStatus === 'borrowed' ? 'active' : ''}"
              data-status-filter="borrowed"
            >✕ ถูกยืมแล้ว (${state.summary.borrowed || 0})</button>
          </div>
        </div>
      </section>
    `;
  }

  function bindFilterBar(root) {
    root.querySelectorAll('[data-cat]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        state.filterCategory = btn.dataset.cat;
        state.filterStatus = 'all';
        await loadBooks();
        render();
      });
    });
    root.querySelectorAll('[data-status-filter]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        state.filterStatus = state.filterStatus === btn.dataset.statusFilter ? 'all' : btn.dataset.statusFilter;
        state.filterCategory = 'ทั้งหมด';
        await loadBooks();
        render();
      });
    });
  }

  function renderHeroSection(featuredBooks) {
    if (!featuredBooks.length) return '';
    const idx = state.heroIndex % featuredBooks.length;
    const current = featuredBooks[idx];
    const next = featuredBooks[(idx + 1) % featuredBooks.length];

    return `
      <section class="wt-hero">
        <div class="wt-container wt-hero-inner">
          <div>
            <div class="wt-hero-kicker">
              <span>★ แนะนำวันนี้</span>
              <span>•</span>
              <span>${escapeHtml(current.category)}</span>
            </div>
            <h1 class="wt-hero-title">${escapeHtml(current.title)}</h1>
            <p class="wt-hero-desc">${escapeHtml(current.description)}</p>
            <div class="wt-hero-meta">
              <span class="wt-status-pill ${current.status}">${statusLabel(current.status)}</span>
              <span style="font-size:13.5px;color:#D1D5DB;">โดย ${escapeHtml(current.author)}</span>
              <span style="font-size:13.5px;color:#6EE7B7;">♥ ยืมแล้ว ${current.borrow_count} ครั้ง</span>
            </div>
            <div class="wt-hero-actions">
              <button class="wt-btn wt-btn-primary wt-btn-lg" type="button" data-hero-open="${current.book_id}">
                ${current.status === 'available' ? 'ยืมหนังสือเล่มนี้เลย' : 'ดูรายละเอียดหนังสือ'}
              </button>
              <button class="wt-btn wt-btn-outline wt-btn-lg" type="button" id="heroCatalogBtn" style="background:rgba(255,255,255,0.1);color:#fff;border-color:rgba(255,255,255,0.28);">
                ดูคลังหนังสือทั้งหมด
              </button>
            </div>
            <div class="wt-hero-dots">
              ${featuredBooks
                .map(
                  (_, i) =>
                    `<button class="wt-hero-dot ${i === idx ? 'active' : ''}" type="button" data-hero-dot="${i}" aria-label="สไลด์ ${i + 1}"></button>`
                )
                .join('')}
            </div>
          </div>

          <div class="wt-hero-stage">
            <div class="wt-hero-card-main" data-hero-open="${current.book_id}">
              ${window.WebbookCovers.renderCoverArt(current, 'hero_main')}
            </div>
            ${
              next && next.book_id !== current.book_id
                ? `<div class="wt-hero-card-side" data-hero-open="${next.book_id}">
                    ${window.WebbookCovers.renderCoverArt(next, 'hero_side')}
                  </div>`
                : ''
            }
          </div>
        </div>
      </section>
    `;
  }

  function renderHomeView(main) {
    const sourceBooks = state.allBooks.length ? state.allBooks : state.books;
    const featured = sourceBooks.slice(0, Math.min(4, sourceBooks.length));
    const popular = [...sourceBooks].sort((a, b) => b.borrow_count - a.borrow_count).slice(0, 6);

    main.innerHTML = `
      ${renderHeroSection(featured)}
      <section class="wt-stats-strip">
        <div class="wt-container wt-stats-strip-inner">
          <div class="wt-stat-chips">
            <span class="wt-stat-chip">📚 หนังสือทั้งหมด <strong>${state.summary.total || 0}</strong> เล่ม</span>
            <span class="wt-stat-chip"><span class="wt-dot wt-dot-green"></span> ว่างให้ยืม <strong>${state.summary.available || 0}</strong> เล่ม</span>
            <span class="wt-stat-chip"><span class="wt-dot wt-dot-orange"></span> ถูกยืมแล้ว <strong>${state.summary.borrowed || 0}</strong> เล่ม</span>
          </div>
          ${
            state.searchQuery
              ? `<button class="wt-btn wt-btn-outline wt-btn-sm" id="clearSearchBtn" type="button">ล้างคำค้นหา "${escapeHtml(state.searchQuery)}" ✕</button>`
              : `<span style="font-size:13px;color:var(--wt-muted);">แตะที่ปกหนังสือเพื่อดูรายละเอียด ยืม หรือคืนได้ทันที</span>`
          }
        </div>
      </section>

      ${renderFilterBar()}

      <section class="wt-section">
        <div class="wt-container">
          <div class="wt-section-head">
            <div>
              <h2 class="wt-section-title">
                <span>รายการหนังสือในระบบ</span>
                <span style="font-size:14px;font-weight:700;color:var(--wt-green-dark);">(${state.books.length} เล่ม)</span>
              </h2>
              <p class="wt-section-sub">แสดงสถานะหนังสือแบบเรียลไทม์จากฐานข้อมูล SQLite</p>
            </div>
            <button class="wt-btn wt-btn-outline wt-btn-sm" id="goCatalogMoreBtn" type="button">ดูแบบละเอียด →</button>
          </div>

          ${
            state.books.length
              ? `<div class="wt-book-grid">${state.books.map(renderBookCard).join('')}</div>`
              : `<div class="wt-empty">ไม่พบหนังสือที่ตรงกับเงื่อนไขการค้นหา</div>`
          }
        </div>
      </section>

      <section class="wt-section" style="background:var(--wt-surface);border-top:1px solid var(--wt-border);">
        <div class="wt-container">
          <div class="wt-section-head">
            <div>
              <h2 class="wt-section-title">อันดับหนังสือยอดนิยม</h2>
              <p class="wt-section-sub">จัดอันดับตามจำนวนการยืมสะสมในระบบ</p>
            </div>
          </div>
          <div class="wt-ranking-grid">
            ${popular
              .map(
                (b, idx) => `
              <div class="wt-rank-item" data-book-id="${b.book_id}">
                <div class="wt-rank-num">${String(idx + 1).padStart(2, '0')}</div>
                <div class="wt-rank-thumb">${window.WebbookCovers.renderCoverArt(b, `rank_${idx}`)}</div>
                <div class="wt-rank-info">
                  <div class="wt-book-cat">${escapeHtml(b.category)}</div>
                  <h4>${escapeHtml(b.title)}</h4>
                  <div style="font-size:12.5px;color:var(--wt-muted);">${escapeHtml(b.author)} • ♥ ${b.borrow_count}</div>
                </div>
                <span class="wt-status-pill ${b.status}">${b.status === 'available' ? 'ว่าง' : 'ถูกยืม'}</span>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      </section>
    `;

    bindFilterBar(main);
    bindBookCardClicks(main);

    main.querySelectorAll('[data-hero-open]').forEach((el) => {
      el.addEventListener('click', () => openBookModal(Number(el.dataset.heroOpen)));
    });
    main.querySelectorAll('[data-hero-dot]').forEach((dot) => {
      dot.addEventListener('click', () => {
        state.heroIndex = Number(dot.dataset.heroDot);
        renderHomeView(main);
      });
    });
    const heroCatalogBtn = document.getElementById('heroCatalogBtn');
    if (heroCatalogBtn) heroCatalogBtn.addEventListener('click', () => navigate('catalog'));

    const goMore = document.getElementById('goCatalogMoreBtn');
    if (goMore) goMore.addEventListener('click', () => navigate('catalog'));

    const clearBtn = document.getElementById('clearSearchBtn');
    if (clearBtn) {
      clearBtn.addEventListener('click', async () => {
        state.searchQuery = '';
        document.getElementById('headerSearchInput').value = '';
        await loadBooks();
        render();
      });
    }
  }

  // ==================== CATALOG VIEW ====================
  function renderCatalogView(main) {
    main.innerHTML = `
      ${renderFilterBar()}
      <section class="wt-section">
        <div class="wt-container">
          <div class="wt-section-head">
            <div>
              <h2 class="wt-section-title">คลังหนังสือทั้งหมด (${state.books.length} เล่ม)</h2>
              <p class="wt-section-sub">ค้นหาตามหมวดหมู่และตรวจสอบสถานะ ว่าง / ถูกยืมแล้ว</p>
            </div>
            <div style="display:flex;gap:8px;align-items:center;">
              <select id="sortSelect" class="wt-select" style="width:auto;padding:7px 12px;font-size:13px;">
                <option value="newest" ${state.sort === 'newest' ? 'selected' : ''}>เรียงตาม: มาใหม่ล่าสุด</option>
                <option value="popular" ${state.sort === 'popular' ? 'selected' : ''}>เรียงตาม: ยอดนิยม</option>
              </select>
            </div>
          </div>

          ${
            state.books.length
              ? `<div class="wt-book-grid">${state.books.map(renderBookCard).join('')}</div>`
              : `<div class="wt-empty">ไม่พบหนังสือในหมวดหมู่นี้</div>`
          }
        </div>
      </section>
    `;
    bindFilterBar(main);
    bindBookCardClicks(main);
    document.getElementById('sortSelect').addEventListener('change', async (e) => {
      state.sort = e.target.value;
      await loadBooks();
      render();
    });
  }

  // ==================== BOOK DETAIL + BORROW/RETURN MODAL (2.2.8) ====================
  async function openBookModal(bookId) {
    try {
      const { book } = await apiFetch(`/api/books/${bookId}`);
      const isMyBorrow =
        state.user &&
        state.user.role === 'member' &&
        book.status === 'borrowed' &&
        book.active_borrower_id === state.user.member_id;

      openModal(`
        <div class="wt-modal-head">
          <h3 class="wt-modal-title">รายละเอียดหนังสือ</h3>
          <button class="wt-close-btn" id="closeModalBtn" type="button" aria-label="ปิดหน้าต่าง">✕</button>
        </div>

        <div class="wt-detail-layout">
          <div class="wt-detail-cover">
            ${window.WebbookCovers.renderCoverArt(book, 'detail')}
          </div>
          <div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:8px;">
              <span class="wt-status-pill ${book.status}">${statusLabel(book.status)}</span>
              <span style="font-size:12.5px;font-weight:700;color:var(--wt-green-dark);">${escapeHtml(book.category)}</span>
            </div>
            <h4 style="margin:0 0 6px;font-size:20px;font-weight:800;">${escapeHtml(book.title)}</h4>
            <div style="font-size:13.5px;color:var(--wt-text-2);margin-bottom:4px;">ผู้แต่ง: <strong>${escapeHtml(book.author)}</strong></div>
            <div style="font-size:12.5px;color:var(--wt-muted);margin-bottom:10px;">ISBN: ${escapeHtml(book.isbn)} • ยืมสะสม ${book.borrow_count} ครั้ง</div>
            <p style="font-size:13.5px;line-height:1.6;color:var(--wt-text-2);margin:0;">${escapeHtml(book.description)}</p>
          </div>
        </div>

        <hr style="border:none;border-top:1px solid var(--wt-border);margin:18px 0;" />

        <div id="modalActionArea">
          ${
            book.status === 'available'
              ? state.user && state.user.role === 'member'
                ? `
                  <div style="font-weight:800;font-size:15px;margin-bottom:10px;color:var(--wt-green-dark);">หน้าจอการยืมหนังสือ</div>
                  <form id="borrowForm" class="wt-form-grid">
                    <div class="wt-form-row-2">
                      <div class="wt-field">
                        <label>วันที่ยืม</label>
                        <input class="wt-input" type="date" value="${todayDate()}" disabled />
                      </div>
                      <div class="wt-field">
                        <label for="dueDateInput">กำหนดส่งคืน</label>
                        <input class="wt-input" id="dueDateInput" type="date" min="${todayDate()}" value="${defaultDueDate(7)}" required />
                      </div>
                    </div>
                    <div class="wt-field">
                      <label for="borrowNoteInput">หมายเหตุ (ไม่บังคับ)</label>
                      <input class="wt-input" id="borrowNoteInput" type="text" placeholder="เช่น ยืมอ่านเตรียมสอบ" />
                    </div>
                    <div id="borrowError" class="wt-error-box hidden"></div>
                    <button class="wt-btn wt-btn-primary wt-btn-lg" type="submit">ยืนยันการยืมหนังสือ</button>
                  </form>
                `
                : state.user && state.user.role === 'admin'
                ? `
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
                    <span style="font-size:13.5px;color:var(--wt-text-2);">คุณกำลังเข้าสู่ระบบในสิทธิ์ผู้ดูแลระบบ (กรุณาเข้าสู่ระบบบัญชีสมาชิกเพื่อยืมหนังสือ)</span>
                    <button class="wt-btn wt-btn-primary" id="modalGoLoginBtn" type="button">สลับเป็นบัญชีสมาชิก</button>
                  </div>
                `
                : `
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
                    <span style="font-size:13.5px;color:var(--wt-text-2);">กรุณาเข้าสู่ระบบสมาชิกเพื่อทำการยืมหนังสือเล่มนี้</span>
                    <button class="wt-btn wt-btn-primary" id="modalGoLoginBtn" type="button">เข้าสู่ระบบสมาชิก</button>
                  </div>
                `
              : isMyBorrow
              ? `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
                  <div>
                    <div style="font-weight:700;font-size:14px;">คุณกำลังยืมหนังสือเล่มนี้อยู่</div>
                    <div style="font-size:13px;color:var(--wt-muted);">กำหนดคืน: ${escapeHtml(book.active_due_date)}</div>
                  </div>
                  <button class="wt-btn wt-btn-primary" id="modalReturnBtn" type="button">คืนหนังสือเล่มนี้</button>
                </div>
              `
              : `
                <div class="wt-error-box">
                  หนังสือเล่มนี้ถูกยืมแล้ว (กำหนดคืนวันที่ ${escapeHtml(book.active_due_date || '-')}) ไม่สามารถยืมซ้ำได้ในขณะนี้
                </div>
              `
          }
        </div>
      `);

      document.getElementById('closeModalBtn').addEventListener('click', closeModal);

      const modalGoLoginBtn = document.getElementById('modalGoLoginBtn');
      if (modalGoLoginBtn) {
        modalGoLoginBtn.addEventListener('click', openLoginModal);
      }

      const borrowForm = document.getElementById('borrowForm');
      if (borrowForm) {
        borrowForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          const errBox = document.getElementById('borrowError');
          errBox.classList.add('hidden');
          try {
            const dueDate = document.getElementById('dueDateInput').value;
            const note = document.getElementById('borrowNoteInput').value;
            const res = await apiFetch('/api/borrow', {
              method: 'POST',
              body: JSON.stringify({ book_id: book.book_id, due_date: dueDate, note }),
            });
            closeModal();
            showToast(res.message);
            await loadBooks();
            await loadHistory();
            render();
          } catch (err) {
            errBox.textContent = err.message;
            errBox.classList.remove('hidden');
          }
        });
      }

      const modalReturnBtn = document.getElementById('modalReturnBtn');
      if (modalReturnBtn) {
        modalReturnBtn.addEventListener('click', async () => {
          try {
            const res = await apiFetch('/api/return', {
              method: 'POST',
              body: JSON.stringify({ record_id: book.active_record_id }),
            });
            closeModal();
            showToast(res.message);
            await loadBooks();
            await loadHistory();
            render();
          } catch (err) {
            showToast(err.message, true);
          }
        });
      }
    } catch (err) {
      showToast(err.message, true);
    }
  }

  // ==================== MEMBER AUTH MODALS (2.2.4 & 2.2.5) ====================
  function openLoginModal() {
    openModal(`
      <div class="wt-modal-head">
        <h3 class="wt-modal-title">เข้าสู่ระบบสมาชิก</h3>
        <button class="wt-close-btn" id="closeModalBtn" type="button">✕</button>
      </div>
      <form id="memberLoginForm" class="wt-form-grid">
        <div class="wt-field">
          <label for="loginUsername">ชื่อผู้ใช้ (Username)</label>
          <input class="wt-input" id="loginUsername" type="text" placeholder="เช่น somchai" required />
        </div>
        <div class="wt-field">
          <label for="loginPassword">รหัสผ่าน</label>
          <input class="wt-input" id="loginPassword" type="password" placeholder="กรอกรหัสผ่าน" required />
        </div>
        <div id="loginError" class="wt-error-box hidden"></div>
        <button class="wt-btn wt-btn-primary wt-btn-lg" type="submit">เข้าสู่ระบบ</button>
      </form>

      <div style="margin-top:14px;">
        <div style="font-size:12px;color:var(--wt-muted);font-weight:700;">บัญชีสมาชิกตัวอย่าง (คลิกเพื่อกรอกอัตโนมัติ):</div>
        <div class="wt-demo-chips">
          <button type="button" class="wt-demo-chip" data-fill-user="somchai" data-fill-pass="123456">somchai / 123456</button>
          <button type="button" class="wt-demo-chip" data-fill-user="kanya" data-fill-pass="123456">kanya / 123456</button>
        </div>
      </div>

      <div style="margin-top:16px;text-align:center;font-size:13.5px;color:var(--wt-text-2);">
        ยังไม่มีบัญชี?
        <button type="button" id="switchToRegisterBtn" style="background:none;border:none;color:var(--wt-green-dark);font-weight:800;">สมัครสมาชิกใหม่</button>
      </div>
    `);

    document.getElementById('closeModalBtn').addEventListener('click', closeModal);
    document.getElementById('switchToRegisterBtn').addEventListener('click', openRegisterModal);

    document.querySelectorAll('[data-fill-user]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById('loginUsername').value = btn.dataset.fillUser;
        document.getElementById('loginPassword').value = btn.dataset.fillPass;
      });
    });

    document.getElementById('memberLoginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = document.getElementById('loginError');
      errBox.classList.add('hidden');
      try {
        const res = await apiFetch('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            username: document.getElementById('loginUsername').value,
            password: document.getElementById('loginPassword').value,
          }),
        });
        setToken(res.token);
        state.user = res.user;
        closeModal();
        showToast(`ยินดีต้อนรับ ${res.user.full_name}`);
        await loadHistory();
        render();
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove('hidden');
      }
    });
  }

  function openRegisterModal() {
    openModal(`
      <div class="wt-modal-head">
        <h3 class="wt-modal-title">สมัครสมาชิกใหม่</h3>
        <button class="wt-close-btn" id="closeModalBtn" type="button">✕</button>
      </div>
      <form id="registerForm" class="wt-form-grid" novalidate>
        <div class="wt-form-row-2">
          <div class="wt-field">
            <label for="regUsername">ชื่อผู้ใช้ (ภาษาอังกฤษ/ตัวเลข)</label>
            <input class="wt-input" id="regUsername" type="text" placeholder="เช่น arisa_01" required />
          </div>
          <div class="wt-field">
            <label for="regPassword">รหัสผ่าน (อย่างน้อย 6 ตัว)</label>
            <input class="wt-input" id="regPassword" type="password" placeholder="••••••" required />
          </div>
        </div>
        <div class="wt-field">
          <label for="regFullName">ชื่อ - นามสกุล</label>
          <input class="wt-input" id="regFullName" type="text" placeholder="เช่น อริสา ใจดี" required />
        </div>
        <div class="wt-form-row-2">
          <div class="wt-field">
            <label for="regEmail">อีเมล</label>
            <input class="wt-input" id="regEmail" type="email" placeholder="arisa@example.com" required />
          </div>
          <div class="wt-field">
            <label for="regPhone">เบอร์โทรศัพท์</label>
            <input class="wt-input" id="regPhone" type="tel" placeholder="089-123-4567" required />
          </div>
        </div>
        <div id="registerError" class="wt-error-box hidden"></div>
        <button class="wt-btn wt-btn-primary wt-btn-lg" type="submit">สมัครสมาชิกและเข้าใช้งาน</button>
      </form>
      <div style="margin-top:14px;text-align:center;font-size:13.5px;color:var(--wt-text-2);">
        มีบัญชีอยู่แล้ว?
        <button type="button" id="switchToLoginBtn" style="background:none;border:none;color:var(--wt-green-dark);font-weight:800;">เข้าสู่ระบบ</button>
      </div>
    `);

    document.getElementById('closeModalBtn').addEventListener('click', closeModal);
    document.getElementById('switchToLoginBtn').addEventListener('click', openLoginModal);

    document.getElementById('registerForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = document.getElementById('registerError');
      errBox.classList.add('hidden');
      try {
        const res = await apiFetch('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            username: document.getElementById('regUsername').value,
            password: document.getElementById('regPassword').value,
            full_name: document.getElementById('regFullName').value,
            email: document.getElementById('regEmail').value,
            phone: document.getElementById('regPhone').value,
          }),
        });
        setToken(res.token);
        state.user = res.user;
        closeModal();
        showToast('สมัครสมาชิกและเข้าสู่ระบบสำเร็จ!');
        await loadHistory();
        render();
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove('hidden');
      }
    });
  }

  // ==================== MY BOOKS / RETURN VIEW (2.2.9) ====================
  function renderMemberGuard(main, title, desc) {
    const isAdmin = state.user && state.user.role === 'admin';
    main.innerHTML = `
      <section class="wt-section">
        <div class="wt-container">
          <div class="wt-panel" style="max-width:520px;margin:24px auto;text-align:center;padding:34px 24px;">
            <div style="font-size:36px;margin-bottom:8px;">📖</div>
            <h2 style="margin:0 0 8px;font-size:21px;font-weight:800;">${title}</h2>
            <p style="margin:0 0 20px;color:var(--wt-muted);font-size:14px;">
              ${isAdmin ? 'คุณกำลังใช้งานในสิทธิ์ผู้ดูแลระบบ หน้านี้สำหรับสมาชิกในการยืม-คืนหนังสือส่วนตัว' : desc}
            </p>
            <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
              <button class="wt-btn wt-btn-primary" id="guardLoginBtn" type="button">${isAdmin ? 'สลับเป็นบัญชีสมาชิก' : 'เข้าสู่ระบบสมาชิก'}</button>
              <button class="wt-btn wt-btn-outline" id="guardRegisterBtn" type="button">สมัครสมาชิก</button>
            </div>
          </div>
        </div>
      </section>
    `;
    document.getElementById('guardLoginBtn').addEventListener('click', openLoginModal);
    document.getElementById('guardRegisterBtn').addEventListener('click', openRegisterModal);
  }

  async function renderMyBooksView(main) {
    if (!state.user || state.user.role !== 'member') {
      renderMemberGuard(
        main,
        'หน้าจอคืนหนังสือของฉัน',
        'กรุณาเข้าสู่ระบบสมาชิกเพื่อดูรายการหนังสือที่กำลังยืมและกดคืนหนังสือ'
      );
      return;
    }

    await loadHistory();
    const active = state.historyRecords.filter((r) => r.record_status === 'borrowed');

    main.innerHTML = `
      <section class="wt-section">
        <div class="wt-container">
          <div class="wt-section-head">
            <div>
              <h2 class="wt-section-title">หนังสือที่กำลังยืมอยู่ (${active.length} เล่ม)</h2>
              <p class="wt-section-sub">กดปุ่ม "คืนหนังสือ" เมื่อต้องการส่งคืนเข้าสู่ระบบห้องสมุด</p>
            </div>
            <button class="wt-btn wt-btn-outline wt-btn-sm" id="goBorrowMoreBtn" type="button">+ ยืมหนังสือเพิ่ม</button>
          </div>

          ${
            active.length
              ? `
                <div class="wt-borrow-list">
                  ${active
                    .map(
                      (r) => `
                    <div class="wt-borrow-card">
                      <div class="wt-borrow-thumb">
                        ${window.WebbookCovers.renderCoverArt(r, `ret_${r.record_id}`)}
                      </div>
                      <div class="wt-borrow-body">
                        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:4px;">
                          <span class="wt-status-pill ${r.is_overdue ? 'overdue' : 'borrowed'}">
                            ${r.is_overdue ? 'เกินกำหนดคืน' : 'กำลังยืมอยู่'}
                          </span>
                          <span style="font-size:12px;color:var(--wt-green-dark);font-weight:700;">${escapeHtml(r.category)}</span>
                        </div>
                        <h4 style="margin:0 0 4px;font-size:15.5px;font-weight:800;">${escapeHtml(r.title)}</h4>
                        <div style="font-size:12.5px;color:var(--wt-muted);margin-bottom:10px;">
                          ยืมวันที่ ${escapeHtml(r.borrow_date)} • กำหนดคืน <strong>${escapeHtml(r.due_date)}</strong>
                        </div>
                        <button class="wt-btn wt-btn-primary wt-btn-sm" data-return-id="${r.record_id}" type="button">
                          คืนหนังสือเล่มนี้
                        </button>
                      </div>
                    </div>
                  `
                    )
                    .join('')}
                </div>
              `
              : `
                <div class="wt-empty">
                  <p style="margin:0 0 12px;font-weight:700;color:var(--wt-text);">คุณยังไม่มีหนังสือที่ค้างส่งคืนในขณะนี้</p>
                  <button class="wt-btn wt-btn-primary" id="emptyGoHomeBtn" type="button">เลือกดูหนังสือที่น่าสนใจ</button>
                </div>
              `
          }
        </div>
      </section>
    `;

    document.getElementById('goBorrowMoreBtn').addEventListener('click', () => navigate('catalog'));
    const emptyBtn = document.getElementById('emptyGoHomeBtn');
    if (emptyBtn) emptyBtn.addEventListener('click', () => navigate('home'));

    main.querySelectorAll('[data-return-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const res = await apiFetch('/api/return', {
            method: 'POST',
            body: JSON.stringify({ record_id: Number(btn.dataset.returnId) }),
          });
          showToast(res.message);
          await loadBooks();
          render();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    });
  }

  // ==================== HISTORY VIEW (2.2.10) ====================
  async function renderHistoryView(main) {
    if (!state.user || state.user.role !== 'member') {
      renderMemberGuard(
        main,
        'ประวัติการยืมคืนหนังสือ',
        'เข้าสู่ระบบสมาชิกเพื่อตรวจสอบประวัติการยืม-คืนทั้งหมดของคุณ'
      );
      return;
    }

    await loadHistory();

    main.innerHTML = `
      <section class="wt-section">
        <div class="wt-container">
          <div class="wt-section-head">
            <div>
              <h2 class="wt-section-title">ประวัติการยืมคืนหนังสือ (${state.historyRecords.length} รายการ)</h2>
              <p class="wt-section-sub">แสดงรายละเอียดวันที่ยืม กำหนดคืน และวันที่คืนจริง</p>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="wt-tab-pill ${state.historyFilter === 'all' ? 'active' : ''}" data-hf="all" type="button">ทั้งหมด</button>
              <button class="wt-tab-pill ${state.historyFilter === 'borrowed' ? 'active' : ''}" data-hf="borrowed" type="button">กำลังยืม</button>
              <button class="wt-tab-pill ${state.historyFilter === 'returned' ? 'active' : ''}" data-hf="returned" type="button">คืนแล้ว</button>
            </div>
          </div>

          ${
            state.historyRecords.length
              ? `
                <div class="wt-table-wrap">
                  <table class="wt-table">
                    <thead>
                      <tr>
                        <th>รหัส</th>
                        <th>หนังสือ</th>
                        <th>หมวดหมู่</th>
                        <th>วันที่ยืม</th>
                        <th>กำหนดคืน</th>
                        <th>วันที่คืนจริง</th>
                        <th>สถานะ</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${state.historyRecords
                        .map(
                          (r) => `
                        <tr>
                          <td>#${r.record_id}</td>
                          <td>
                            <strong>${escapeHtml(r.title)}</strong>
                            <div style="font-size:12px;color:var(--wt-muted);">${escapeHtml(r.author)}</div>
                          </td>
                          <td>${escapeHtml(r.category)}</td>
                          <td>${escapeHtml(r.borrow_date)}</td>
                          <td>${escapeHtml(r.due_date)}</td>
                          <td>${r.return_date ? escapeHtml(r.return_date) : '-'}</td>
                          <td>
                            <span class="wt-status-pill ${r.record_status === 'returned' ? 'returned' : r.is_overdue ? 'overdue' : 'borrowed'}">
                              ${r.record_status === 'returned' ? 'คืนแล้ว' : r.is_overdue ? 'เกินกำหนด' : 'กำลังยืม'}
                            </span>
                          </td>
                        </tr>
                      `
                        )
                        .join('')}
                    </tbody>
                  </table>
                </div>
              `
              : `<div class="wt-empty">ยังไม่มีประวัติการยืมคืนตามตัวกรองที่เลือก</div>`
          }
        </div>
      </section>
    `;

    main.querySelectorAll('[data-hf]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.historyFilter = btn.dataset.hf;
        render();
      });
    });
  }

  // ==================== ADMIN PORTAL (2.2.11 - 2.2.14) ====================
  async function renderAdminView(main) {
    if (!state.user || state.user.role !== 'admin') {
      main.innerHTML = `
        <section class="wt-section">
          <div class="wt-container">
            <div class="wt-panel" style="max-width:460px;margin:20px auto;padding:28px;">
              <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px;">
                <span class="wt-logo-badge" style="width:40px;height:40px;background:#111827;">ADMIN</span>
                <div>
                  <h2 style="margin:0;font-size:20px;font-weight:800;">เข้าสู่ระบบผู้ดูแลระบบ</h2>
                  <div style="font-size:12.5px;color:var(--wt-muted);">สำหรับบรรณารักษ์และเจ้าหน้าที่จัดการห้องสมุด</div>
                </div>
              </div>

              <form id="adminLoginForm" class="wt-form-grid">
                <div class="wt-field">
                  <label for="adminUser">ชื่อผู้ใช้ผู้ดูแลระบบ</label>
                  <input class="wt-input" id="adminUser" type="text" placeholder="เช่น admin" required />
                </div>
                <div class="wt-field">
                  <label for="adminPass">รหัสผ่าน</label>
                  <input class="wt-input" id="adminPass" type="password" placeholder="กรอกรหัสผ่านผู้ดูแล" required />
                </div>
                <div id="adminLoginError" class="wt-error-box hidden"></div>
                <button class="wt-btn wt-btn-dark wt-btn-lg" type="submit">เข้าสู่ระบบผู้ดูแล</button>
              </form>

              <div style="margin-top:14px;">
                <div style="font-size:12px;color:var(--wt-muted);font-weight:700;">บัญชีผู้ดูแลตัวอย่าง:</div>
                <div class="wt-demo-chips">
                  <button type="button" class="wt-demo-chip" id="fillAdminBtn">admin / admin1234</button>
                </div>
              </div>
            </div>
          </div>
        </section>
      `;

      document.getElementById('fillAdminBtn').addEventListener('click', () => {
        document.getElementById('adminUser').value = 'admin';
        document.getElementById('adminPass').value = 'admin1234';
      });

      document.getElementById('adminLoginForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const errBox = document.getElementById('adminLoginError');
        errBox.classList.add('hidden');
        try {
          const res = await apiFetch('/api/admin/login', {
            method: 'POST',
            body: JSON.stringify({
              username: document.getElementById('adminUser').value,
              password: document.getElementById('adminPass').value,
            }),
          });
          setToken(res.token);
          state.user = res.user;
          showToast(`เข้าสู่ระบบผู้ดูแล: ${res.user.full_name}`);
          render();
        } catch (err) {
          errBox.textContent = err.message;
          errBox.classList.remove('hidden');
        }
      });
      return;
    }

    await loadAdminData();
    const s = state.adminStats || {};

    main.innerHTML = `
      <section class="wt-section">
        <div class="wt-container">
          <div class="wt-section-head">
            <div>
              <h2 class="wt-section-title">แผงควบคุมผู้ดูแลระบบ (${escapeHtml(state.user.full_name)})</h2>
              <p class="wt-section-sub">${escapeHtml(state.user.admin_title || 'ผู้ดูแลระบบห้องสมุด')}</p>
            </div>
          </div>

          <div class="wt-kpi-grid">
            <div class="wt-kpi-card">
              <div class="wt-kpi-label">หนังสือทั้งหมด</div>
              <div class="wt-kpi-val">${s.total_books || 0}</div>
            </div>
            <div class="wt-kpi-card">
              <div class="wt-kpi-label">ว่างให้ยืม</div>
              <div class="wt-kpi-val" style="color:var(--wt-green-dark);">${s.available_books || 0}</div>
            </div>
            <div class="wt-kpi-card">
              <div class="wt-kpi-label">กำลังถูกยืม</div>
              <div class="wt-kpi-val" style="color:var(--wt-borrowed);">${s.borrowed_books || 0}</div>
            </div>
            <div class="wt-kpi-card">
              <div class="wt-kpi-label">เกินกำหนดคืน</div>
              <div class="wt-kpi-val" style="color:#DC2626;">${s.overdue_books || 0}</div>
            </div>
            <div class="wt-kpi-card">
              <div class="wt-kpi-label">สมาชิกทั้งหมด</div>
              <div class="wt-kpi-val">${s.total_members || 0}</div>
            </div>
          </div>

          <div class="wt-tabs-scroll" style="margin-bottom:18px;border-bottom:1px solid var(--wt-border);padding-bottom:10px;">
            <button type="button" class="wt-tab-pill ${state.adminTab === 'borrowed' ? 'active' : ''}" data-atab="borrowed">
              รายการหนังสือที่ถูกยืม (${state.adminBorrowed.length})
            </button>
            <button type="button" class="wt-tab-pill ${state.adminTab === 'add-book' ? 'active' : ''}" data-atab="add-book">
              + เพิ่มรายการหนังสือ
            </button>
            <button type="button" class="wt-tab-pill ${state.adminTab === 'members' ? 'active' : ''}" data-atab="members">
              ข้อมูลสมาชิก (${state.adminMembers.length})
            </button>
          </div>

          <div id="adminTabBody"></div>
        </div>
      </section>
    `;

    main.querySelectorAll('[data-atab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.adminTab = btn.dataset.atab;
        renderAdminTabBody();
        main.querySelectorAll('[data-atab]').forEach((b) => b.classList.toggle('active', b.dataset.atab === state.adminTab));
      });
    });

    renderAdminTabBody();
  }

  function renderAdminTabBody() {
    const body = document.getElementById('adminTabBody');
    if (!body) return;

    // 2.2.14 แสดงรายการหนังสือที่ถูกยืม
    if (state.adminTab === 'borrowed') {
      if (!state.adminBorrowed.length) {
        body.innerHTML = `<div class="wt-empty">ไม่มีหนังสือที่กำลังถูกยืมในขณะนี้</div>`;
        return;
      }
      body.innerHTML = `
        <div class="wt-table-wrap">
          <table class="wt-table">
            <thead>
              <tr>
                <th>หนังสือ</th>
                <th>ผู้ยืม</th>
                <th>เบอร์ติดต่อ</th>
                <th>วันที่ยืม</th>
                <th>กำหนดคืน</th>
                <th>สถานะ</th>
                <th>จัดการ</th>
              </tr>
            </thead>
            <tbody>
              ${state.adminBorrowed
                .map(
                  (item) => `
                <tr>
                  <td>
                    <strong>${escapeHtml(item.title)}</strong>
                    <div style="font-size:12px;color:var(--wt-muted);">ISBN: ${escapeHtml(item.isbn)}</div>
                  </td>
                  <td>
                    <strong>${escapeHtml(item.member_name)}</strong>
                    <div style="font-size:12px;color:var(--wt-muted);">@${escapeHtml(item.username)}</div>
                  </td>
                  <td>${escapeHtml(item.member_phone)}</td>
                  <td>${escapeHtml(item.borrow_date)}</td>
                  <td>${escapeHtml(item.due_date)}</td>
                  <td>
                    <span class="wt-status-pill ${item.is_overdue ? 'overdue' : 'borrowed'}">
                      ${item.is_overdue ? 'เกินกำหนดคืน' : 'กำลังยืม'}
                    </span>
                  </td>
                  <td>
                    <button class="wt-btn wt-btn-outline wt-btn-sm" data-admin-return="${item.record_id}" type="button">
                      รับคืนหนังสือ
                    </button>
                  </td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `;

      body.querySelectorAll('[data-admin-return]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            const res = await apiFetch('/api/return', {
              method: 'POST',
              body: JSON.stringify({ record_id: Number(btn.dataset.adminReturn) }),
            });
            showToast(res.message);
            await loadBooks();
            render();
          } catch (err) {
            showToast(err.message, true);
          }
        });
      });
      return;
    }

    // 2.2.12 แสดงข้อมูลสมาชิก
    if (state.adminTab === 'members') {
      body.innerHTML = `
        <form id="adminMemberSearchForm" style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap;">
          <input
            type="search"
            id="adminMemberSearch"
            class="wt-input"
            style="max-width:320px;"
            placeholder="ค้นหาชื่อสมาชิก ชื่อผู้ใช้ อีเมล เบอร์โทร..."
            value="${escapeHtml(state.adminMemberQuery)}"
          />
          <button class="wt-btn wt-btn-outline wt-btn-sm" type="submit">ค้นหา</button>
        </form>
        <div class="wt-table-wrap">
          <table class="wt-table">
            <thead>
              <tr>
                <th>รหัส</th>
                <th>ชื่อ - นามสกุล</th>
                <th>ชื่อผู้ใช้</th>
                <th>อีเมล</th>
                <th>เบอร์โทร</th>
                <th>กำลังยืมอยู่</th>
                <th>ยืมสะสม</th>
              </tr>
            </thead>
            <tbody>
              ${state.adminMembers
                .map(
                  (m) => `
                <tr>
                  <td>#${m.member_id}</td>
                  <td>
                    <div style="display:flex;align-items:center;gap:8px;">
                      <span class="wt-avatar" style="background:${escapeHtml(m.avatar_color)}">${escapeHtml(m.full_name.charAt(0))}</span>
                      <strong>${escapeHtml(m.full_name)}</strong>
                    </div>
                  </td>
                  <td>@${escapeHtml(m.username)}</td>
                  <td>${escapeHtml(m.email)}</td>
                  <td>${escapeHtml(m.phone)}</td>
                  <td><span class="wt-status-pill ${m.active_borrows > 0 ? 'borrowed' : 'returned'}">${m.active_borrows} เล่ม</span></td>
                  <td>${m.total_borrows} ครั้ง</td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `;

      const searchForm = document.getElementById('adminMemberSearchForm');
      const searchEl = document.getElementById('adminMemberSearch');
      searchForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        state.adminMemberQuery = searchEl.value.trim();
        await loadAdminData();
        renderAdminTabBody();
      });
      return;
    }

    // 2.2.13 เพิ่มรายการหนังสือ (พร้อมพรีวิวปกแบบ Webtoon)
    if (state.adminTab === 'add-book') {
      body.innerHTML = `
        <div class="wt-admin-add-layout">
          <form id="addBookForm" class="wt-panel wt-form-grid" novalidate>
            <h3 style="margin:0 0 4px;font-size:18px;font-weight:800;">เพิ่มรายการหนังสือใหม่เข้าสู่ฐานข้อมูล</h3>
            <div class="wt-form-row-2">
              <div class="wt-field">
                <label for="bookTitle">ชื่อหนังสือ *</label>
                <input class="wt-input" id="bookTitle" type="text" placeholder="เช่น คู่มือการเขียนเว็บแอป" required />
              </div>
              <div class="wt-field">
                <label for="bookAuthor">ชื่อผู้แต่ง *</label>
                <input class="wt-input" id="bookAuthor" type="text" placeholder="เช่น สมศักดิ์ นักพัฒนา" required />
              </div>
            </div>

            <div class="wt-form-row-2">
              <div class="wt-field">
                <label for="bookIsbn">รหัส ISBN *</label>
                <input class="wt-input" id="bookIsbn" type="text" placeholder="เช่น 978-616-9999-01" required />
              </div>
              <div class="wt-field">
                <label for="bookCategory">หมวดหมู่ *</label>
                <select class="wt-select" id="bookCategory">
                  ${CATEGORIES.filter((c) => c !== 'ทั้งหมด')
                    .map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`)
                    .join('')}
                </select>
              </div>
            </div>

            <div class="wt-form-row-2">
              <div class="wt-field">
                <label for="bookTheme">ธีมสีปก Webtoon</label>
                <select class="wt-select" id="bookTheme">
                  <option value="emerald">Emerald (เขียวมรกต Webtoon)</option>
                  <option value="rose">Rose (ชมพูโรแมนติก)</option>
                  <option value="cobalt">Cobalt (น้ำเงินเทคโนโลยี)</option>
                  <option value="amber">Amber (ทองพัฒนาตนเอง)</option>
                  <option value="violet">Violet (ม่วงแฟนตาซี)</option>
                  <option value="obsidian">Obsidian (ดำระทึกขวัญ)</option>
                  <option value="teal">Teal (เขียวอมฟ้า)</option>
                  <option value="sunset">Sunset (ส้มอบอุ่น)</option>
                </select>
              </div>
              <div class="wt-field">
                <label for="bookBadge">ป้ายกำกับปก</label>
                <select class="wt-select" id="bookBadge">
                  <option value="NEW">NEW</option>
                  <option value="HOT">HOT</option>
                  <option value="UP">UP</option>
                  <option value="แนะนำ">แนะนำ</option>
                </select>
              </div>
            </div>

            <div class="wt-field">
              <label for="bookDesc">เรื่องย่อ / รายละเอียด *</label>
              <textarea class="wt-textarea" id="bookDesc" placeholder="อธิบายเนื้อหาของหนังสือโดยสังเขป..." required></textarea>
            </div>

            <div id="addBookError" class="wt-error-box hidden"></div>
            <button class="wt-btn wt-btn-primary wt-btn-lg" type="submit">บันทึกหนังสือลงฐานข้อมูล</button>
          </form>

          <div class="wt-panel">
            <div style="font-size:13px;font-weight:700;color:var(--wt-muted);margin-bottom:10px;">ตัวอย่างหน้าปกแบบ Webtoon</div>
            <div id="bookPreviewCard" style="max-width:210px;margin:0 auto;"></div>
          </div>
        </div>
      `;

      const updatePreview = () => {
        const previewBook = {
          book_id: 'live',
          title: document.getElementById('bookTitle').value || 'ตัวอย่างชื่อหนังสือ',
          author: document.getElementById('bookAuthor').value || 'ชื่อผู้แต่ง',
          category: document.getElementById('bookCategory').value,
          cover_theme: document.getElementById('bookTheme').value,
          cover_badge: document.getElementById('bookBadge').value,
          status: 'available',
          borrow_count: 0,
        };
        document.getElementById('bookPreviewCard').innerHTML = renderBookCard(previewBook);
      };

      ['bookTitle', 'bookAuthor', 'bookCategory', 'bookTheme', 'bookBadge'].forEach((id) => {
        document.getElementById(id).addEventListener('input', updatePreview);
        document.getElementById(id).addEventListener('change', updatePreview);
      });
      updatePreview();

      document.getElementById('addBookForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const errBox = document.getElementById('addBookError');
        errBox.classList.add('hidden');
        try {
          const res = await apiFetch('/api/admin/books', {
            method: 'POST',
            body: JSON.stringify({
              title: document.getElementById('bookTitle').value,
              author: document.getElementById('bookAuthor').value,
              isbn: document.getElementById('bookIsbn').value,
              category: document.getElementById('bookCategory').value,
              cover_theme: document.getElementById('bookTheme').value,
              cover_badge: document.getElementById('bookBadge').value,
              description: document.getElementById('bookDesc').value,
            }),
          });
          showToast(res.message);
          await loadBooks();
          render();
        } catch (err) {
          errBox.textContent = err.message;
          errBox.classList.remove('hidden');
        }
      });
    }
  }

  // ==================== MAIN RENDER & INIT ====================
  async function render() {
    renderHeaderAuth();
    updateActiveNav();
    const main = document.getElementById('appMain');

    if (state.view === 'home') {
      renderHomeView(main);
    } else if (state.view === 'catalog') {
      renderCatalogView(main);
    } else if (state.view === 'my-books') {
      await renderMyBooksView(main);
    } else if (state.view === 'history') {
      await renderHistoryView(main);
    } else if (state.view === 'admin') {
      await renderAdminView(main);
    }
  }

  function startHeroAutoSlide() {
    if (heroTimer) clearInterval(heroTimer);
    heroTimer = setInterval(() => {
      const totalFeatured = state.allBooks.length || state.books.length;
      if (state.view === 'home' && totalFeatured > 1 && document.getElementById('modalBackdrop').classList.contains('hidden')) {
        const count = Math.min(4, totalFeatured);
        state.heroIndex = (state.heroIndex + 1) % count;
        renderHomeView(document.getElementById('appMain'));
      }
    }, 6500);
  }

  async function init() {
    document.getElementById('logoBtn').addEventListener('click', () => navigate('home'));

    document.querySelectorAll('.wt-nav-link, .wt-bottom-item').forEach((btn) => {
      btn.addEventListener('click', () => navigate(btn.dataset.view));
    });

    document.getElementById('headerSearchForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      state.searchQuery = document.getElementById('headerSearchInput').value.trim();
      state.view = 'catalog';
      await loadBooks();
      render();
    });

    document.getElementById('modalBackdrop').addEventListener('click', (e) => {
      if (e.target.id === 'modalBackdrop') closeModal();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeModal();
    });

    await Promise.all([loadSession(), loadBooks()]);
    await render();
    startHeroAutoSlide();
  }

  init();
})();
