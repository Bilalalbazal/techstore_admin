// ============================================
// js/admin.js - لوحة التحكم الكاملة المطورة
// إصلاح مشكلة النوافذ المتداخلة + Supabase Storage
// ============================================
import {
  db, auth, collection, doc, getDocs, getDoc, addDoc, updateDoc, deleteDoc,
  setDoc, serverTimestamp, signInWithEmailAndPassword, signOut, onAuthStateChanged,
  uploadImage, deleteImage
} from './firebase-config.js';
import { translateText } from './translate.js';

// ===== State =====
let currentImageFile = null;
let currentImageUrl = '';
let modalScrollY = 0;
let sidebarScrollY = 0;

function lockPageScroll() {
  modalScrollY = window.scrollY || window.pageYOffset || 0;
  document.documentElement.classList.add('modal-open');
  document.body.classList.add('modal-open');
  document.body.style.position = 'fixed';
  document.body.style.top = `-${modalScrollY}px`;
  document.body.style.left = '0';
  document.body.style.right = '0';
  document.body.style.width = '100%';
}

function unlockPageScroll() {
  document.documentElement.classList.remove('modal-open');
  document.body.classList.remove('modal-open');
  document.body.style.position = '';
  document.body.style.top = '';
  document.body.style.left = '';
  document.body.style.right = '';
  document.body.style.width = '';
  window.scrollTo(0, modalScrollY);
}

// ===== Init =====
document.addEventListener('DOMContentLoaded', () => {
  setupAuth();
  setupSidebar();
  setupSidebarBackdrop();
  setupResponsiveTables();
  setupModals();
  setupAutoTranslation();
  setupImageUpload();
});

// ======================================================
// AUTH
// ======================================================
function setupAuth() {
  onAuthStateChanged(auth, user => {
    const login = document.getElementById('loginScreen');
    const dash = document.getElementById('adminDashboard');
    if (user) {
      login.style.display = 'none';
      dash.style.display = 'flex';
      initDashboard();
    } else {
      login.style.display = 'flex';
      dash.style.display = 'none';
    }
  });

  document.getElementById('loginForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = document.getElementById('loginBtn');
    const err = document.getElementById('loginError');
    btn.disabled = true;
    btn.innerHTML = '<div class="spinner spinner-sm"></div>';
    err.style.display = 'none';

    try {
      await signInWithEmailAndPassword(auth,
        document.getElementById('loginEmail').value,
        document.getElementById('loginPassword').value
      );
    } catch (error) {
      err.style.display = 'block';
      err.textContent = 'البريد أو كلمة المرور غير صحيحة';
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-sign-in-alt"></i> تسجيل الدخول';
    }
  });

  document.getElementById('logoutBtn')?.addEventListener('click', () => {
    if (confirm('تسجيل الخروج؟')) signOut(auth);
  });
}

// ======================================================
// SIDEBAR & TABS
// ======================================================
function setupSidebar() {
  const sidebar = document.getElementById('adminSidebar');
  const backdrop = document.getElementById('sidebarBackdrop');

  function openSidebar() {
    sidebar?.classList.add('show');
    backdrop?.classList.add('show');
    document.body.classList.add('sidebar-open');
  }

  function closeSidebar() {
    sidebar?.classList.remove('show');
    backdrop?.classList.remove('show');
    document.body.classList.remove('sidebar-open');
  }

  document.querySelectorAll('.sidebar-link').forEach(link => {
    link.addEventListener('click', () => {
      const tab = link.dataset.tab;

      // Switch tab
      document.querySelectorAll('.admin-tab').forEach(t => t.classList.remove('active'));
      document.getElementById(`tab-${tab}`)?.classList.add('active');

      // Active state
      document.querySelectorAll('.sidebar-link').forEach(l => l.classList.remove('active'));
      link.classList.add('active');

      // Title
      const title = link.querySelector('span')?.textContent || '';
      document.getElementById('pageTitle').textContent = title;

      // Close sidebar on mobile
      closeSidebar();
    });
  });

  document.getElementById('menuToggle')?.addEventListener('click', () => {
    const isOpen = sidebar?.classList.contains('show');
    if (isOpen) {
      closeSidebar();
    } else {
      openSidebar();
    }
  });

  document.getElementById('sidebarClose')?.addEventListener('click', closeSidebar);

  window.addEventListener('resize', () => {
    if (window.innerWidth > 768) closeSidebar();
  });
}

function setupSidebarBackdrop() {
  const backdrop = document.getElementById('sidebarBackdrop');
  const sidebar = document.getElementById('adminSidebar');
  backdrop?.addEventListener('click', () => {
    sidebar?.classList.remove('show');
    backdrop.classList.remove('show');
    document.body.classList.remove('sidebar-open');
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      sidebar?.classList.remove('show');
      backdrop?.classList.remove('show');
      document.body.classList.remove('sidebar-open');
    }
  });
}

// ======================================================
// RESPONSIVE TABLE LABELS
// Adds header labels to every admin table cell so
// mobile cards remain readable when tables reflow.
// ======================================================
function setupResponsiveTables() {
  const applyLabels = () => {
    document.querySelectorAll('.admin-table').forEach(table => {
      const headers = [...table.querySelectorAll('thead th')].map(th =>
        (th.textContent || '').replace(/\s+/g, ' ').trim()
      );

      table.querySelectorAll('tbody tr').forEach(row => {
        const cells = [...row.children];
        cells.forEach((cell, index) => {
          const colspan = parseInt(cell.getAttribute('colspan') || '0', 10);
          if (colspan > 1) {
            cell.removeAttribute('data-label');
            return;
          }

          const label = headers[index] || '';
          if (label) {
            cell.setAttribute('data-label', label);
          }
        });
      });
    });
  };

  applyLabels();

  const observer = new MutationObserver(() => applyLabels());
  document.querySelectorAll('.admin-table tbody').forEach(tbody => {
    observer.observe(tbody, { childList: true, subtree: true });
  });

  window.addEventListener('resize', applyLabels);
}
// MODALS - إصلاح المشكلة الرئيسية
// ======================================================
function setupModals() {
  // أزرار الإغلاق داخل كل modal
  document.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      const modalId = btn.getAttribute('data-close');
      closeModal(modalId);
    });
  });

  // إغلاق عند الضغط على الخلفية (overlay)
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', e => {
      // فقط إذا تم الضغط على الخلفية وليس المحتوى
      if (e.target === overlay) {
        closeModal(overlay.id);
      }
    });
  });

  // منع إغلاق المودال عند الضغط داخل محتوى المودال
  document.querySelectorAll('.modal').forEach(modal => {
    modal.addEventListener('click', e => {
      e.stopPropagation();
    });
  });

  // إغلاق بزر Escape
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      const openModal = document.querySelector('.modal-overlay.show');
      if (openModal) {
        closeModal(openModal.id);
      }
    }
  });
}

function openModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;

  // Close sidebar first so it never sits above the editor on mobile
  const sidebar = document.getElementById('adminSidebar');
  const backdrop = document.getElementById('sidebarBackdrop');
  sidebar?.classList.remove('show');
  backdrop?.classList.remove('show');
  document.body.classList.remove('sidebar-open');

  // إغلاق أي modal مفتوح سابقاً أولاً
  document.querySelectorAll('.modal-overlay.show').forEach(m => {
    if (m.id !== id) m.classList.remove('show');
  });

  // منع scroll في الخلفية بشكل آمن على iPhone/Safari
  lockPageScroll();

  // فتح المودال
  modal.classList.add('show');

  // Focus على أول input
  setTimeout(() => {
    const firstInput = modal.querySelector('input:not([type="hidden"]):not([type="file"]), select, textarea');
    if (firstInput) firstInput.focus({ preventScroll: true });
  }, 300);
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;

  modal.classList.remove('show');

  // إعادة scroll
  const anyOpen = document.querySelector('.modal-overlay.show');
  if (!anyOpen) {
    unlockPageScroll();
  }
}

// ======================================================
// IMAGE UPLOAD (Supabase)
// ======================================================
function setupImageUpload() {
  const fileInput = document.getElementById('prodImageFile');
  const area = document.getElementById('fileUploadArea');
  const preview = document.getElementById('uploadPreview');
  const placeholder = document.getElementById('uploadPlaceholder');
  const previewImg = document.getElementById('previewImg');
  const removeBtn = document.getElementById('removeImageBtn');

  if (!fileInput) return;

  fileInput.addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return showToast('حجم الصورة يتجاوز 5MB', 'error');
    if (!file.type.startsWith('image/')) return showToast('يرجى اختيار ملف صورة', 'error');

    currentImageFile = file;
    const reader = new FileReader();
    reader.onload = ev => {
      previewImg.src = ev.target.result;
      preview.style.display = 'block';
      placeholder.style.display = 'none';
    };
    reader.readAsDataURL(file);
  });

  // Drag & Drop
  if (area) {
    ['dragenter', 'dragover'].forEach(evt => {
      area.addEventListener(evt, e => { e.preventDefault(); area.classList.add('dragover'); });
    });
    ['dragleave', 'drop'].forEach(evt => {
      area.addEventListener(evt, e => { e.preventDefault(); area.classList.remove('dragover'); });
    });
    area.addEventListener('drop', e => {
      const file = e.dataTransfer?.files[0];
      if (file && file.type.startsWith('image/')) {
        currentImageFile = file;
        const reader = new FileReader();
        reader.onload = ev => {
          previewImg.src = ev.target.result;
          preview.style.display = 'block';
          placeholder.style.display = 'none';
        };
        reader.readAsDataURL(file);
      }
    });
  }

  removeBtn?.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    currentImageFile = null;
    currentImageUrl = '';
    if (fileInput) fileInput.value = '';
    if (preview) preview.style.display = 'none';
    if (placeholder) placeholder.style.display = '';
    const urlInput = document.getElementById('prodImageUrl');
    if (urlInput) urlInput.value = '';
  });

  document.getElementById('prodImageUrl')?.addEventListener('input', e => {
    const url = e.target.value;
    if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
      previewImg.src = url;
      preview.style.display = 'block';
      placeholder.style.display = 'none';
      currentImageFile = null;
      currentImageUrl = url;
    }
  });
}

function resetImageUpload() {
  currentImageFile = null;
  currentImageUrl = '';
  const fi = document.getElementById('prodImageFile');
  if (fi) fi.value = '';
  const prev = document.getElementById('uploadPreview');
  const ph = document.getElementById('uploadPlaceholder');
  if (prev) prev.style.display = 'none';
  if (ph) ph.style.display = '';
  const ui = document.getElementById('prodImageUrl');
  if (ui) ui.value = '';
  const prog = document.getElementById('uploadProgress');
  if (prog) prog.style.display = 'none';
}

// ======================================================
// AUTO TRANSLATION
// ======================================================
function setupAutoTranslation() {
  const pairs = [
    ['prodNameAr', 'prodNameEn', 'ar', 'en'],
    ['prodNameEn', 'prodNameAr', 'en', 'ar'],
    ['prodDescAr', 'prodDescEn', 'ar', 'en'],
    ['prodDescEn', 'prodDescAr', 'en', 'ar'],
    ['catNameAr', 'catNameEn', 'ar', 'en'],
    ['catNameEn', 'catNameAr', 'en', 'ar'],
    ['zoneNameAr', 'zoneNameEn', 'ar', 'en'],
    ['zoneNameEn', 'zoneNameAr', 'en', 'ar'],
    ['promoTitleAr', 'promoTitleEn', 'ar', 'en'],
    ['promoTitleEn', 'promoTitleAr', 'en', 'ar'],
    ['promoBadgeAr', 'promoBadgeEn', 'ar', 'en'],
    ['promoBadgeEn', 'promoBadgeAr', 'en', 'ar'],
    ['promoDescAr', 'promoDescEn', 'ar', 'en'],
    ['promoDescEn', 'promoDescAr', 'en', 'ar'],
    ['promoButtonAr', 'promoButtonEn', 'ar', 'en'],
    ['promoButtonEn', 'promoButtonAr', 'en', 'ar'],
  ];

  const timers = {};

  pairs.forEach(([srcId, targetId, from, to]) => {
    const srcEl = document.getElementById(srcId);
    const targetEl = document.getElementById(targetId);
    if (!srcEl || !targetEl) return;

    srcEl.addEventListener('input', () => {
      clearTimeout(timers[srcId]);
      timers[srcId] = setTimeout(async () => {
        const val = srcEl.value.trim();
        if (!val) return;
        if (!targetEl.value || targetEl.dataset.auto === 'true') {
          const translated = await translateText(val, from, to);
          targetEl.value = translated;
          targetEl.dataset.auto = 'true';
        }
      }, 800);
    });

    targetEl.addEventListener('focus', () => {
      targetEl.dataset.auto = 'false';
    });
  });
}

