// ==========================================
// KONFIGURASI SUPABASE (GANTI DENGAN MILIK ANDA)
// ==========================================
const SUPABASE_URL = 'https://ehpjvmjkwkoulermtesu.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVocGp2bWprd2tvdWxlcm10ZXN1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0NzU3MzYsImV4cCI6MjExMjA1MTczNn0.KDdlW1fdB4i6cw8RX7ce4BOR_fyBHoq2h5mHaQfSlrw';

const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// State Global
let allWebApps = [];
let isAdmin = false;
let activeCategory = 'ALL';

// Gambar default jika thumbnail kosong
const DEFAULT_THUMBNAIL = 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=1000&auto=format&fit=crop';

// ==========================================
// HELPER KONVERSI LINK GOOGLE DRIVE (LH3)
// ==========================================
function extractDriveId(rawUrl) {
  if (!rawUrl) return null;
  const url = rawUrl.trim();

  // Format: https://drive.google.com/file/d/FILE_ID/view...
  const fileMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch && fileMatch[1]) return fileMatch[1];

  // Format: https://lh3.googleusercontent.com/d/FILE_ID...
  const lh3Match = url.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/);
  if (lh3Match && lh3Match[1]) return lh3Match[1];

  // Format: ...?id=FILE_ID atau &id=FILE_ID di domain drive.google.com
  const idMatch = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (url.includes('drive.google.com') && idMatch && idMatch[1]) return idMatch[1];

  return null;
}

function normalizeImageUrl(rawUrl) {
  if (!rawUrl) return null;
  const url = rawUrl.trim();
  if (!url) return null;

  const driveId = extractDriveId(url);
  if (driveId) {
    return `https://lh3.googleusercontent.com/d/${driveId}=w1200`;
  }

  return url;
}

// Fallback otomatis: jika lh3 gagal -> coba /thumbnail Drive -> lalu DEFAULT_THUMBNAIL
function handleImageError(imgEl, rawUrl) {
  const driveId = extractDriveId(rawUrl);
  const thumbUrl = driveId ? `https://drive.google.com/thumbnail?id=${driveId}&sz=w1000` : null;

  if (thumbUrl && !imgEl.dataset.triedThumb) {
    imgEl.dataset.triedThumb = '1';
    imgEl.src = thumbUrl;
    return;
  }

  if (!imgEl.dataset.triedDefault) {
    imgEl.dataset.triedDefault = '1';
    imgEl.src = DEFAULT_THUMBNAIL;
  }
}

function updateThumbPreview(rawUrl) {
  const box = document.getElementById('thumb-preview-box');
  const img = document.getElementById('thumb-preview-img');
  const converted = normalizeImageUrl(rawUrl);

  if (converted) {
    delete img.dataset.triedThumb;
    delete img.dataset.triedDefault;
    img.onerror = () => handleImageError(img, rawUrl);
    img.src = converted;
    box.classList.remove('hidden');
  } else {
    img.src = '';
    box.classList.add('hidden');
  }
}

document.getElementById('input-thumbnail').addEventListener('input', (e) => {
  updateThumbPreview(e.target.value);
});

// ==========================================
// INISIALISASI & AUTENTIKASI
// ==========================================
document.addEventListener('DOMContentLoaded', async () => {
  await checkSession();
  await fetchWebApps();

  // Efek Navbar gelap saat di-scroll
  window.addEventListener('scroll', () => {
    const nav = document.getElementById('navbar');
    if (window.scrollY > 40) {
      nav.classList.add('bg-[#141414]/95', 'backdrop-blur-md', 'shadow-md');
      nav.classList.remove('bg-gradient-to-b', 'from-black/85', 'via-black/40', 'to-transparent');
    } else {
      nav.classList.remove('bg-[#141414]/95', 'backdrop-blur-md', 'shadow-md');
      nav.classList.add('bg-gradient-to-b', 'from-black/85', 'via-black/40', 'to-transparent');
    }
  });

  // Live Search
  document.getElementById('search-input').addEventListener('input', (e) => {
    renderDashboard(e.target.value.toLowerCase());
  });
});

