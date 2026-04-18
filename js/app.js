// ============================================
// js/app.js - الصفحة الرئيسية
// ============================================
import { db, collection, getDocs } from './firebase-config.js';
import { getCurrentLang, toggleLang, applyLang, t } from './translate.js';

document.addEventListener('DOMContentLoaded', () => {
  applyLang();
  setupLangToggle();
  loadFeaturedProducts();
  loadHomeCategories();
  loadPromotions();
  loadHomeSettings();
  updateCartCount();
});

function setupLangToggle() {
  document.getElementById('langToggle')?.addEventListener('click', () => {
    toggleLang();
    loadFeaturedProducts();
    loadHomeCategories();
    loadPromotions();
  });
}

async function loadFeaturedProducts() {
  const container = document.getElementById('featuredProducts');
  if (!container) return;

  const lang = getCurrentLang();

  try {
    const snap = await getDocs(collection(db, 'products'));
    let products = [];
    snap.forEach(d => products.push({ id: d.id, ...d.data() }));

    products.sort((a, b) => {
      const featuredDiff = (b.featured ? 1 : 0) - (a.featured ? 1 : 0);
      if (featuredDiff !== 0) return featuredDiff;
      return (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0);
    });

    products = products.slice(0, 8);

    const countEl = document.getElementById('productCount');
    if (countEl) countEl.textContent = snap.size;

    if (products.length === 0) {
      container.innerHTML = `<div class="empty-state"><i class="fas fa-box-open"></i><p>${t('no_products')}</p></div>`;
      return;
    }

    container.innerHTML = products.map(p => productCard(p, lang)).join('');
  } catch (err) {
    console.error('Error:', err);
    container.innerHTML = `<div class="empty-state"><i class="fas fa-exclamation-circle"></i><p>حدث خطأ في تحميل المنتجات</p></div>`;
  }
}

async function loadHomeCategories() {
  const container = document.getElementById('homeCategories');
  const counter = document.getElementById('categoryCount');
  if (!container && !counter) return;

  const lang = getCurrentLang();
  try {
    const snap = await getDocs(collection(db, 'categories'));
    const categories = [];
    snap.forEach(d => categories.push({ id: d.id, ...d.data() }));

    if (counter) counter.textContent = categories.length;
    if (!container) return;

    if (!categories.length) {
      container.innerHTML = `
        <div class="mini-card mini-card-soft">
          <i class="fas fa-tags"></i>
          <div>
            <strong>${t('all_products')}</strong>
            <span>${t('featured')}</span>
          </div>
        </div>`;
      return;
    }

    container.innerHTML = categories.slice(0, 6).map(cat => {
      const name = (lang === 'en' && cat.nameEn) ? cat.nameEn : (cat.nameAr || cat.name || '');
      const icon = cat.icon || 'fas fa-layer-group';
      return `
        <a class="mini-card" href="/products.html">
          <i class="${icon}"></i>
          <div>
            <strong>${name}</strong>
            <span>${t('products')}</span>
          </div>
        </a>`;
    }).join('');
  } catch (err) {
    console.error('Categories error:', err);
  }
}


async function loadPromotions() {
  const container = document.getElementById('homePromotions');
  if (!container) return;

  const lang = getCurrentLang();
  try {
    const snap = await getDocs(collection(db, 'promotions'));
    let promos = [];
    snap.forEach(d => promos.push({ id: d.id, ...d.data() }));

    promos = promos.filter(p => p.active !== false);
    promos.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || ((b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)));

    if (!promos.length) {
      container.innerHTML = defaultPromotions();
      return;
    }

    const top = promos.slice(0, 3);
    container.innerHTML = top.map((p, idx) => promotionCard(p, lang, idx)).join('');
  } catch (err) {
    console.error('Promotions error:', err);
    container.innerHTML = defaultPromotions();
  }
}

function promotionCard(p, lang, idx = 0) {
  const title = (lang === 'en' && p.titleEn) ? p.titleEn : (p.titleAr || p.title || '');
  const badge = (lang === 'en' && p.badgeEn) ? p.badgeEn : (p.badgeAr || p.badge || '');
  const desc = (lang === 'en' && p.descEn) ? p.descEn : (p.descAr || p.descriptionAr || '');
  const btn = (lang === 'en' && p.buttonEn) ? p.buttonEn : (p.buttonAr || 'تسوق الآن');
  const image = p.image || '';
  const link = p.link || '/products.html';

  const classes = idx === 0 ? 'promo-card promo-card-large promo-card-dark promo-card-dynamic' : 'promo-card promo-card-light promo-card-dynamic';
  const style = image ? ` style="background-image: linear-gradient(135deg, rgba(15,23,42,.82), rgba(15,23,42,.45)), url('${image}'); background-size: cover; background-position: center;"` : '';

  return `
    <article class="${classes}"${style}>
      <div class="promo-tag">${badge || 'عرض'}</div>
      <h3>${title}</h3>
      <p>${desc}</p>
      <a href="${link}" class="btn ${idx === 0 ? 'btn-primary' : 'btn-outline'}">
        <i class="fas fa-bag-shopping"></i>
        ${btn}
      </a>
    </article>
  `;
}