// ======================================================
// INIT DASHBOARD
// ======================================================
function initDashboard() {
  loadStats();
  loadProducts();
  loadPromotions();
  loadCategories();
  loadOrders();
  loadDeliveryZones();
  loadSettings();
  loadHomeSettings();

  // ربط الأزرار
  document.getElementById('addProductBtn')?.addEventListener('click', openAddProduct);
  document.getElementById('saveProductBtn')?.addEventListener('click', saveProduct);
  document.getElementById('addPromotionBtn')?.addEventListener('click', openAddPromotion);
  document.getElementById('savePromotionBtn')?.addEventListener('click', savePromotion);
  document.getElementById('addCategoryBtn')?.addEventListener('click', openAddCategory);
  document.getElementById('saveCategoryBtn')?.addEventListener('click', saveCategory);
  document.getElementById('addDeliveryZoneBtn')?.addEventListener('click', openAddZone);
  document.getElementById('saveDeliveryZoneBtn')?.addEventListener('click', saveZone);
  document.getElementById('saveHomeSettingsBtn')?.addEventListener('click', saveHomeSettings);
  document.getElementById('saveSettingsBtn')?.addEventListener('click', saveSettings);
  document.getElementById('saveDeliverySettingsBtn')?.addEventListener('click', saveDeliverySettings);
  document.getElementById('orderStatusFilter')?.addEventListener('change', loadOrders);
}

// ======================================================
// STATS
// ======================================================
async function loadStats() {
  try {
    const [pSnap, oSnap, cSnap, promoSnap] = await Promise.all([
      getDocs(collection(db, 'products')),
      getDocs(collection(db, 'orders')),
      getDocs(collection(db, 'categories')),
      getDocs(collection(db, 'promotions'))
    ]);
    document.getElementById('statProducts').textContent = pSnap.size;
    document.getElementById('statOrders').textContent = oSnap.size;
    document.getElementById('statCategories').textContent = cSnap.size;
    const promoEl = document.getElementById('statPromotions');
    if (promoEl) promoEl.textContent = promoSnap.size;

    let rev = 0;
    oSnap.forEach(d => { if (d.data().status !== 'cancelled') rev += (d.data().total || 0); });
    document.getElementById('statRevenue').textContent = `$${rev.toFixed(0)}`;
  } catch (e) { console.error('Stats error:', e); }
}

// ======================================================
// PRODUCTS
// ======================================================
async function loadProducts() {
  try {
    const snap = await getDocs(collection(db, 'products'));
    const tbody = document.getElementById('productsTableBody');

    if (snap.empty) {
      tbody.innerHTML = '<tr><td colspan="8" class="text-center">لا توجد منتجات بعد</td></tr>';
      return;
    }

    let html = '';
    snap.forEach(ds => {
      const p = ds.data();
      html += `
        <tr>
          <td><img src="${p.image || ''}" alt="" onerror="this.src='https://via.placeholder.com/50?text=...'"></td>
          <td>${p.nameAr || p.name || '-'}</td>
          <td>${p.nameEn || '-'}</td>
          <td>${p.categoryAr || p.category || '-'}</td>
          <td><strong>${p.price || 0}$</strong></td>
          <td>${p.stock ?? 0}</td>
          <td>${p.featured ? '<i class="fas fa-star featured-star"></i>' : '<span style="color:var(--gray-300)">—</span>'}</td>
          <td>
            <div class="action-btns">
              <button class="action-btn action-btn-edit" data-id="${ds.id}"><i class="fas fa-edit"></i></button>
              <button class="action-btn action-btn-delete" data-id="${ds.id}"><i class="fas fa-trash"></i></button>
            </div>
          </td>
        </tr>
      `;
    });
    tbody.innerHTML = html;

    // Events
    tbody.querySelectorAll('.action-btn-edit').forEach(b => {
      b.addEventListener('click', () => openEditProduct(b.dataset.id));
    });
    tbody.querySelectorAll('.action-btn-delete').forEach(b => {
      b.addEventListener('click', () => deleteProduct(b.dataset.id));
    });
  } catch (e) { console.error('Load products error:', e); }
}

function openAddProduct() {
  document.getElementById('productModalTitle').innerHTML = '<i class="fas fa-plus-circle"></i> إضافة منتج جديد';
  document.getElementById('productForm').reset();
  document.getElementById('productId').value = '';
  document.getElementById('prodCurrentImage').value = '';
  resetImageUpload();

  ['prodNameEn', 'prodDescEn'].forEach(id => {
    const el = document.getElementById(id);
    if (el) { el.value = ''; el.dataset.auto = 'true'; }
  });

  loadCategoryOptions();
  openModal('productModal');
}

async function openEditProduct(id) {
  try {
    const snap = await getDoc(doc(db, 'products', id));
    if (!snap.exists()) return;
    const p = snap.data();

    document.getElementById('productModalTitle').innerHTML = '<i class="fas fa-edit"></i> تعديل المنتج';
    document.getElementById('productId').value = id;
    document.getElementById('prodNameAr').value = p.nameAr || p.name || '';
    document.getElementById('prodNameEn').value = p.nameEn || '';
    document.getElementById('prodDescAr').value = p.descAr || p.description || '';
    document.getElementById('prodDescEn').value = p.descEn || '';
    document.getElementById('prodPrice').value = p.price || '';
    document.getElementById('prodOldPrice').value = p.oldPrice || '';
    document.getElementById('prodStock').value = p.stock ?? 0;
    document.getElementById('prodFeatured').checked = p.featured || false;
    document.getElementById('prodCurrentImage').value = p.image || '';

    ['prodNameEn', 'prodDescEn'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.dataset.auto = 'false';
    });

    resetImageUpload();
    if (p.image) {
      currentImageUrl = p.image;
      const prev = document.getElementById('previewImg');
      if (prev) prev.src = p.image;
      const uprev = document.getElementById('uploadPreview');
      if (uprev) uprev.style.display = 'block';
      const uph = document.getElementById('uploadPlaceholder');
      if (uph) uph.style.display = 'none';
    }

    await loadCategoryOptions(p.categoryId);
    openModal('productModal');
  } catch (e) { console.error('Edit product error:', e); }
}

async function loadCategoryOptions(selectedId = '') {
  const select = document.getElementById('prodCategory');
  if (!select) return;
  try {
    const snap = await getDocs(collection(db, 'categories'));
    select.innerHTML = '<option value="">— اختر الفئة —</option>';
    snap.forEach(ds => {
      const c = ds.data();
      const sel = ds.id === selectedId ? 'selected' : '';
      select.innerHTML += `<option value="${ds.id}" ${sel}>${c.nameAr || c.name || ''} / ${c.nameEn || ''}</option>`;
    });
  } catch (e) { console.error(e); }
}