async function checkSession() {
  const { data: { session } } = await supabaseClient.auth.getSession();
  updateAdminUI(!!session);
}

function updateAdminUI(loggedIn) {
  isAdmin = loggedIn;
  const adminBar = document.getElementById('admin-bar');
  const toggleBtn = document.getElementById('admin-toggle-btn');
  const heroSection = document.getElementById('hero-section');

  if (isAdmin) {
    adminBar.classList.remove('hidden');
    toggleBtn.classList.add('hidden');
    heroSection.classList.remove('pt-24');
    heroSection.classList.add('pt-32');
  } else {
    adminBar.classList.add('hidden');
    toggleBtn.classList.remove('hidden');
    heroSection.classList.remove('pt-32');
    heroSection.classList.add('pt-24');
  }
}

// ==========================================
// AMBIL DATA & RENDER TAMPILAN
// ==========================================
async function fetchWebApps() {
  const { data, error } = await supabaseClient
    .from('webapps')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Gagal mengambil data:', error);
    document.getElementById('hero-title').textContent = 'Gagal Memuat Data';
    document.getElementById('hero-desc').textContent = 'Periksa koneksi Supabase URL dan API Key di app.js.';
    return;
  }

  allWebApps = data || [];
  renderCategoriesNav();
  renderHeroBanner();
  renderDashboard();
}

function renderHeroBanner() {
  if (allWebApps.length === 0) {
    document.getElementById('hero-title').textContent = 'Selamat Datang di Webflix';
    document.getElementById('hero-desc').textContent = 'Belum ada aplikasi yang ditambahkan. Klik ikon gembok di pojok kanan atas untuk masuk ke Mode Admin dan mulai menambahkan link web Anda.';
    document.getElementById('hero-open-btn').classList.add('hidden');
    document.getElementById('hero-info-btn').classList.add('hidden');
    return;
  }

  const featured = allWebApps.find(app => app.is_featured) || allWebApps[0];
  const heroImg = document.getElementById('hero-bg');
  delete heroImg.dataset.triedThumb;
  delete heroImg.dataset.triedDefault;
  heroImg.onerror = () => handleImageError(heroImg, featured.thumbnail_url);
  heroImg.src = normalizeImageUrl(featured.thumbnail_url) || DEFAULT_THUMBNAIL;

  document.getElementById('hero-badge').textContent = `★ ${featured.category}`;
  document.getElementById('hero-title').textContent = featured.title;
  document.getElementById('hero-desc').textContent = featured.description || 'Klik Buka Aplikasi untuk langsung mengakses sistem ini.';

  const openBtn = document.getElementById('hero-open-btn');
  const infoBtn = document.getElementById('hero-info-btn');
  openBtn.classList.remove('hidden');
  infoBtn.classList.remove('hidden');
  openBtn.href = featured.url;
  infoBtn.onclick = () => openDetailModal(featured);
}

function renderCategoriesNav() {
  const navContainer = document.getElementById('category-nav');
  const categories = ['ALL', ...new Set(allWebApps.map(item => item.category))];

  navContainer.innerHTML = categories.map(cat => `
    <button onclick="filterByCategory('${cat.replace(/'/g, "\\'")}')"
      class="hover:text-white transition shrink-0 ${activeCategory === cat ? 'text-white font-bold' : 'text-gray-400'}">
      ${cat === 'ALL' ? 'Semua' : cat}
    </button>
  `).join('');
}

function filterByCategory(cat) {
  activeCategory = cat;
  renderCategoriesNav();
  renderDashboard(document.getElementById('search-input').value.toLowerCase());
}

function resetFilter() {
  activeCategory = 'ALL';
  document.getElementById('search-input').value = '';
  renderCategoriesNav();
  renderDashboard();
}