function defaultPromotions() {
  return `
    <article class="promo-card promo-card-large promo-card-dark">
      <div class="promo-tag">أفضل عرض</div>
      <h3>اصنع واجهة تبيع قبل أن يضغط الزائر</h3>
      <p>مساحة عرض كبيرة للمنتجات البارزة مع صور جذابة ونصوص قصيرة وواضحة.</p>
      <a href="/products.html" class="btn btn-primary">
        <i class="fas fa-bag-shopping"></i>
        ابدأ من هنا
      </a>
    </article>

    <article class="promo-card promo-card-light">
      <div class="promo-icon"><i class="fas fa-mobile-screen"></i></div>
      <h3>أحدث الأجهزة</h3>
      <p>بوكس صغير مثالي لوضع أحدث وصولات أو أجدد الموديلات.</p>
    </article>

    <article class="promo-card promo-card-light">
      <div class="promo-icon"><i class="fas fa-percent"></i></div>
      <h3>خصومات موسمية</h3>
      <p>مربع مخصص للعروض السريعة والخصومات المحدودة.</p>
    </article>
  `;
}



async function loadHomeSettings() {
  const lang = getCurrentLang();
  try {
    const snap = await getDocs(collection(db, 'settings'));
    let homepage = null;
    snap.forEach(d => {
      if (d.id === 'homepage') homepage = { id: d.id, ...d.data() };
    });
    applyHomeSettings(homepage, lang);
  } catch (err) {
    console.error('Home settings error:', err);
  }
}

function applyHomeSettings(homepage, lang) {
  const text = (ar, en, fallback = '') => (lang === 'en' ? (en || fallback) : (ar || fallback));

  const kicker = text(homepage?.heroKickerAr, homepage?.heroKickerEn, 'واجهة متجر واضحة، عروض بارزة، وتسوق أسهل');
  const heroMain = text(homepage?.heroTitleAr, homepage?.heroTitleEn, 'اكتشف أحدث الأجهزة الإلكترونية');
  const heroAccent = text(homepage?.heroAccentAr, homepage?.heroAccentEn, 'هواتف وإكسسوارات بأسعار لا تُقاوم');
  const subtitle = text(homepage?.heroSubtitleAr, homepage?.heroSubtitleEn, 'متجر مرتب بعناية ليوصل الزائر إلى المنتج المناسب بسرعة، مع مساحات واضحة للعروض والمنتجات المميزة.');
  const btn1 = text(homepage?.heroBtn1Ar, homepage?.heroBtn1En, 'ابدأ التسوق');
  const btn2 = text(homepage?.heroBtn2Ar, homepage?.heroBtn2En, 'شاهد المميزة');

  const promoTitle = text(homepage?.promosTitleAr, homepage?.promosTitleEn, 'منطقة العروض');
  const promoSubtitle = text(homepage?.promosSubtitleAr, homepage?.promosSubtitleEn, 'أماكن جاهزة لعرض التخفيضات والمنتجات الأكثر جذبًا.');
  const catTitle = text(homepage?.categoriesTitleAr, homepage?.categoriesTitleEn, 'تصفح حسب الفئة');
  const catSubtitle = text(homepage?.categoriesSubtitleAr, homepage?.categoriesSubtitleEn, 'بطاقات خفيفة وسريعة لتسهيل الوصول إلى الأقسام.');
  const featuredTitle = text(homepage?.featuredTitleAr, homepage?.featuredTitleEn, 'منتجات مميزة');
  const featuredSubtitle = text(homepage?.featuredSubtitleAr, homepage?.featuredSubtitleEn, 'منتجات مختارة بعناية لتكون أول ما يراه الزائر.');

  const setText = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  };
  setText('heroKickerText', kicker);
  setText('heroTitleMain', heroMain);
  setText('heroTitleAccent', heroAccent);
  setText('heroSubtitle', subtitle);
  setText('heroPrimaryBtnText', btn1);
  setText('heroSecondaryBtnText', btn2);
  setText('promoSectionTitle', promoTitle);
  setText('promoSectionSubtitle', promoSubtitle);
  setText('categoriesSectionTitle', catTitle);
  setText('categoriesSectionSubtitle', catSubtitle);
  setText('featuredSectionTitle', featuredTitle);
  setText('featuredSectionSubtitle', featuredSubtitle);
}

function productCard(p, lang) {
  const name = (lang === 'en' && p.nameEn) ? p.nameEn : (p.nameAr || p.name || '');
  const cat = (lang === 'en' && p.categoryEn) ? p.categoryEn : (p.categoryAr || p.category || '');
  const disc = p.oldPrice ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;
  const stockText = p.stock > 0 ? `${p.stock} ${t('stock')}` : t('out_of_stock');

  return `
    <a href="/product-detail.html?id=${p.id}" class="product-card">
      <div class="product-card-image">
        <img src="${p.image || ''}" alt="${name}" loading="lazy" onerror="this.src='https://via.placeholder.com/300x220?text=No+Image'">
        <span class="product-badge">${cat}</span>
        ${disc > 0 ? `<span class="product-discount-badge">-${disc}%</span>` : ''}
      </div>
      <div class="product-card-body">
        <span class="product-card-category">${cat}</span>
        <div class="product-card-rating">★★★★★</div>
        <h3 class="product-card-name">${name}</h3>
        <div class="product-card-footer">
          <div>
            <span class="product-card-price">${p.price}$</span>
            ${p.oldPrice ? `<span class="product-card-old-price">${p.oldPrice}$</span>` : ''}
            <div class="product-card-stock">${stockText}</div>
          </div>
          <span class="product-card-btn" onclick="event.preventDefault()"><i class="fas fa-arrow-left"></i></span>
        </div>
      </div>
    </a>
  `;
}

function updateCartCount() {
  const cart = JSON.parse(localStorage.getItem('cart') || '[]');
  const el = document.getElementById('cartCount');
  if (el) el.textContent = cart.reduce((s, i) => s + (i.qty || 1), 0);
}