async function saveProduct() {
  const btn = document.getElementById('saveProductBtn');
  const id = document.getElementById('productId').value;
  const nameAr = document.getElementById('prodNameAr').value.trim();
  let nameEn = document.getElementById('prodNameEn').value.trim();
  const descAr = document.getElementById('prodDescAr').value.trim();
  let descEn = document.getElementById('prodDescEn').value.trim();
  const categoryId = document.getElementById('prodCategory').value;
  const price = parseFloat(document.getElementById('prodPrice').value) || 0;
  const oldPrice = parseFloat(document.getElementById('prodOldPrice').value) || null;
  const stock = parseInt(document.getElementById('prodStock').value) || 0;
  const featured = document.getElementById('prodFeatured').checked;
  const externalUrl = document.getElementById('prodImageUrl').value.trim();
  const currentImg = document.getElementById('prodCurrentImage').value;

  if (!nameAr || !categoryId || !price) {
    return showToast('يرجى ملء الاسم والفئة والسعر', 'error');
  }

  btn.disabled = true;
  btn.innerHTML = '<div class="spinner spinner-sm"></div> جارٍ الحفظ...';

  try {
    if (!nameEn) nameEn = await translateText(nameAr, 'ar', 'en');
    if (!descEn && descAr) descEn = await translateText(descAr, 'ar', 'en');

    let imageUrl = currentImg || currentImageUrl;

    if (currentImageFile) {
      const prog = document.getElementById('uploadProgress');
      const status = document.getElementById('uploadStatus');
      const fill = document.getElementById('progressFill');
      if (prog) prog.style.display = 'block';
      if (status) status.textContent = 'جارٍ رفع الصورة...';
      if (fill) fill.style.width = '40%';

      imageUrl = await uploadImage(currentImageFile, 'products');

      if (fill) fill.style.width = '100%';
      if (status) status.textContent = '✅ تم الرفع';

      if (currentImg && currentImg.includes('supabase') && currentImg !== imageUrl) {
        await deleteImage(currentImg);
      }
    } else if (externalUrl) {
      imageUrl = externalUrl;
    }

    if (!imageUrl) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-save"></i> <span>حفظ المنتج</span>';
      return showToast('يرجى إضافة صورة', 'error');
    }

    let categoryAr = '', categoryEn = '';
    try {
      const catSnap = await getDoc(doc(db, 'categories', categoryId));
      if (catSnap.exists()) {
        categoryAr = catSnap.data().nameAr || catSnap.data().name || '';
        categoryEn = catSnap.data().nameEn || '';
      }
    } catch (e) {}

    const data = {
      nameAr, nameEn, descAr, descEn,
      categoryId, categoryAr, categoryEn,
      price, oldPrice, stock, featured,
      image: imageUrl,
      updatedAt: serverTimestamp()
    };

    if (id) {
      await updateDoc(doc(db, 'products', id), data);
      showToast('تم تحديث المنتج ✅', 'success');
    } else {
      data.createdAt = serverTimestamp();
      await addDoc(collection(db, 'products'), data);
      showToast('تم إضافة المنتج ✅', 'success');
    }

    closeModal('productModal');
    loadProducts();
    loadStats();
  } catch (error) {
    console.error('Save error:', error);
    showToast('خطأ: ' + error.message, 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-save"></i> <span>حفظ المنتج</span>';
    setTimeout(() => {
      const prog = document.getElementById('uploadProgress');
      if (prog) prog.style.display = 'none';
    }, 2000);
  }
}

async function deleteProduct(id) {
  if (!confirm('حذف هذا المنتج نهائياً؟')) return;
  try {
    const snap = await getDoc(doc(db, 'products', id));
    if (snap.exists() && snap.data().image) await deleteImage(snap.data().image);
    await deleteDoc(doc(db, 'products', id));
    showToast('تم الحذف', 'success');
    loadProducts();
    loadStats();
  } catch (e) { console.error(e); showToast('خطأ في الحذف', 'error'); }
}


