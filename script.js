
// ── STATE ────────────────────────────────────────────────────
const State = {
  contacts: [],
  currentView: 'all',
  currentSort: 'default',
  currentLayout: 'grid',
  searchQuery: '',
  multiSelectMode: false,
  selectedIds: new Set(),
  editingId: null,
  deletingId: null,
  viewingId: null,
  theme: 'dark',

  save() {
    localStorage.setItem('cm_contacts', JSON.stringify(this.contacts));
    localStorage.setItem('cm_theme', this.theme);
    localStorage.setItem('cm_layout', this.currentLayout);
    localStorage.setItem('cm_sort', this.currentSort);
  },

  load() {
    const c = localStorage.getItem('cm_contacts');
    if (c) this.contacts = JSON.parse(c);
    this.theme = localStorage.getItem('cm_theme') || 'dark';
    this.currentLayout = localStorage.getItem('cm_layout') || 'grid';
    this.currentSort = localStorage.getItem('cm_sort') || 'default';
  }
};

// ── UTILS ────────────────────────────────────────────────────
const $ = id => document.getElementById(id);
const $$ = sel => document.querySelectorAll(sel);

function initials(name) {
  return name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase();
}

function tagClass(cat) {
  return { work: 'tag-work', personal: 'tag-personal', family: 'tag-family', other: 'tag-other' }[cat] || 'tag-other';
}

function tagLabel(cat) {
  return { work: '💼 Work', personal: '❤️ Personal', family: '🏠 Family', other: '🏷️ Other' }[cat] || cat;
}

function formatDate(ts) {
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function isThisWeek(ts) {
  const now = Date.now();
  return now - ts < 7 * 24 * 60 * 60 * 1000;
}

// Debounce search
function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

// ── TOAST ────────────────────────────────────────────────────
function toast(message, type = 'success') {
  const icons = { success: 'fas fa-check-circle', error: 'fas fa-times-circle', info: 'fas fa-info-circle', warning: 'fas fa-exclamation-triangle' };
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<i class="${icons[type]}"></i><span>${message}</span>`;
  $('toastStack').appendChild(el);
  setTimeout(() => {
    el.classList.add('removing');
    el.addEventListener('animationend', () => el.remove());
  }, 3200);
}

// ── CLOCK ────────────────────────────────────────────────────
function updateClock() {
  const now = new Date();
  $('clock').textContent = now.toLocaleTimeString('en-US', { hour12: false });
}
setInterval(updateClock, 1000);
updateClock();

// ── STATS ────────────────────────────────────────────────────
function updateStats() {
  const c = State.contacts;
  $('statTotal').textContent = c.length;
  $('navBadgeAll').textContent = c.length;
  const favCount = c.filter(x => x.favorite).length;
  $('statFav').textContent = favCount;
  $('navBadgeFav').textContent = favCount;
  const companies = new Set(c.map(x => x.company).filter(Boolean)).size;
  $('statCompanies').textContent = companies;
  $('statRecent').textContent = c.filter(x => isThisWeek(x.id)).length;
}

// ── FILTER / SORT ─────────────────────────────────────────────
function getFilteredContacts() {
  let list = [...State.contacts];

  // View filter
  if (State.currentView === 'favorites') list = list.filter(c => c.favorite);
  else if (State.currentView === 'recent') list = list.sort((a, b) => b.id - a.id).slice(0, 10);
  else if (['work','personal','family','other'].includes(State.currentView))
    list = list.filter(c => c.category === State.currentView);

  // Search
  const q = State.searchQuery.toLowerCase();
  if (q) {
    list = list.filter(c =>
      c.name.toLowerCase().includes(q) ||
      (c.email && c.email.toLowerCase().includes(q)) ||
      (c.company && c.company.toLowerCase().includes(q)) ||
      (c.category && c.category.toLowerCase().includes(q))
    );
  }

  // Sort
  if (State.currentSort === 'az') list.sort((a, b) => a.name.localeCompare(b.name));
  else if (State.currentSort === 'recent') list.sort((a, b) => b.id - a.id);
  else if (State.currentSort === 'fav') { list.sort((a, b) => (b.favorite ? 1 : 0) - (a.favorite ? 1 : 0)); }

  return list;
}

// ── RENDER CONTACTS ──────────────────────────────────────────
function renderContacts() {
  const grid = $('contactsGrid');
  const list = getFilteredContacts();

  // Layout mode
  grid.className = 'contacts-grid' + (State.currentLayout === 'list' ? ' list-mode' : '');
  if (State.multiSelectMode) grid.classList.add('multi-select-mode');

  if (list.length === 0) {
    grid.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon"><i class="fas fa-address-book"></i></div>
        <div class="empty-title">${State.searchQuery ? 'No results found' : 'No contacts yet'}</div>
        <div class="empty-sub">${State.searchQuery ? `No contacts match "${State.searchQuery}". Try a different search.` : 'Click "New Contact" to add your first contact.'}</div>
      </div>`;
    return;
  }

  grid.innerHTML = list.map((c, i) => buildCard(c, i)).join('');

  // Attach card events via delegation (see below)
}

