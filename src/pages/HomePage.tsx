import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Headphones,
  Layers,
  Quote,
  ShoppingBag,
  Sparkles,
  Star,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  formatFeaturedRemainingTime,
  HOMEPAGE_CATEGORIES,
  isOtherProduct,
  isProductCurrentlyFeatured,
  PEN_CATEGORIES,
  PEN_CATEGORY_IDS,
  sortFeaturedProducts,
} from '../data/products';
import { PRODUCT_IMAGES } from '../data/productImages';
import { SAMPLE_TESTIMONIALS } from '../data/storeConfig';
import { CategoryId } from '../types';
import { CategoryVectorIcon, SparkleAccentIcon } from '../components/BrandIcons';
import {
  ExploreCategoriesPopup,
  ShopAllPensPopup,
} from '../components/HomeActionPopups';
import { ProductCard } from '../components/ProductCard';
import { SafeImage } from '../components/SafeImage';
import { FadeUp } from '../components/FadeUp';

type HomeShowcaseTab = 'top' | 'all-pens' | (typeof PEN_CATEGORY_IDS)[number];

export const HomePage: React.FC = () => {
  const { navigate, products, isCatalogLoading } = useStore();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showcaseTab, setShowcaseTab] = useState<HomeShowcaseTab>('top');
  const [activePopup, setActivePopup] = useState<'shop-pens' | 'categories' | null>(null);
  const [poppingBtn, setPoppingBtn] = useState<'shop-pens' | 'categories' | null>(null);

  const hasTimedFeatured = products.some(
    (p) =>
      p.featured &&
      typeof p.featuredUntilMs === 'number' &&
      Number.isFinite(p.featuredUntilMs) &&
      p.featuredUntilMs > nowMs
  );

  const hasSoonExpiringFeatured = products.some(
    (p) =>
      p.featured &&
      typeof p.featuredUntilMs === 'number' &&
      Number.isFinite(p.featuredUntilMs) &&
      p.featuredUntilMs > nowMs &&
      p.featuredUntilMs - nowMs <= 3600000
  );

  useEffect(() => {
    if (!hasTimedFeatured) return;
    const intervalMs = hasSoonExpiringFeatured ? 1000 : 30000;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [hasTimedFeatured, hasSoonExpiringFeatured]);

  const penProducts = useMemo(
    () =>
      products.filter((p) =>
        PEN_CATEGORY_IDS.includes(p.category as (typeof PEN_CATEGORY_IDS)[number])
      ),
    [products]
  );

  const featuredProducts = useMemo(
    () =>
      sortFeaturedProducts(
        products.filter((p) => isProductCurrentlyFeatured(p, nowMs))
      ),
    [products, nowMs]
  );

  // Build immediate above-the-fold pen shelf: featured first (if any), filled with top pens
  const showcaseProducts = useMemo(() => {
    if (showcaseTab === 'top') {
      if (featuredProducts.length >= 8) {
        return featuredProducts.slice(0, 8);
      }
      const featuredIds = new Set(featuredProducts.map((p) => p.id));
      const pool = penProducts.length > 0 ? penProducts : products;
      const topFill = pool.filter((p) => !featuredIds.has(p.id));
      return [...featuredProducts, ...topFill].slice(0, 8);
    }

    if (showcaseTab === 'all-pens') {
      const pool = penProducts.length > 0 ? penProducts : products;
      return pool.slice(0, 8);
    }

    return penProducts.filter((p) => p.category === showcaseTab).slice(0, 8);
  }, [showcaseTab, featuredProducts, penProducts, products]);

  const otherProductsCount = products.filter((p) => isOtherProduct(p)).length;

  const scrollToCategories = () => {
    const el = document.getElementById('home-categories');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const openHeroPopup = (target: 'shop-pens' | 'categories') => {
    setPoppingBtn(target);
    window.setTimeout(() => setPoppingBtn(null), 320);
    setActivePopup(target);
  };

  return (
    <div className="relative z-10">
      {/* 1. HERO SECTION */}
      <section className="relative min-h-[74vh] sm:min-h-[80vh] flex items-center justify-center pt-16 pb-20 sm:pt-24 sm:pb-28 lg:pt-32 lg:pb-36 px-4 sm:px-6 lg:px-8">
        <div
          className="animate-ambient-glow pointer-events-none absolute inset-x-0 top-1/2 mx-auto w-[min(980px,96vw)] h-[440px] rounded-full opacity-35 dark:opacity-60"
          style={{
            background:
              'radial-gradient(circle, rgba(var(--accent-rgb), 0.25) 0%, rgba(var(--accent-deep-rgb), 0.09) 55%, transparent 76%)',
          }}
          aria-hidden="true"
        />

        <div className="relative max-w-6xl mx-auto text-center space-y-9">
          {/* Decorative Horizontal Separator + Centered Tag */}
          <div className="animate-hero-in flex items-center justify-center gap-5">
            <span className="hidden sm:block h-px w-28 bg-gradient-to-r from-transparent to-accent/60" />
            <div className="inline-flex items-center gap-2.5 px-5 py-2 rounded-full border border-accent/45 bg-white/80 dark:bg-[var(--bg-card)]/85 backdrop-blur-md shadow-[0_0_24px_rgba(var(--accent-rgb),0.16)]">
              <SparkleAccentIcon className="w-4 h-4 shrink-0" />
              <span className="text-xs sm:text-sm font-medium text-[var(--text-main)]">
                Discover Your Next Favourite Pen
              </span>
            </div>
            <span className="hidden sm:block h-px w-28 bg-gradient-to-l from-transparent to-accent/60" />
          </div>

          {/* Large Hero Headline */}
          <h1
            className="animate-hero-in font-display font-extrabold tracking-tight text-[var(--text-main)] leading-[1.05] max-w-5xl mx-auto"
            style={{
              animationDelay: '65ms',
              fontSize: 'clamp(2.6rem, 5.8vw, 5.25rem)',
              textWrap: 'balance',
            }}
          >
            Every Great Idea Starts With the{' '}
            <span className="text-accent drop-shadow-[0_0_24px_rgba(var(--accent-rgb),0.35)]">
              Perfect Pen.
            </span>
          </h1>

          {/* Description */}
          <p
            className="animate-hero-in text-base sm:text-xl lg:text-2xl text-[var(--text-secondary)] max-w-3xl mx-auto leading-relaxed"
            style={{ animationDelay: '130ms' }}
          >
            Explore premium writing instruments designed for creativity, comfort, precision, and
            everyday inspiration.
          </p>

          {/* Two CTA Buttons */}
          <div
            className="animate-hero-in flex flex-col sm:flex-row items-center justify-center gap-4 pt-3"
            style={{ animationDelay: '190ms' }}
          >
            <button
              type="button"
              onClick={() => openHeroPopup('shop-pens')}
              aria-haspopup="dialog"
              aria-expanded={activePopup === 'shop-pens'}
              className={`group w-full sm:w-auto px-9 py-4 rounded-full text-base font-semibold cta-glow-red inline-flex items-center justify-center gap-2.5 hover:-translate-y-0.5 ${
                poppingBtn === 'shop-pens' ? 'animate-cta-pop' : ''
              }`}
            >
              <span>Shop All Pens</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
            </button>

            <button
              type="button"
              onClick={() => openHeroPopup('categories')}
              aria-haspopup="dialog"
              aria-expanded={activePopup === 'categories'}
              className={`w-full sm:w-auto px-9 py-4 rounded-full text-base font-semibold border border-accent/65 text-[var(--text-main)] hover:bg-accent/10 hover:border-accent-bright inline-flex items-center justify-center gap-2.5 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] ${
                poppingBtn === 'categories' ? 'animate-cta-pop' : ''
              }`}
            >
              <span>Explore Categories</span>
            </button>
          </div>
        </div>
      </section>

      <div className="section-hairline max-w-6xl mx-auto" />

      {/* 2. INSTANT PEN SHOWCASE — Immediately shown when a customer enters the site */}
      <section id="home-pens-showcase" className="py-8 sm:py-11 lg:py-14 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto space-y-6">
          <FadeUp className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[var(--text-main)]">
                {showcaseTab === 'top' && featuredProducts.length > 0 ? (
                  <>
                    Featured &amp; Popular <span className="text-accent">Pens</span>
                  </>
                ) : (
                  <>
                    Ready to Write <span className="text-accent">Pens</span>
                  </>
                )}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                Top gel, ballpoint, marker, mechanical pencil, and highlighter picks ready for Sylhet Uposhahr delivery.
              </p>
            </div>

            <button
              type="button"
              onClick={() =>
                navigate('shop', {
                  category:
                    showcaseTab === 'top' || showcaseTab === 'all-pens'
                      ? 'all-pens'
                      : (showcaseTab as CategoryId),
                })
              }
              className="self-start md:self-auto text-sm font-semibold text-accent dark:text-accent-bright hover:underline inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>Browse Full Catalogue</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </FadeUp>

          {/* Quick Category Switcher */}
          <div
            className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1"
            role="tablist"
            aria-label="Quick pen category filter"
          >
            <button
              type="button"
              role="tab"
              aria-selected={showcaseTab === 'top'}
              onClick={() => setShowcaseTab('top')}
              className={`shrink-0 px-3.5 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap transition-colors ${
                showcaseTab === 'top'
                  ? 'border-accent bg-accent text-[var(--accent-cta-text)] shadow-[0_4px_14px_-4px_rgba(var(--accent-rgb),0.5)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-accent/60 hover:text-[var(--text-main)]'
              }`}
            >
              Popular Picks
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={showcaseTab === 'all-pens'}
              onClick={() => setShowcaseTab('all-pens')}
              className={`shrink-0 px-3.5 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap transition-colors ${
                showcaseTab === 'all-pens'
                  ? 'border-accent bg-accent text-[var(--accent-cta-text)] shadow-[0_4px_14px_-4px_rgba(var(--accent-rgb),0.5)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-accent/60 hover:text-[var(--text-main)]'
              }`}
            >
              All Pens
            </button>
            {PEN_CATEGORIES.map((cat) => {
              const active = showcaseTab === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setShowcaseTab(cat.id)}
                  className={`shrink-0 px-3.5 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors ${
                    active
                      ? 'border-accent bg-accent text-[var(--accent-cta-text)] shadow-[0_4px_14px_-4px_rgba(var(--accent-rgb),0.5)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-accent/60 hover:text-[var(--text-main)]'
                  }`}
                >
                  <CategoryVectorIcon category={cat.id} className="w-3.5 h-3.5 shrink-0" />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>

          {isCatalogLoading && products.length === 0 ? (
            <div
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6"
              aria-label="Loading pens"
            >
              {Array.from({ length: 8 }).map((_, idx) => (
                <div
                  key={idx}
                  className="product-card-surface rounded-2xl border border-[var(--border-subtle)] overflow-hidden flex flex-col animate-pulse"
                >
                  <div className="aspect-[4/3] w-full bg-[var(--bg-card-elevated)]" />
                  <div className="p-4 space-y-3">
                    <div className="h-3 w-24 rounded bg-[var(--bg-card-elevated)]" />
                    <div className="h-5 w-4/5 rounded bg-[var(--bg-card-elevated)]" />
                    <div className="h-3.5 w-full rounded bg-[var(--bg-card-elevated)]" />
                    <div className="pt-2 flex items-center justify-between">
                      <div className="h-8 w-20 rounded-lg bg-[var(--bg-card-elevated)]" />
                      <div className="h-9 w-32 rounded-xl bg-[var(--bg-card-elevated)]" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : showcaseProducts.length > 0 ? (
            <>
              <div
                key={showcaseTab}
                className="animate-page-enter grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6"
              >
                {showcaseProducts.map((product, idx) => (
                  <FadeUp
                    key={product.id}
                    delay={(idx % 4) * 0.05}
                    className="flex [&>*]:w-full"
                  >
                    <ProductCard
                      product={product}
                      priority={idx < 4}
                      featuredTimeLeft={
                        isProductCurrentlyFeatured(product, nowMs) &&
                        typeof product.featuredUntilMs === 'number' &&
                        Number.isFinite(product.featuredUntilMs) &&
                        product.featuredUntilMs > nowMs
                          ? formatFeaturedRemainingTime(product.featuredUntilMs, nowMs)
                          : undefined
                      }
                    />
                  </FadeUp>
                ))}
              </div>

              <FadeUp className="text-center pt-1">
                <button
                  type="button"
                  onClick={() =>
                    navigate('shop', {
                      category:
                        showcaseTab === 'top' || showcaseTab === 'all-pens'
                          ? 'all-pens'
                          : (showcaseTab as CategoryId),
                    })
                  }
                  className="px-7 py-3 rounded-full text-sm font-semibold cta-glow-red inline-flex items-center gap-2 transition-all hover:-translate-y-0.5"
                >
                  <span>View All Products</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </FadeUp>
            </>
          ) : (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-8 text-center space-y-3">
              <p className="font-display text-base font-semibold text-[var(--text-main)]">
                No pens listed in this category yet
              </p>
              <button
                type="button"
                onClick={() => setShowcaseTab('top')}
                className="px-5 py-2 rounded-xl text-xs font-semibold cta-glow-red"
              >
                Show All Available Pens
              </button>
            </div>
          )}
        </div>
      </section>

      <div className="section-hairline max-w-6xl mx-auto" />

      {/* 3. PRODUCT CATEGORY SECTION */}
      <section id="home-categories" className="py-12 sm:py-16 lg:py-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto space-y-8 sm:space-y-10">
          <FadeUp className="text-center max-w-2xl mx-auto space-y-3">
            <h2
              className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-[var(--text-main)]"
              style={{ textWrap: 'balance' }}
            >
              Find Your <span className="text-accent">Perfect Writing</span> Companion
            </h2>
            <p className="text-sm sm:text-base text-[var(--text-secondary)]">
              Explore our carefully selected collections for every writing style and creative need.
            </p>
          </FadeUp>

          <div className="flex flex-wrap justify-center gap-4 sm:gap-5 lg:gap-6">
            {HOMEPAGE_CATEGORIES.map((cat, idx) => (
              <FadeUp
                key={cat.id}
                delay={idx * 0.06}
                className="w-full sm:w-[calc(50%-0.625rem)] lg:w-[calc(33.333%-1rem)] flex"
              >
                <button
                  type="button"
                  onClick={() => navigate('shop', { category: cat.id })}
                  className="group category-card-surface relative w-full rounded-2xl border border-accent/50 hover:border-accent-bright p-4 sm:p-5 lg:p-6 flex items-center justify-between gap-3 sm:gap-4 text-left transition-all duration-200 hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                    {/* Circular icon container on left */}
                    <div className="w-12 h-12 sm:w-14 sm:h-14 lg:w-16 lg:h-16 rounded-full border border-accent/55 bg-accent/10 dark:bg-accent/20 flex items-center justify-center text-accent dark:text-accent-bright shrink-0 transition-transform duration-200 group-hover:scale-105 group-hover:shadow-[0_0_20px_rgba(var(--accent-rgb),0.4)]">
                      <CategoryVectorIcon category={cat.id} className="w-6 h-6 sm:w-7 sm:h-7" />
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-base sm:text-lg font-bold text-[var(--text-main)] truncate">
                          {cat.title}
                        </h3>
                        {cat.id === 'other-products' && (
                          <span className="px-2 py-0.5 rounded-md bg-accent/15 border border-accent/45 text-[10px] font-bold uppercase tracking-wide text-accent dark:text-accent-bright shrink-0">
                            {otherProductsCount > 0 ? `${otherProductsCount} items` : 'Coming Soon'}
                          </span>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm text-[var(--text-secondary)] line-clamp-2">
                        {cat.description}
                      </p>
                    </div>
                  </div>

                  {/* Circular arrow button on right */}
                  <span className="w-9 h-9 rounded-full border border-[var(--border-subtle)] group-hover:border-accent-bright bg-black/5 dark:bg-black/40 flex items-center justify-center text-[var(--text-main)] group-hover:text-accent-bright shrink-0 transition-all duration-200 group-hover:translate-x-1">
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </button>
              </FadeUp>
            ))}
          </div>
        </div>
      </section>

      <div className="section-hairline max-w-6xl mx-auto" />

      {/* 4. ABOUT AREFIN MART SECTION */}
      <section className="py-12 sm:py-16 lg:py-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <FadeUp className="lg:col-span-6 flex flex-col justify-center space-y-4 sm:space-y-5">
            <p className="text-xs font-semibold uppercase tracking-widest text-accent dark:text-accent-bright">
              Craft &amp; Purpose
            </p>
            <h2
              className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-[var(--text-main)]"
              style={{ textWrap: 'balance' }}
            >
              About <span className="text-accent">Arefin Mart</span>
            </h2>
            <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
              Arefin Mart was created for students, teachers, artists, and stationery lovers in
              Sylhet Uposhahr who care about reliable pens and thoughtful everyday essentials.
            </p>
            <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
              Every item in our collection is evaluated for writing precision, ink consistency,
              grip comfort, and durable construction—paired with transparent pricing in Bangladeshi
              Taka and fast delivery exclusively within Sylhet Uposhahr.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('about')}
                className="px-5 py-2.5 rounded-full border border-accent/55 text-sm font-semibold text-[var(--text-main)] hover:bg-accent/10 transition-colors inline-flex items-center gap-2"
              >
                <span>Read Our Story</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('shop', { category: 'all-pens' })}
                className="px-5 py-2.5 rounded-full text-sm font-semibold text-accent dark:text-accent-bright hover:underline"
              >
                Explore All Pens
              </button>
            </div>
          </FadeUp>

          <FadeUp delay={0.1} className="lg:col-span-6">
            <div className="h-full min-h-[220px] sm:min-h-[320px] lg:min-h-[360px] rounded-2xl overflow-hidden border border-accent/40 shadow-[0_20px_50px_-20px_rgba(var(--accent-rgb),0.28)] bg-[#0B0809]">
              <SafeImage
                src={PRODUCT_IMAGES.aboutStationeryDesk}
                alt="Arefin Mart luxury fountain pen, matte gel pen, drafting pencil, and notebook on a studio desk"
                className="w-full h-full object-cover"
              />
            </div>
          </FadeUp>
        </div>
      </section>

      {/* 5. WHY SHOP WITH US SECTION */}
      <section className="py-14 sm:py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto space-y-10">
          <FadeUp className="text-center max-w-xl mx-auto space-y-2">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-main)]">
              Why Shop With <span className="text-accent">Arefin Mart</span>
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Thoughtful curation and dependable service from cart to doorstep.
            </p>
          </FadeUp>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                icon: Award,
                title: 'Quality Selection',
                desc: 'Carefully selected writing instruments for different needs.',
              },
              {
                icon: Layers,
                title: 'Wide Collection',
                desc: 'Explore a variety of pen types, styles, and colours.',
              },
              {
                icon: ShoppingBag,
                title: 'Simple Shopping',
                desc: 'Enjoy an easy and convenient online shopping experience.',
              },
              {
                icon: Headphones,
                title: 'Customer Support',
                desc: 'Get assistance whenever you need help.',
              },
            ].map((item, idx) => {
              const Icon = item.icon;
              return (
                <FadeUp
                  key={item.title}
                  delay={idx * 0.06}
                  className="group rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 space-y-3 hover:border-accent/65 hover:-translate-y-1 hover:shadow-[0_14px_30px_-14px_rgba(var(--accent-rgb),0.24)] transition-all duration-300"
                >
                  <div className="w-11 h-11 rounded-xl border border-accent/45 bg-accent/10 flex items-center justify-center text-accent dark:text-accent-bright transition-transform duration-300 group-hover:scale-105">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-base font-bold text-[var(--text-main)]">
                    {item.title}
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                    {item.desc}
                  </p>
                </FadeUp>
              );
            })}
          </div>
        </div>
      </section>

      <div className="section-hairline max-w-6xl mx-auto" />

      {/* 6. TESTIMONIAL SECTION */}
      <section className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto space-y-10">
          <FadeUp className="text-center max-w-2xl mx-auto space-y-2">
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[var(--text-main)]">
              What Our <span className="text-accent">Customers</span> Say
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-muted)]">
              Illustrative sample customer feedback shown for store demonstration until live verified
              reviews are connected.
            </p>
          </FadeUp>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {SAMPLE_TESTIMONIALS.map((review, idx) => (
              <FadeUp
                key={review.id}
                delay={idx * 0.07}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 flex flex-col justify-between gap-5 hover:border-accent/55 hover:-translate-y-1 hover:shadow-[0_14px_30px_-14px_rgba(var(--accent-rgb),0.22)] transition-all duration-300"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1" aria-label={`${review.rating} out of 5 stars`}>
                      {Array.from({ length: review.rating }).map((_, idx) => (
                        <Star
                          key={idx}
                          className="w-4 h-4 text-accent-bright fill-accent-bright"
                        />
                      ))}
                    </div>
                    <Quote className="w-5 h-5 text-accent/55" />
                  </div>
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                    &ldquo;{review.quote}&rdquo;
                  </p>
                </div>
                <div className="pt-3 border-t border-[var(--border-subtle)]/60">
                  <p className="text-sm font-semibold text-[var(--text-main)]">{review.name}</p>
                  <p className="text-xs text-[var(--text-muted)]">{review.role}</p>
                </div>
              </FadeUp>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom CTA Strip */}
      <section className="px-4 sm:px-6 lg:px-8 pb-6">
        <FadeUp className="max-w-7xl mx-auto rounded-2xl sm:rounded-3xl border border-accent/45 bg-gradient-to-r from-[var(--surface-edge)] via-[#0c0a0b] to-[var(--surface-edge)] p-6 sm:p-8 lg:p-10 text-white flex flex-col md:flex-row items-start md:items-center justify-between gap-5 sm:gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-accent-bright">
              <Sparkles className="w-4 h-4" />
              <span>Ready to upgrade your desk?</span>
            </div>
            <h2 className="font-display text-xl sm:text-3xl font-bold">
              Explore the complete Arefin Mart collection
            </h2>
            <p className="text-sm text-[#B8B8B8]">
              Filter by pen category, other essentials, colour, or budget in BDT—with Cash on Delivery
              available exclusively in Sylhet Uposhahr.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('shop', { category: 'all' })}
            className="w-full md:w-auto px-6 py-3 rounded-full text-sm font-semibold cta-glow-red inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            <span>Shop Now</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </FadeUp>
      </section>
      <ShopAllPensPopup
        isOpen={activePopup === 'shop-pens'}
        onClose={() => setActivePopup(null)}
      />
      <ExploreCategoriesPopup
        isOpen={activePopup === 'categories'}
        onClose={() => setActivePopup(null)}
        onScrollToSection={scrollToCategories}
      />
    </div>
  );
};