// ======================================================
// PROMOTIONS
// ======================================================
async function loadPromotions() {
  try {
    const snap = await getDocs(collection(db, 'promotions'));
    const tbody = document.getElementById('promotionsTableBody');
    if (!tbody) return;

    if (snap.empty) {
      tbody.innerHTML = '<tr><td colspan="7" class="text-center">لا توجد عروضات بعد</td></tr>';
      return;
    }

    let items = [];
    snap.forEach(ds => items.push({ id: ds.id, ...ds.data() }));
    items.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || ((b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)));

    tbody.innerHTML = items.map(p => {
      const image = p.image || '';
      const title = p.titleAr || p.title || '-';
      const badge = p.badgeAr || p.badge || '-';
      const active = p.active !== false;
      const link = p.link || '-';
      return `
        <tr>
          <td>
            <div class="promo-thumb">
              ${image ? `<img src="${image}" alt="">` : '<span class="promo-thumb-placeholder"><i class="fas fa-fire"></i></span>'}
            </div>
          </td>
          <td>
            <strong>${title}</strong>
            <div class="table-muted">${p.descAr || p.descriptionAr || ''}</div>
          </td>
          <td>${badge}</td>
          <td>${active ? '<span class="status-badge status-success">نشط</span>' : '<span class="status-badge status-danger">معطل</span>'}</td>
          <td>${p.order ?? 0}</td>
          <td class="table-link">${link}</td>
          <td>
            <div class="action-btns">
              <button class="action-btn action-btn-edit" data-id="${ds.id}"><i class="fas fa-edit"></i></button>
              <button class="action-btn action-btn-delete" data-id="${ds.id}"><i class="fas fa-trash"></i></button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('.action-btn-edit').forEach(b => b.addEventListener('click', () => openEditPromotion(b.dataset.id)));
    tbody.querySelectorAll('.action-btn-delete').forEach(b => b.addEventListener('click', () => deletePromotion(b.dataset.id)));
  } catch (e) {
    console.error('Load promotions error:', e);
  }
}

function openAddPromotion() {
  document.getElementById('promotionModalTitle').innerHTML = '<i class="fas fa-fire"></i> إضافة عرض جديد';
  document.getElementById('promotionForm').reset();
  document.getElementById('promotionId').value = '';
  document.getElementById('promoActive').checked = true;
  openModal('promotionModal');
}

async function openEditPromotion(id) {
  try {
    const snap = await getDoc(doc(db, 'promotions', id));
    if (!snap.exists()) return;
    const p = snap.data();
    document.getElementById('promotionModalTitle').innerHTML = '<i class="fas fa-edit"></i> تعديل العرض';
    document.getElementById('promotionId').value = id;
    document.getElementById('promoTitleAr').value = p.titleAr || p.title || '';
    document.getElementById('promoTitleEn').value = p.titleEn || '';
    document.getElementById('promoBadgeAr').value = p.badgeAr || p.badge || '';
    document.getElementById('promoBadgeEn').value = p.badgeEn || '';
    document.getElementById('promoDescAr').value = p.descAr || p.descriptionAr || '';
    document.getElementById('promoDescEn').value = p.descEn || p.descriptionEn || '';
    document.getElementById('promoButtonAr').value = p.buttonAr || p.buttonTextAr || 'تسوق الآن';
    document.getElementById('promoButtonEn').value = p.buttonEn || p.buttonTextEn || '';
    document.getElementById('promoLink').value = p.link || '';
    document.getElementById('promoOrder').value = p.order ?? 0;
    document.getElementById('promoImageUrl').value = p.image || '';
    document.getElementById('promoActive').checked = p.active !== false;
    ['promoTitleEn','promoBadgeEn','promoDescEn','promoButtonEn'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.dataset.auto = 'false';
    });
    openModal('promotionModal');
  } catch (e) {
    console.error('Edit promotion error:', e);
  }
}

async function savePromotion() {
  const btn = document.getElementById('savePromotionBtn');
  const id = document.getElementById('promotionId').value;
  const titleAr = document.getElementById('promoTitleAr').value.trim();
  let titleEn = document.getElementById('promoTitleEn').value.trim();
  const badgeAr = document.getElementById('promoBadgeAr').value.trim();
  let badgeEn = document.getElementById('promoBadgeEn').value.trim();
  const descAr = document.getElementById('promoDescAr').value.trim();
  let descEn = document.getElementById('promoDescEn').value.trim();
  const buttonAr = document.getElementById('promoButtonAr').value.trim() || 'تسوق الآن';
  let buttonEn = document.getElementById('promoButtonEn').value.trim();
  const link = document.getElementById('promoLink').value.trim() || '/products.html';
  const image = document.getElementById('promoImageUrl').value.trim();
  const order = parseInt(document.getElementById('promoOrder').value) || 0;
  const active = document.getElementById('promoActive').checked;

  if (!titleAr) return showToast('يرجى إدخال عنوان العرض', 'error');

  btn.disabled = true;
  btn.innerHTML = '<div class="spinner spinner-sm"></div> جارٍ الحفظ...';

  try {
    if (!titleEn) titleEn = await translateText(titleAr, 'ar', 'en');
    if (!badgeEn && badgeAr) badgeEn = await translateText(badgeAr, 'ar', 'en');
    if (!descEn && descAr) descEn = await translateText(descAr, 'ar', 'en');
    if (!buttonEn && buttonAr) buttonEn = await translateText(buttonAr, 'ar', 'en');

    const data = {
      titleAr, titleEn,
      badgeAr, badgeEn,
      descAr, descEn,
      buttonAr, buttonEn,
      link,
      image,
      order,
      active,
      updatedAt: serverTimestamp()
    };

    if (id) {
      await updateDoc(doc(db, 'promotions', id), data);
      showToast('تم تحديث العرض ✅', 'success');
    } else {
      data.createdAt = serverTimestamp();
      await addDoc(collection(db, 'promotions'), data);
      showToast('تم إضافة العرض ✅', 'success');
    }

    closeModal('promotionModal');
    loadPromotions();
    loadStats();
  } catch (e) {
    console.error('Save promotion error:', e);
    showToast('خطأ: ' + e.message, 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-save"></i> <span>حفظ العرض</span>';
  }
}

async function deletePromotion(id) {
  if (!confirm('حذف هذا العرض نهائياً؟')) return;
  try {
    await deleteDoc(doc(db, 'promotions', id));
    showToast('تم الحذف', 'success');
    loadPromotions();
    loadStats();
  } catch (e) {
    console.error(e);
    showToast('خطأ في الحذف', 'error');
  }
}

// ======================================================
// CATEGORIES
// ======================================================
async function loadCategories() {
  try {
    const [catSnap, prodSnap] = await Promise.all([
      getDocs(collection(db, 'categories')),
      getDocs(collection(db, 'products'))
    ]);

    const counts = {};
    prodSnap.forEach(d => { const cid = d.data().categoryId; if (cid) counts[cid] = (counts[cid] || 0) + 1; });

    const tbody = document.getElementById('categoriesTableBody');
    if (catSnap.empty) {
      tbody.innerHTML = '<tr><td colspan="5" class="text-center">لا توجد فئات بعد</td></tr>';
      return;
    }

    let html = '';
    catSnap.forEach(ds => {
      const c = ds.data();
      html += `
        <tr>
          <td>${c.nameAr || c.name || '-'}</td>
          <td>${c.nameEn || '-'}</td>
          <td><i class="${c.icon || 'fas fa-tag'}" style="color:var(--primary);margin-inline-end:6px"></i>${c.icon || '-'}</td>
          <td>${counts[ds.id] || 0}</td>
          <td>
            <div class="action-btns">
              <button class="action-btn action-btn-edit" data-id="${ds.id}"><i class="fas fa-edit"></i></button>
              <button class="action-btn action-btn-delete" data-id="${ds.id}"><i class="fas fa-trash"></i></button>
            </div>
          </td>
        </tr>
      `;
    });
    tbody.innerHTML = html;

    tbody.querySelectorAll('.action-btn-edit').forEach(b => b.addEventListener('click', () => openEditCategory(b.dataset.id)));
    tbody.querySelectorAll('.action-btn-delete').forEach(b => b.addEventListener('click', () => deleteCategory(b.dataset.id)));
  } catch (e) { console.error(e); }
}

function openAddCategory() {
  document.getElementById('categoryModalTitle').innerHTML = '<i class="fas fa-plus-circle"></i> إضافة فئة جديدة';
  document.getElementById('categoryForm').reset();
  document.getElementById('categoryId').value = '';
  const en = document.getElementById('catNameEn');
  if (en) { en.value = ''; en.dataset.auto = 'true'; }
  openModal('categoryModal');
}

async function openEditCategory(id) {
  try {
    const snap = await getDoc(doc(db, 'categories', id));
    if (!snap.exists()) return;
    const c = snap.data();
    document.getElementById('categoryModalTitle').innerHTML = '<i class="fas fa-edit"></i> تعديل الفئة';
    document.getElementById('categoryId').value = id;
    document.getElementById('catNameAr').value = c.nameAr || c.name || '';
    document.getElementById('catNameEn').value = c.nameEn || '';
    document.getElementById('catNameEn').dataset.auto = 'false';
    document.getElementById('catIcon').value = c.icon || '';
    openModal('categoryModal');
  } catch (e) { console.error(e); }
}

async function saveCategory() {
  const id = document.getElementById('categoryId').value;
  const nameAr = document.getElementById('catNameAr').value.trim();
  let nameEn = document.getElementById('catNameEn').value.trim();
  const icon = document.getElementById('catIcon').value.trim();

  if (!nameAr) return showToast('يرجى إدخال اسم الفئة', 'error');
  if (!nameEn) nameEn = await translateText(nameAr, 'ar', 'en');

  const data = { nameAr, nameEn, icon: icon || 'fas fa-tag', updatedAt: serverTimestamp() };

  try {
    if (id) {
      await updateDoc(doc(db, 'categories', id), data);
      showToast('تم تحديث الفئة ✅', 'success');
    } else {
      data.createdAt = serverTimestamp();
      await addDoc(collection(db, 'categories'), data);
      showToast('تم إضافة الفئة ✅', 'success');
    }
    closeModal('categoryModal');
    loadCategories();
    loadStats();
  } catch (e) { console.error(e); showToast('حدث خطأ', 'error'); }
}

async function deleteCategory(id) {
  if (!confirm('حذف هذه الفئة؟')) return;
  try {
    await deleteDoc(doc(db, 'categories', id));
    showToast('تم الحذف', 'success');
    loadCategories();
    loadStats();
  } catch (e) { showToast('خطأ', 'error'); }
}

// ======================================================
// ORDERS
// ======================================================
async function loadOrders() {
  try {
    const snap = await getDocs(collection(db, 'orders'));
    const tbody = document.getElementById('ordersTableBody');
    const recentBody = document.getElementById('recentOrdersBody');
    const filterVal = document.getElementById('orderStatusFilter')?.value || 'all';

    let orders = [];
    snap.forEach(ds => orders.push({ id: ds.id, ...ds.data() }));
    orders.sort((a, b) => ((b.createdAt?.toDate?.() || new Date(0)) - (a.createdAt?.toDate?.() || new Date(0))));

    let filtered = filterVal === 'all' ? orders : orders.filter(o => o.status === filterVal);

    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="11" class="text-center">لا توجد طلبات</td></tr>';
    } else {
      tbody.innerHTML = filtered.map((o, i) => {
        const date = o.createdAt?.toDate?.()?.toLocaleDateString('ar') || '-';
        const items = (o.items || []).map(it => `${it.nameAr || it.nameEn || ''} ×${it.qty}`).join('، ');
        return `<tr>
          <td>${i + 1}</td>
          <td><strong>${o.customerName || '-'}</strong></td>
          <td>${o.customerPhone || '-'}</td>
          <td>${o.city || '-'}</td>
          <td style="max-width:160px;white-space:normal;font-size:.8rem">${items || '-'}</td>
          <td>${o.subtotal || 0}$</td>
          <td>${o.deliveryFee || 0}$</td>
          <td><strong>${o.total || 0}$</strong></td>
          <td><span class="status-badge status-${o.status || 'pending'}">${statusText(o.status)}</span></td>
          <td style="font-size:.8rem">${date}</td>
          <td>
            <div class="action-btns">
              <button class="action-btn action-btn-view" data-oid="${o.id}"><i class="fas fa-eye"></i></button>
              <select class="status-select" data-oid="${o.id}">
                <option value="pending" ${o.status === 'pending' ? 'selected' : ''}>انتظار</option>
                <option value="processing" ${o.status === 'processing' ? 'selected' : ''}>تجهيز</option>
                <option value="delivered" ${o.status === 'delivered' ? 'selected' : ''}>تم التوصيل</option>
                <option value="cancelled" ${o.status === 'cancelled' ? 'selected' : ''}>ملغي</option>
              </select>
            </div>
          </td>
        </tr>`;
      }).join('');

      tbody.querySelectorAll('.status-select').forEach(sel => {
        sel.addEventListener('change', async () => {
          try {
            await updateDoc(doc(db, 'orders', sel.dataset.oid), { status: sel.value, updatedAt: serverTimestamp() });
            showToast('تم تحديث الحالة', 'success');
            loadOrders(); loadStats();
          } catch (e) { showToast('خطأ', 'error'); }
        });
      });

      tbody.querySelectorAll('.action-btn-view').forEach(btn => {
        btn.addEventListener('click', () => viewOrder(btn.dataset.oid, orders));
      });
    }

    // Recent orders
    if (orders.length === 0) {
      recentBody.innerHTML = '<tr><td colspan="6" class="text-center">لا توجد طلبات</td></tr>';
    } else {
      recentBody.innerHTML = orders.slice(0, 5).map((o, i) => {
        const date = o.createdAt?.toDate?.()?.toLocaleDateString('ar') || '-';
        return `<tr>
          <td>${i + 1}</td><td>${o.customerName || '-'}</td><td>${o.city || '-'}</td>
          <td><strong>${o.total || 0}$</strong></td>
          <td><span class="status-badge status-${o.status || 'pending'}">${statusText(o.status)}</span></td>
          <td style="font-size:.85rem">${date}</td>
        </tr>`;
      }).join('');
    }
  } catch (e) { console.error(e); }
}

function viewOrder(id, orders) {
  const o = orders.find(x => x.id === id);
  if (!o) return;
  const date = o.createdAt?.toDate?.()?.toLocaleString('ar') || '-';
  document.getElementById('orderDetailBody').innerHTML = `
    <div class="order-detail-grid">
      <div class="order-detail-section">
        <h4><i class="fas fa-user"></i> العميل</h4>
        <div class="order-detail-row"><span>الاسم:</span><strong>${o.customerName || '-'}</strong></div>
        <div class="order-detail-row"><span>الهاتف:</span><strong>${o.customerPhone || '-'}</strong></div>
        <div class="order-detail-row"><span>المدينة:</span><strong>${o.city || '-'}</strong></div>
        <div class="order-detail-row"><span>العنوان:</span><strong>${o.address || '-'}</strong></div>
        ${o.notes ? `<div class="order-detail-row"><span>ملاحظات:</span><strong>${o.notes}</strong></div>` : ''}
      </div>
      <div class="order-detail-section">
        <h4><i class="fas fa-box"></i> المنتجات</h4>
        ${(o.items || []).map(it => `
          <div class="order-product-item">
            <img src="${it.image || ''}" alt="" onerror="this.src='https://via.placeholder.com/50'">
            <div style="flex:1"><div style="font-weight:600">${it.nameAr || it.nameEn || ''}</div>
            <div style="font-size:.82rem;color:var(--gray-500)">${it.price}$ × ${it.qty}</div></div>
            <strong>${(it.price * it.qty).toFixed(0)}$</strong>
          </div>`).join('')}
      </div>
      <div class="order-detail-section">
        <h4><i class="fas fa-calculator"></i> الحساب</h4>
        <div class="order-detail-row"><span>المجموع:</span><strong>${o.subtotal || 0}$</strong></div>
        <div class="order-detail-row"><span>التوصيل:</span><strong>${o.deliveryFee || 0}$</strong></div>
        <div class="order-detail-row" style="font-size:1.05rem;color:var(--primary)"><span>الإجمالي:</span><strong>${o.total || 0}$</strong></div>
      </div>
      <div class="order-detail-section">
        <h4><i class="fas fa-info-circle"></i> الحالة</h4>
        <div class="order-detail-row"><span>الحالة:</span><span class="status-badge status-${o.status || 'pending'}">${statusText(o.status)}</span></div>
        <div class="order-detail-row"><span>التاريخ:</span><strong>${date}</strong></div>
      </div>
    </div>`;
  openModal('orderDetailModal');
}

function statusText(s) {
  return { pending: 'قيد الانتظار', processing: 'جارٍ التجهيز', delivered: 'تم التوصيل', cancelled: 'ملغي' }[s] || s || 'قيد الانتظار';
}

// ======================================================
// DELIVERY ZONES
// ======================================================
async function loadDeliveryZones() {
  try {
    const snap = await getDocs(collection(db, 'deliveryZones'));
    const tbody = document.getElementById('deliveryZonesBody');
    const summary = document.getElementById('deliverySummary');

    if (snap.empty) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-center">لا توجد مناطق بعد</td></tr>';
      if (summary) summary.innerHTML = '';
      return;
    }

    let zones = [];
    snap.forEach(ds => zones.push({ id: ds.id, ...ds.data() }));

    const active = zones.filter(z => z.active !== false).length;
    const avg = (zones.reduce((s, z) => s + (z.price || 0), 0) / zones.length).toFixed(1);
    if (summary) summary.innerHTML = `
      <div class="delivery-stat"><i class="fas fa-map-marker-alt" style="color:var(--primary)"></i><div><div class="d-label">إجمالي المناطق</div><div class="d-value">${zones.length}</div></div></div>
      <div class="delivery-stat"><i class="fas fa-check-circle" style="color:var(--success)"></i><div><div class="d-label">نشطة</div><div class="d-value">${active}</div></div></div>
      <div class="delivery-stat"><i class="fas fa-dollar-sign" style="color:var(--warning)"></i><div><div class="d-label">متوسط السعر</div><div class="d-value">${avg}$</div></div></div>
    `;

    let html = '';
    zones.forEach(z => {
      const act = z.active !== false;
      html += `<tr>
        <td>${z.nameAr || z.name || '-'}</td><td>${z.nameEn || '-'}</td>
        <td><strong>${z.price || 0}$</strong></td><td>${z.duration || '-'}</td>
        <td><span class="status-badge ${act ? 'status-active' : 'status-inactive'}">${act ? 'نشطة' : 'متوقفة'}</span></td>
        <td><div class="action-btns">
          <button class="action-btn action-btn-edit" data-zid="${z.id}"><i class="fas fa-edit"></i></button>
          <button class="action-btn action-btn-delete" data-zid="${z.id}"><i class="fas fa-trash"></i></button>
        </div></td>
      </tr>`;
    });
    tbody.innerHTML = html;

    tbody.querySelectorAll('.action-btn-edit').forEach(b => b.addEventListener('click', () => openEditZone(b.dataset.zid)));
    tbody.querySelectorAll('.action-btn-delete').forEach(b => b.addEventListener('click', () => deleteZone(b.dataset.zid)));
  } catch (e) { console.error(e); }
}

function openAddZone() {
  document.getElementById('deliveryModalTitle').innerHTML = '<i class="fas fa-plus-circle"></i> إضافة منطقة';
  document.getElementById('deliveryForm').reset();
  document.getElementById('deliveryZoneId').value = '';
  document.getElementById('zoneActive').checked = true;
  const en = document.getElementById('zoneNameEn');
  if (en) { en.value = ''; en.dataset.auto = 'true'; }
  openModal('deliveryModal');
}

async function openEditZone(id) {
  try {
    const snap = await getDoc(doc(db, 'deliveryZones', id));
    if (!snap.exists()) return;
    const z = snap.data();
    document.getElementById('deliveryModalTitle').innerHTML = '<i class="fas fa-edit"></i> تعديل المنطقة';
    document.getElementById('deliveryZoneId').value = id;
    document.getElementById('zoneNameAr').value = z.nameAr || z.name || '';
    document.getElementById('zoneNameEn').value = z.nameEn || '';
    document.getElementById('zoneNameEn').dataset.auto = 'false';
    document.getElementById('zonePrice').value = z.price || 0;
    document.getElementById('zoneDuration').value = z.duration || '';
    document.getElementById('zoneActive').checked = z.active !== false;
    openModal('deliveryModal');
  } catch (e) { console.error(e); }
}

async function saveZone() {
  const id = document.getElementById('deliveryZoneId').value;
  const nameAr = document.getElementById('zoneNameAr').value.trim();
  let nameEn = document.getElementById('zoneNameEn').value.trim();
  const price = parseFloat(document.getElementById('zonePrice').value) || 0;
  const duration = document.getElementById('zoneDuration').value.trim();
  const active = document.getElementById('zoneActive').checked;

  if (!nameAr) return showToast('يرجى إدخال اسم المنطقة', 'error');
  if (!nameEn) nameEn = await translateText(nameAr, 'ar', 'en');

  const data = { nameAr, nameEn, price, duration: duration || '1-3 أيام', active, updatedAt: serverTimestamp() };

  try {
    if (id) {
      await updateDoc(doc(db, 'deliveryZones', id), data);
      showToast('تم التحديث ✅', 'success');
    } else {
      data.createdAt = serverTimestamp();
      await addDoc(collection(db, 'deliveryZones'), data);
      showToast('تم الإضافة ✅', 'success');
    }
    closeModal('deliveryModal');
    loadDeliveryZones();
  } catch (e) { showToast('خطأ', 'error'); }
}

async function deleteZone(id) {
  if (!confirm('حذف هذه المنطقة؟')) return;
  try {
    await deleteDoc(doc(db, 'deliveryZones', id));
    showToast('تم الحذف', 'success');
    loadDeliveryZones();
  } catch (e) { showToast('خطأ', 'error'); }
}


// ======================================================
// HOME CONTENT SETTINGS
// ======================================================
async function loadHomeSettings() {
  try {
    const snap = await getDoc(doc(db, 'settings', 'homepage'));
    if (!snap.exists()) return;

    const s = snap.data();
    const setValue = (id, value) => {
      const el = document.getElementById(id);
      if (el) el.value = value || '';
    };

    setValue('homeHeroKickerAr', s.heroKickerAr);
    setValue('homeHeroKickerEn', s.heroKickerEn);
    setValue('homeHeroTitleAr', s.heroTitleAr);
    setValue('homeHeroTitleEn', s.heroTitleEn);
    setValue('homeHeroAccentAr', s.heroAccentAr);
    setValue('homeHeroAccentEn', s.heroAccentEn);
    setValue('homeHeroSubtitleAr', s.heroSubtitleAr);
    setValue('homeHeroSubtitleEn', s.heroSubtitleEn);
    setValue('homeHeroBtn1Ar', s.heroBtn1Ar);
    setValue('homeHeroBtn1En', s.heroBtn1En);
    setValue('homeHeroBtn2Ar', s.heroBtn2Ar);
    setValue('homeHeroBtn2En', s.heroBtn2En);

    setValue('homePromosTitleAr', s.promosTitleAr);
    setValue('homePromosTitleEn', s.promosTitleEn);
    setValue('homePromosSubtitleAr', s.promosSubtitleAr);
    setValue('homePromosSubtitleEn', s.promosSubtitleEn);

    setValue('homeCategoriesTitleAr', s.categoriesTitleAr);
    setValue('homeCategoriesTitleEn', s.categoriesTitleEn);
    setValue('homeCategoriesSubtitleAr', s.categoriesSubtitleAr);
    setValue('homeCategoriesSubtitleEn', s.categoriesSubtitleEn);

    setValue('homeFeaturedTitleAr', s.featuredTitleAr);
    setValue('homeFeaturedTitleEn', s.featuredTitleEn);
    setValue('homeFeaturedSubtitleAr', s.featuredSubtitleAr);
    setValue('homeFeaturedSubtitleEn', s.featuredSubtitleEn);
  } catch (e) { console.error(e); }
}

async function saveHomeSettings() {
  try {
    await setDoc(doc(db, 'settings', 'homepage'), {
      heroKickerAr: document.getElementById('homeHeroKickerAr').value.trim(),
      heroKickerEn: document.getElementById('homeHeroKickerEn').value.trim(),
      heroTitleAr: document.getElementById('homeHeroTitleAr').value.trim(),
      heroTitleEn: document.getElementById('homeHeroTitleEn').value.trim(),
      heroAccentAr: document.getElementById('homeHeroAccentAr').value.trim(),
      heroAccentEn: document.getElementById('homeHeroAccentEn').value.trim(),
      heroSubtitleAr: document.getElementById('homeHeroSubtitleAr').value.trim(),
      heroSubtitleEn: document.getElementById('homeHeroSubtitleEn').value.trim(),
      heroBtn1Ar: document.getElementById('homeHeroBtn1Ar').value.trim(),
      heroBtn1En: document.getElementById('homeHeroBtn1En').value.trim(),
      heroBtn2Ar: document.getElementById('homeHeroBtn2Ar').value.trim(),
      heroBtn2En: document.getElementById('homeHeroBtn2En').value.trim(),
      promosTitleAr: document.getElementById('homePromosTitleAr').value.trim(),
      promosTitleEn: document.getElementById('homePromosTitleEn').value.trim(),
      promosSubtitleAr: document.getElementById('homePromosSubtitleAr').value.trim(),
      promosSubtitleEn: document.getElementById('homePromosSubtitleEn').value.trim(),
      categoriesTitleAr: document.getElementById('homeCategoriesTitleAr').value.trim(),
      categoriesTitleEn: document.getElementById('homeCategoriesTitleEn').value.trim(),
      categoriesSubtitleAr: document.getElementById('homeCategoriesSubtitleAr').value.trim(),
      categoriesSubtitleEn: document.getElementById('homeCategoriesSubtitleEn').value.trim(),
      featuredTitleAr: document.getElementById('homeFeaturedTitleAr').value.trim(),
      featuredTitleEn: document.getElementById('homeFeaturedTitleEn').value.trim(),
      featuredSubtitleAr: document.getElementById('homeFeaturedSubtitleAr').value.trim(),
      featuredSubtitleEn: document.getElementById('homeFeaturedSubtitleEn').value.trim(),
      updatedAt: serverTimestamp()
    }, { merge: true });
    showToast('تم حفظ محتوى الواجهة ✅', 'success');
  } catch (e) { showToast('خطأ', 'error'); }
}

// ======================================================
// SETTINGS
// ======================================================
async function loadSettings() {
  try {
    const [genSnap, delSnap] = await Promise.all([
      getDoc(doc(db, 'settings', 'general')),
      getDoc(doc(db, 'settings', 'delivery'))
    ]);
    if (genSnap.exists()) {
      const s = genSnap.data();
      document.getElementById('storeNameAr').value = s.storeNameAr || 'تك ستور';
      document.getElementById('storeNameEn').value = s.storeNameEn || 'TechStore';
      document.getElementById('whatsappNumber').value = s.whatsappNumber || '';
      document.getElementById('currency').value = s.currency || '$';
    }
    if (delSnap.exists()) {
      document.getElementById('enableDelivery').checked = delSnap.data().enabled !== false;
      document.getElementById('freeDeliveryMin').value = delSnap.data().freeDeliveryMin || 0;
    }
  } catch (e) { console.error(e); }
}

async function saveSettings() {
  try {
    await setDoc(doc(db, 'settings', 'general'), {
      storeNameAr: document.getElementById('storeNameAr').value.trim(),
      storeNameEn: document.getElementById('storeNameEn').value.trim(),
      whatsappNumber: document.getElementById('whatsappNumber').value.trim(),
      currency: document.getElementById('currency').value.trim(),
      updatedAt: serverTimestamp()
    }, { merge: true });
    showToast('تم حفظ الإعدادات ✅', 'success');
  } catch (e) { showToast('خطأ', 'error'); }
}

async function saveDeliverySettings() {
  try {
    await setDoc(doc(db, 'settings', 'delivery'), {
      enabled: document.getElementById('enableDelivery').checked,
      freeDeliveryMin: parseFloat(document.getElementById('freeDeliveryMin').value) || 0,
      updatedAt: serverTimestamp()
    }, { merge: true });
    showToast('تم الحفظ ✅', 'success');
  } catch (e) { showToast('خطأ', 'error'); }
}

// ======================================================
// TOAST
// ======================================================
function showToast(msg, type = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  const icons = { success: 'fa-check-circle', error: 'fa-times-circle', warning: 'fa-exclamation-triangle', info: 'fa-info-circle' };
  toast.innerHTML = `<i class="fas ${icons[type] || icons.info}"></i> ${msg}`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(-16px)';
    toast.style.transition = 'all 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}