function buildCard(c, i) {
  const avatarHtml = c.avatar
    ? `<img src="${c.avatar}" alt="${c.name}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'">`
    : '';
  const avatarFallback = `<span style="display:${c.avatar ? 'none' : 'flex'};width:100%;height:100%;align-items:center;justify-content:center;">${initials(c.name)}</span>`;

  const delay = Math.min(i * 0.04, 0.5);

  return `
  <div class="contact-card" data-id="${c.id}" style="animation-delay:${delay}s">
    <div class="select-checkbox" data-action="select" data-id="${c.id}">
      ${State.selectedIds.has(c.id) ? '✓' : ''}
    </div>
    <div class="card-actions-top">
      <div class="card-action edit" data-action="edit" data-id="${c.id}" title="Edit"><i class="fas fa-pen"></i></div>
      <div class="card-action del" data-action="delete" data-id="${c.id}" title="Delete"><i class="fas fa-trash"></i></div>
    </div>
    <div class="card-top">
      <div class="avatar-wrap">
        <div class="avatar">${avatarHtml}${avatarFallback}</div>
        <div class="fav-star ${c.favorite ? 'active' : ''}" data-action="fav" data-id="${c.id}" title="Favorite">
          <i class="fas fa-star"></i>
        </div>
      </div>
      <div class="card-info">
        <div class="card-name">${c.name}</div>
        <div class="card-title">${[c.title, c.company].filter(Boolean).join(' @ ') || 'No title'}</div>
        <span class="card-tag ${tagClass(c.category)}">${tagLabel(c.category)}</span>
      </div>
    </div>
    <div class="card-divider"></div>
    <div class="card-details">
      ${c.email ? `<div class="card-detail"><i class="fas fa-envelope"></i><span>${c.email}</span></div>` : ''}
      ${c.phone ? `<div class="card-detail"><i class="fas fa-phone"></i><span>${c.phone}</span></div>` : ''}
      <div class="card-detail"><i class="fas fa-calendar-alt"></i><span>${formatDate(c.id)}</span></div>
    </div>
    ${c.favorite ? '<div class="pin-badge"><i class="fas fa-thumbtack"></i></div>' : ''}
  </div>`;
}

// ── CARD EVENTS (delegation) ─────────────────────────────────
document.addEventListener('click', e => {
  const action = e.target.closest('[data-action]');
  if (!action) {
    // Clicking card body → profile
    const card = e.target.closest('.contact-card');
    if (card && !State.multiSelectMode) {
      openProfile(card.dataset.id);
    }
    if (card && State.multiSelectMode) {
      toggleSelect(card.dataset.id);
    }
    return;
  }

  e.stopPropagation();
  const { action: act, id } = action.dataset;

  if (act === 'fav') toggleFavorite(id);
  else if (act === 'edit') openEditModal(id);
  else if (act === 'delete') openDeleteModal(id);
  else if (act === 'select') toggleSelect(id);
});