function renderDashboard(searchQuery = '') {
  const container = document.getElementById('rows-container');

  let filtered = allWebApps.filter(app => {
    const matchSearch = app.title.toLowerCase().includes(searchQuery) ||
                        (app.description && app.description.toLowerCase().includes(searchQuery));
    const matchCat = activeCategory === 'ALL' || app.category === activeCategory;
    return matchSearch && matchCat;
  });

  if (filtered.length === 0) {
    container.innerHTML = `<div class="text-center py-16 text-gray-500">Tidak ada aplikasi yang cocok dengan pencarian Anda.</div>`;
    return;
  }

  const grouped = filtered.reduce((acc, app) => {
    const cat = app.category || 'Umum';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(app);
    return acc;
  }, {});

  container.innerHTML = Object.entries(grouped).map(([category, apps]) => `
    <section class="space-y-3">
      <h2 class="text-base sm:text-xl font-bold text-gray-100 flex items-center gap-2">
        ${category} <span class="text-xs font-normal text-gray-500">(${apps.length})</span>
      </h2>
      <div class="flex gap-3.5 sm:gap-4 overflow-x-auto no-scrollbar py-3 px-1">
        ${apps.map(app => createCardHTML(app)).join('')}
      </div>
    </section>
  `).join('');
}

function createCardHTML(app) {
  const thumb = normalizeImageUrl(app.thumbnail_url) || DEFAULT_THUMBNAIL;
  const rawThumbEscaped = (app.thumbnail_url || '').replace(/'/g, "\\'");
  const appJson = encodeURIComponent(JSON.stringify(app));

  const adminControls = isAdmin ? `
    <div class="absolute top-2 right-2 z-30 flex gap-1.5 bg-black/50 p-1 rounded-full">
      <button onclick="event.stopPropagation(); openEditModal('${appJson}')" title="Edit"
        class="bg-blue-600 hover:bg-blue-500 text-white w-7 h-7 rounded-full flex items-center justify-center text-xs shadow">
        <i class="fa-solid fa-pen"></i>
      </button>
      <button onclick="event.stopPropagation(); deleteWebApp(${app.id}, '${app.title.replace(/'/g, "\\'")}')" title="Hapus"
        class="bg-red-600 hover:bg-red-500 text-white w-7 h-7 rounded-full flex items-center justify-center text-xs shadow">
        <i class="fa-solid fa-trash"></i>
      </button>
    </div>
  ` : '';

  return `
    <div onclick="window.open('${app.url}', '_blank', 'noopener,noreferrer')"
      class="netflix-card relative flex-none w-60 sm:w-72 bg-[#1F1F1F] rounded-lg overflow-hidden cursor-pointer group border border-white/10">
      ${adminControls}
      <div class="relative aspect-video bg-black overflow-hidden">
        <img src="${thumb}" alt="${app.title}" loading="lazy"
          onerror="handleImageError(this, '${rawThumbEscaped}')"
          class="w-full h-full object-cover object-top group-hover:opacity-85 transition">
        <div class="absolute inset-0 bg-gradient-to-t from-[#1F1F1F] via-transparent to-transparent opacity-90"></div>
        <div class="hidden sm:block absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 transition">
          <span class="bg-white text-black text-xs font-bold px-2.5 py-1 rounded-full shadow">
            <i class="fa-solid fa-play text-[10px] mr-1"></i> Buka
          </span>
        </div>
      </div>
      <div class="p-3 sm:p-3.5 space-y-1.5">
        <div class="flex justify-between items-start gap-2">
          <h3 class="font-bold text-sm sm:text-base text-white line-clamp-1 group-hover:text-[#E50914] transition">${app.title}</h3>
          <button onclick="event.stopPropagation(); openDetailModal(JSON.parse(decodeURIComponent('${appJson}')))"
            title="Detail Info" class="text-gray-400 hover:text-white text-sm px-1 shrink-0">
            <i class="fa-solid fa-circle-info"></i>
          </button>
        </div>
        <p class="text-xs text-gray-400 line-clamp-2 min-h-[2rem]">${app.description || 'Klik untuk membuka aplikasi web.'}</p>
      </div>
    </div>
  `;
}

// ==========================================
// MODAL & CRUD ADMIN
// ==========================================
function openDetailModal(app) {
  const modalImg = document.getElementById('modal-img');
  delete modalImg.dataset.triedThumb;
  delete modalImg.dataset.triedDefault;
  modalImg.onerror = () => handleImageError(modalImg, app.thumbnail_url);
  modalImg.src = normalizeImageUrl(app.thumbnail_url) || DEFAULT_THUMBNAIL;

  document.getElementById('modal-category').textContent = app.category;
  document.getElementById('modal-date').textContent = new Date(app.created_at).toLocaleDateString('id-ID', { year: 'numeric', month: 'long', day: 'numeric' });
  document.getElementById('modal-title').textContent = app.title;
  document.getElementById('modal-desc').textContent = app.description || 'Tidak ada deskripsi tambahan.';
  document.getElementById('modal-link').href = app.url;
  document.getElementById('detail-modal').classList.remove('hidden');
}

function openLoginModal() {
  document.getElementById('login-error').classList.add('hidden');
  document.getElementById('login-modal').classList.remove('hidden');
}

function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

// Proses Login Admin
document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('admin-email').value;
  const password = document.getElementById('admin-password').value;
  const errEl = document.getElementById('login-error');

  const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
  if (error) {
    errEl.textContent = 'Login gagal: Email atau password salah.';
    errEl.classList.remove('hidden');
    return;
  }

  closeModal('login-modal');
  updateAdminUI(true);
  renderDashboard();
  renderHeroBanner();
});