// ── FAVORITE ─────────────────────────────────────────────────
function toggleFavorite(id) {
  const c = State.contacts.find(x => x.id == id);
  if (!c) return;
  c.favorite = !c.favorite;
  State.save();
  renderContacts();
  updateStats();
  toast(c.favorite ? `⭐ ${c.name} added to favorites` : `${c.name} removed from favorites`, 'info');
}

// ── PROFILE MODAL ────────────────────────────────────────────
function openProfile(id) {
  const c = State.contacts.find(x => x.id == id);
  if (!c) return;
  State.viewingId = id;

  const avatarHtml = c.avatar
    ? `<img src="${c.avatar}" alt="${c.name}" style="width:100%;height:100%;object-fit:cover;border-radius:16px" onerror="this.style.display='none';this.parentElement.textContent='${initials(c.name)}';">`
    : initials(c.name);

  $('profileContent').innerHTML = `
    <div class="profile-hero">
      <div class="profile-avatar">${avatarHtml}</div>
      <div>
        <div class="profile-name">${c.name}</div>
        <div class="profile-job">${[c.title, c.company].filter(Boolean).join(' @ ') || '—'}</div>
        <div style="margin-top:8px"><span class="card-tag ${tagClass(c.category)}">${tagLabel(c.category)}</span></div>
      </div>
    </div>
    <div class="profile-row">
      <div class="profile-field">
        <div class="profile-field-label">Email</div>
        <div class="profile-field-val">${c.email || '—'}</div>
      </div>
      <div class="profile-field">
        <div class="profile-field-label">Phone</div>
        <div class="profile-field-val">${c.phone || '—'}</div>
      </div>
      <div class="profile-field">
        <div class="profile-field-label">Company</div>
        <div class="profile-field-val">${c.company || '—'}</div>
      </div>
      <div class="profile-field">
        <div class="profile-field-label">Added</div>
        <div class="profile-field-val">${formatDate(c.id)}</div>
      </div>
    </div>
    ${c.notes ? `<div class="profile-notes">${c.notes}</div>` : ''}
  `;

  openModal('profileModal');
}

$('closeProfileModal').onclick = () => closeModal('profileModal');
$('profileEditBtn').onclick = () => { closeModal('profileModal'); openEditModal(State.viewingId); };
$('profileDeleteBtn').onclick = () => { closeModal('profileModal'); openDeleteModal(State.viewingId); };

// ── ADD MODAL ────────────────────────────────────────────────
$('openAddModal').onclick = openAddModal;
$('cancelForm').onclick = () => closeModal('formModal');
$('closeFormModal').onclick = () => closeModal('formModal');

function openAddModal() {
  State.editingId = null;
  $('formModalTitle').textContent = 'New Contact';
  $('submitLabel').textContent = 'Add Contact';
  $('contactForm').reset();
  clearFormErrors();
  openModal('formModal');
}

function openEditModal(id) {
  const c = State.contacts.find(x => x.id == id);
  if (!c) return;
  State.editingId = id;
  $('formModalTitle').textContent = 'Edit Contact';
  $('submitLabel').textContent = 'Save Changes';

  $('f_name').value = c.name || '';
  $('f_email').value = c.email || '';
  $('f_phone').value = c.phone || '';
  $('f_category').value = c.category || 'work';
  $('f_title').value = c.title || '';
  $('f_company').value = c.company || '';
  $('f_avatar').value = c.avatar || '';
  $('f_notes').value = c.notes || '';

  clearFormErrors();
  openModal('formModal');
}

// ── FORM SUBMIT ──────────────────────────────────────────────
$('contactForm').onsubmit = e => {
  e.preventDefault();
  if (!validateForm()) return;

  const data = {
    name: $('f_name').value.trim(),
    email: $('f_email').value.trim(),
    phone: $('f_phone').value.trim(),
    category: $('f_category').value,
    title: $('f_title').value.trim(),
    company: $('f_company').value.trim(),
    avatar: $('f_avatar').value.trim(),
    notes: $('f_notes').value.trim(),
  };

  if (State.editingId) {
    const idx = State.contacts.findIndex(x => x.id == State.editingId);
    if (idx !== -1) {
      State.contacts[idx] = { ...State.contacts[idx], ...data };
      toast(`✏️ ${data.name} updated`, 'info');
    }
  } else {
    // Duplicate check
    if (State.contacts.some(c => c.email && c.email.toLowerCase() === data.email.toLowerCase())) {
      toast('A contact with this email already exists', 'warning');
      return;
    }
    data.id = Date.now();
    data.favorite = false;
    State.contacts.push(data);
    toast(`✅ ${data.name} added`, 'success');
  }

  State.save();
  closeModal('formModal');
  renderContacts();
  updateStats();
};

function validateForm() {
  let valid = true;
  const nameG = $('f_name').closest('.form-group');
  const emailG = $('f_email').closest('.form-group');

  if (!$('f_name').value.trim()) { nameG.classList.add('has-error'); valid = false; }
  else nameG.classList.remove('has-error');

  const email = $('f_email').value.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { emailG.classList.add('has-error'); valid = false; }
  else emailG.classList.remove('has-error');

  return valid;
}

function clearFormErrors() {
  $$('.form-group.has-error').forEach(g => g.classList.remove('has-error'));
}

// ── DELETE ───────────────────────────────────────────────────
$('cancelDelete').onclick = () => closeModal('deleteModal');
$('confirmDelete').onclick = () => {
  if (State.deletingId) {
    const c = State.contacts.find(x => x.id == State.deletingId);
    State.contacts = State.contacts.filter(x => x.id != State.deletingId);
    State.save();
    renderContacts();
    updateStats();
    toast(`🗑️ ${c ? c.name : 'Contact'} deleted`, 'error');
    State.deletingId = null;
  }
  closeModal('deleteModal');
};

function openDeleteModal(id) {
  State.deletingId = id;
  openModal('deleteModal');
}

// ── MULTI SELECT ─────────────────────────────────────────────
$('multiSelectToggle').onclick = () => {
  State.multiSelectMode = !State.multiSelectMode;
  State.selectedIds.clear();
  $('selectBar').classList.toggle('visible', State.multiSelectMode);
  $('multiSelectToggle').style.color = State.multiSelectMode ? 'var(--accent2)' : '';
  renderContacts();
  updateSelectBar();
};

$('cancelSelectBtn').onclick = () => {
  State.multiSelectMode = false;
  State.selectedIds.clear();
  $('selectBar').classList.remove('visible');
  $('multiSelectToggle').style.color = '';
  renderContacts();
};

$('selectAllBtn').onclick = () => {
  const visible = getFilteredContacts().map(c => c.id);
  if (State.selectedIds.size === visible.length) State.selectedIds.clear();
  else visible.forEach(id => State.selectedIds.add(id));
  renderContacts();
  updateSelectBar();
};

$('bulkDeleteBtn').onclick = () => {
  if (State.selectedIds.size === 0) return;
  const count = State.selectedIds.size;
  State.contacts = State.contacts.filter(c => !State.selectedIds.has(c.id));
  State.selectedIds.clear();
  State.multiSelectMode = false;
  $('selectBar').classList.remove('visible');
  $('multiSelectToggle').style.color = '';
  State.save();
  renderContacts();
  updateStats();
  toast(`🗑️ ${count} contact(s) deleted`, 'error');
};

function toggleSelect(id) {
  const numId = Number(id);
  if (State.selectedIds.has(numId)) State.selectedIds.delete(numId);
  else State.selectedIds.add(numId);
  updateSelectBar();
  renderContacts();
}

function updateSelectBar() {
  $('selectCount').textContent = `${State.selectedIds.size} selected`;
}

// ── SEARCH ───────────────────────────────────────────────────
const handleSearch = debounce(q => {
  State.searchQuery = q;
  renderContacts();
}, 250);