async function logoutAdmin() {
  await supabaseClient.auth.signOut();
  updateAdminUI(false);
  renderDashboard();
  renderHeroBanner();
}

// Buka Form Tambah
function openFormModal() {
  document.getElementById('form-modal-title').textContent = 'Tambah Aplikasi Web Baru';
  document.getElementById('webapp-form').reset();
  document.getElementById('edit-id').value = '';
  updateThumbPreview('');
  document.getElementById('form-modal').classList.remove('hidden');
}

// Buka Form Edit
function openEditModal(encodedApp) {
  const app = JSON.parse(decodeURIComponent(encodedApp));
  document.getElementById('form-modal-title').textContent = 'Edit Aplikasi Web';
  document.getElementById('edit-id').value = app.id;
  document.getElementById('input-title').value = app.title;
  document.getElementById('input-url').value = app.url;
  document.getElementById('input-category').value = app.category;
  document.getElementById('input-thumbnail').value = app.thumbnail_url || '';
  document.getElementById('input-desc').value = app.description || '';
  document.getElementById('input-featured').checked = app.is_featured;
  updateThumbPreview(app.thumbnail_url || '');
  document.getElementById('form-modal').classList.remove('hidden');
}

// Simpan (Tambah / Update)
document.getElementById('webapp-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const saveBtn = document.getElementById('save-btn');
  saveBtn.disabled = true;
  saveBtn.textContent = 'Menyimpan...';

  const id = document.getElementById('edit-id').value;
  const isFeatured = document.getElementById('input-featured').checked;
  const cleanThumb = normalizeImageUrl(document.getElementById('input-thumbnail').value);

  const payload = {
    title: document.getElementById('input-title').value.trim(),
    url: document.getElementById('input-url').value.trim(),
    category: document.getElementById('input-category').value.trim() || 'Umum',
    thumbnail_url: cleanThumb,
    description: document.getElementById('input-desc').value.trim(),
    is_featured: isFeatured
  };

  if (isFeatured) {
    await supabaseClient.from('webapps').update({ is_featured: false }).neq('id', 0);
  }

  let result;
  if (id) {
    result = await supabaseClient.from('webapps').update(payload).eq('id', id);
  } else {
    result = await supabaseClient.from('webapps').insert([payload]);
  }

  saveBtn.disabled = false;
  saveBtn.textContent = 'Simpan Data';

  if (result.error) {
    alert('Gagal menyimpan: ' + result.error.message);
    return;
  }

  closeModal('form-modal');
  await fetchWebApps();
});

// Hapus Web
async function deleteWebApp(id, title) {
  if (!confirm(`Yakin ingin menghapus "${title}" dari dashboard?`)) return;

  const { error } = await supabaseClient.from('webapps').delete().eq('id', id);
  if (error) {
    alert('Gagal menghapus: ' + error.message);
    return;
  }

  await fetchWebApps();
}