$('searchInput').oninput = e => handleSearch(e.target.value);

// ── FILTER BUTTONS ───────────────────────────────────────────
$$('[data-sort]').forEach(btn => {
  btn.onclick = () => {
    $$('[data-sort]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    State.currentSort = btn.dataset.sort;
    State.save();
    renderContacts();
  };
});

// ── SIDEBAR NAV ──────────────────────────────────────────────
$$('[data-view]').forEach(item => {
  item.onclick = () => {
    $$('[data-view]').forEach(i => i.classList.remove('active'));
    item.classList.add('active');
    State.currentView = item.dataset.view;
    renderContacts();
    // close sidebar on mobile
    if (window.innerWidth <= 860) closeSidebar();
  };
});

// ── LAYOUT TOGGLE ────────────────────────────────────────────
$('gridView').onclick = () => {
  State.currentLayout = 'grid';
  $('gridView').classList.add('active');
  $('listView').classList.remove('active');
  State.save();
  renderContacts();
};

$('listView').onclick = () => {
  State.currentLayout = 'list';
  $('listView').classList.add('active');
  $('gridView').classList.remove('active');
  State.save();
  renderContacts();
};

// ── THEME ────────────────────────────────────────────────────
const themeToggle = $('themeToggle');

function applyTheme() {
  document.documentElement.setAttribute('data-theme', State.theme);
  themeToggle.classList.toggle('on', State.theme === 'dark');
}

themeToggle.onclick = () => {
  State.theme = State.theme === 'dark' ? 'light' : 'dark';
  applyTheme();
  State.save();
};

// ── EXPORT / IMPORT ──────────────────────────────────────────
$('exportBtn').onclick = () => {
  const blob = new Blob([JSON.stringify(State.contacts, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `contacts_${new Date().toISOString().split('T')[0]}.json`;
  a.click();
  toast('📦 Contacts exported', 'success');
};

$('importFile').onchange = e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      const imported = JSON.parse(ev.target.result);
      if (!Array.isArray(imported)) throw new Error();
      const newOnes = imported.filter(im =>
        !State.contacts.some(c => c.email && c.email.toLowerCase() === (im.email || '').toLowerCase())
      );
      State.contacts.push(...newOnes);
      State.save();
      renderContacts();
      updateStats();
      toast(`📥 ${newOnes.length} contacts imported`, 'success');
    } catch {
      toast('Invalid JSON file', 'error');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
};

// ── MODAL HELPERS ────────────────────────────────────────────
function openModal(id) { $(id).classList.add('open'); }
function closeModal(id) { $(id).classList.remove('open'); }

// Close modal on backdrop click
$$('.modal-backdrop').forEach(bd => {
  bd.onclick = e => { if (e.target === bd) bd.classList.remove('open'); };
});

// ── MOBILE SIDEBAR ────────────────────────────────────────────
$('hamburger').onclick = () => {
  $('sidebar').classList.add('open');
  $('sidebarOverlay').classList.add('visible');
};

$('sidebarOverlay').onclick = closeSidebar;

function closeSidebar() {
  $('sidebar').classList.remove('open');
  $('sidebarOverlay').classList.remove('visible');
}

// ── KEYBOARD SHORTCUTS ────────────────────────────────────────
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
    e.preventDefault();
    $('searchInput').focus();
    $('searchInput').select();
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
    e.preventDefault();
    openAddModal();
  }
  if (e.key === 'Escape') {
    $$('.modal-backdrop.open').forEach(m => m.classList.remove('open'));
  }
});

// ── INIT ─────────────────────────────────────────────────────
function init() {
  State.load();
  applyTheme();

  // Restore layout btn
  if (State.currentLayout === 'list') {
    $('listView').classList.add('active');
    $('gridView').classList.remove('active');
  }

  // Restore sort btn
  $$('[data-sort]').forEach(b => {
    b.classList.toggle('active', b.dataset.sort === State.currentSort);
  });

  renderContacts();
  updateStats();
}

document.addEventListener('DOMContentLoaded', init);