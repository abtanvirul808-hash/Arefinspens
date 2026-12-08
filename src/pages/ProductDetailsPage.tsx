import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Heart,
  Maximize2,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Star,
  Trash2,
  Truck,
  XCircle,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  getColorAvailableCount,
  getProductInkColors,
  getProductTotalAvailableCount,
  getVariantInkColors,
  isOtherProduct,
  isProductCurrentlyFeatured,
} from '../data/products';
import { ImageLightboxModal, LightboxSlide } from '../components/ImageLightboxModal';
import { ProductCard } from '../components/ProductCard';
import { SafeImage } from '../components/SafeImage';

export const ProductDetailsPage: React.FC = () => {
  const {
    cart,
    selectedProductSlug,
    navigate,
    addToCart,
    toggleWishlist,
    isWishlisted,
    products,
    productRatings,
    submitProductRating,
    deleteProductRating,
    demoUser,
    isCustomerSignedIn,
    isFirebaseAdmin,
    loginCustomerWithGoogle,
  } = useStore();

  const product =
    products.find((p) => p.slug === selectedProductSlug) || products[0];

  const [selectedColorId, setSelectedColorId] = useState<string>(
    product?.colors.find((c) => c.inStock)?.id || product?.colors[0]?.id || ''
  );
  const initialColor =
    product?.colors.find((c) => c.inStock) || product?.colors[0];
  const initialVariantInks = product ? getVariantInkColors(product, initialColor) : [];
  const [selectedInkId, setSelectedInkId] = useState<string>(
    initialVariantInks[0]?.id || 'black'
  );
  const [activeImage, setActiveImage] = useState<string>(product?.images[0] || '');
  const [quantity, setQuantity] = useState<number>(1);
  const [imageFading, setImageFading] = useState<boolean>(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState<boolean>(false);

  const liveProductReviews = product
    ? productRatings.filter((r) => r.productId === product.id)
    : [];
  const myExistingRating =
    product && demoUser?.uid
      ? liveProductReviews.find((r) => r.userId === demoUser.uid)
      : undefined;

  const [selectedStars, setSelectedStars] = useState<number>(
    myExistingRating?.rating || 0
  );
  const [hoverStars, setHoverStars] = useState<number>(0);
  const [reviewComment, setReviewComment] = useState<string>(
    myExistingRating?.comment || ''
  );
  const [isSubmittingRating, setIsSubmittingRating] = useState<boolean>(false);
  const [ratingError, setRatingError] = useState<string | null>(null);
  const pendingAutoSubmitRef = useRef<boolean>(false);

  // Reset variant & gallery when navigating between products
  useEffect(() => {
    if (!product) return;
    const defaultColor = product.colors.find((c) => c.inStock) || product.colors[0];
    const inks = getVariantInkColors(product, defaultColor);
    setSelectedColorId(defaultColor?.id || '');
    setSelectedInkId(inks[0]?.id || 'black');
    setActiveImage(defaultColor?.image || product.images[0] || '');
    setQuantity(1);
    setRatingError(null);
  }, [product?.id]);

  // Sync customer's saved rating when signing in or switching products
  useEffect(() => {
    if (pendingAutoSubmitRef.current) return;
    setSelectedStars(myExistingRating?.rating || 0);
    setReviewComment(myExistingRating?.comment || '');
    setHoverStars(0);
    setRatingError(null);
  }, [product?.id, myExistingRating?.id, myExistingRating?.rating, myExistingRating?.comment]);

  // Auto-submit pending rating right after customer completes Google sign-in
  useEffect(() => {
    if (!isCustomerSignedIn || !pendingAutoSubmitRef.current || !product) return;
    pendingAutoSubmitRef.current = false;
    if (selectedStars < 1) return;
    setIsSubmittingRating(true);
    void submitProductRating(product.id, selectedStars, reviewComment).then((res) => {
      setIsSubmittingRating(false);
      if (!res.ok && res.error) {
        setRatingError(res.error);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCustomerSignedIn, product?.id]);

  if (!product) {
    return (
      <div className="relative z-10 max-w-3xl mx-auto px-4 sm:px-6 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[var(--text-main)]">
          No product selected
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          There are currently no products in the catalogue.
        </p>
        <button
          type="button"
          onClick={() => navigate('home')}
          className="px-6 py-2.5 rounded-xl text-sm font-semibold text-white cta-glow-red"
        >
          Back to Home
        </button>
      </div>
    );
  }

  const activeColor =
    product.colors.find((c) => c.id === selectedColorId) || product.colors[0];
  const selectedColorAvailable = getColorAvailableCount(product, activeColor);
  const inCartForSelectedColor = cart.reduce((sum, item) => {
    if (item.productId !== product.id || item.colorId !== activeColor?.id) return sum;
    return sum + item.quantity;
  }, 0);
  const remainingAddableForColor = Math.max(0, selectedColorAvailable - inCartForSelectedColor);
  const totalAvailable = getProductTotalAvailableCount(product);
  const availableColorCount = product.colors.filter(
    (c) => getColorAvailableCount(product, c) > 0
  ).length;
  const totalColorCount = product.colors.length;
  const effectiveProductInStock =
    product.inStock && totalAvailable > 0 && availableColorCount > 0;
  const isSelectedColorInStock = selectedColorAvailable > 0;
  const canPurchase = effectiveProductInStock && isSelectedColorInStock;
  const otherItem = isOtherProduct(product);
  const variantInkColors = otherItem ? [] : getVariantInkColors(product, activeColor);
  const allProductInkColors = otherItem ? [] : getProductInkColors(product);
  const activeInk =
    variantInkColors.find((i) => i.id === selectedInkId) ||
    variantInkColors[0] || { id: 'black', name: 'Black', hex: '#111827' };
  const wishlisted = isWishlisted(product.id);

  const switchImageSmoothly = (nextSrc: string) => {
    if (nextSrc === activeImage) return;
    setImageFading(true);
    window.setTimeout(() => {
      setActiveImage(nextSrc);
      setImageFading(false);
    }, 120);
  };

  const handleSelectColor = (colorId: string) => {
    setSelectedColorId(colorId);
    const variant = product.colors.find((c) => c.id === colorId);
    if (variant?.image) {
      switchImageSmoothly(variant.image);
    }
    const nextColorAvail = getColorAvailableCount(product, variant);
    const nextInCart = cart.reduce((sum, item) => {
      if (item.productId !== product.id || item.colorId !== colorId) return sum;
      return sum + item.quantity;
    }, 0);
    const nextRemaining = Math.max(1, nextColorAvail - nextInCart);
    setQuantity((q) => Math.max(1, Math.min(q, nextRemaining)));
    const nextInks = getVariantInkColors(product, variant);
    if (!nextInks.some((i) => i.id === selectedInkId)) {
      setSelectedInkId(nextInks[0]?.id || 'black');
    }
  };

  const relatedProducts = products.filter(
    (p) =>
      p.id !== product.id &&
      (p.category === product.category || isProductCurrentlyFeatured(p))
  ).slice(0, 4);

  const galleryImages = Array.from(
    new Set([
      ...product.images,
      ...product.colors.map((c) => c.image).filter((x): x is string => Boolean(x)),
    ])
  );

  const lightboxSlides: LightboxSlide[] = galleryImages.map((imgUrl) => {
    const matchedColor = product.colors.find((c) => c.image === imgUrl);
    return {
      src: imgUrl,
      label: matchedColor ? `${matchedColor.name} Colour` : product.name,
      colorHex: matchedColor?.hex,
    };
  });
  const activeSlideIndex = Math.max(0, galleryImages.indexOf(activeImage));

  return (
    <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-28 sm:py-10 lg:py-14 space-y-8 sm:space-y-16">
      {/* Breadcrumb */}
      <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[var(--text-muted)]">
        <button
          type="button"
          onClick={() => navigate('shop', { category: 'all' })}
          className="min-h-[40px] inline-flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-accent-bright transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Catalogue</span>
        </button>
        <span aria-hidden="true">/</span>
        <button
          type="button"
          onClick={() => navigate('shop', { category: product.category })}
          className="hover:text-accent-bright transition-colors"
        >
          {product.categoryLabel}
        </button>
        <span aria-hidden="true">/</span>
        <span className="text-[var(--text-main)] font-medium truncate">{product.name}</span>
      </div>

      {/* Main Product Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Left: Product Gallery */}
        <div className="lg:col-span-6 space-y-4">
          <div className="relative aspect-[4/3] rounded-2xl overflow-hidden border border-accent/40 bg-[#0B0809] shadow-[0_20px_50px_-20px_rgba(var(--accent-rgb),0.3)] group">
            <button
              type="button"
              onClick={() => setIsLightboxOpen(true)}
              className={`w-full h-full block cursor-zoom-in transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                imageFading ? 'opacity-35 scale-[0.985]' : 'opacity-100 scale-100'
              }`}
              aria-label={`View ${product.name} (${activeColor.name}) full screen`}
            >
              <SafeImage
                src={activeImage}
                alt={`${product.name} — ${activeColor.name}`}
                priority
                className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
              />
            </button>
            <button
              type="button"
              onClick={() => setIsLightboxOpen(true)}
              className="absolute bottom-3 right-3 px-3 py-1.5 rounded-xl bg-black/75 backdrop-blur-md border border-white/20 text-xs font-semibold text-white hover:border-accent inline-flex items-center gap-1.5 shadow-lg transition-colors"
              aria-label={`Open full-screen ${otherItem ? 'product' : 'pen'} photo`}
            >
              <Maximize2 className="w-3.5 h-3.5 text-accent-bright" />
              <span>Full Screen</span>
            </button>
          </div>

          {galleryImages.length > 1 && (
            <div className="flex items-center gap-2.5 sm:gap-3 overflow-x-auto pb-1">
              {galleryImages.map((imgUrl, idx) => (
                <button
                  key={`${imgUrl}-${idx}`}
                  type="button"
                  onClick={() => switchImageSmoothly(imgUrl)}
                  className={`w-20 sm:w-24 aspect-[4/3] rounded-xl overflow-hidden border-2 shrink-0 transition-all ${
                    activeImage === imgUrl
                      ? 'border-accent shadow-[0_0_12px_rgba(var(--accent-rgb),0.45)]'
                      : 'border-[var(--border-subtle)] opacity-70 hover:opacity-100'
                  }`}
                  aria-label={`View gallery image ${idx + 1}`}
                >
                  <SafeImage src={imgUrl} alt={`${product.name} view ${idx + 1}`} />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Contiguous Purchase Module */}
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
              <span className="font-semibold text-accent dark:text-accent-bright">
                {product.categoryLabel}
              </span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById('customer-ratings-section');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-1.5 font-mono-num hover:text-accent dark:hover:text-accent-bright transition-colors"
              >
                <Star
                  className={`w-3.5 h-3.5 ${
                    product.reviewCount > 0 && product.rating > 0
                      ? 'text-accent-bright fill-accent-bright'
                      : 'text-[var(--text-muted)]'
                  }`}
                />
                {product.reviewCount > 0 && product.rating > 0 ? (
                  <>
                    <span className="font-semibold text-[var(--text-main)]">
                      {product.rating.toFixed(1)}
                    </span>
                    <span className="text-[var(--text-muted)]">
                      ({product.reviewCount} {product.reviewCount === 1 ? 'rating' : 'ratings'})
                    </span>
                  </>
                ) : (
                  <span className="text-[var(--text-muted)]">No ratings yet</span>
                )}
                <span className="text-accent dark:text-accent-bright font-sans font-semibold underline-offset-2 hover:underline">
                  · Rate {otherItem ? 'product' : 'pen'}
                </span>
              </button>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-main)] leading-tight">
              {product.name}
            </h1>

            <div className="flex flex-wrap items-baseline gap-3 pt-1">
              <span className="px-4 py-2 rounded-xl bg-accent/15 border border-accent/55 text-3xl sm:text-4xl font-extrabold font-mono-num text-accent dark:text-accent-bright shadow-[0_0_18px_rgba(var(--accent-rgb),0.24)] leading-none">
                ৳{product.priceBdt.toLocaleString('en-US')}
              </span>
              {product.originalPriceBdt && (
                <>
                  <span className="text-base text-[var(--text-muted)] line-through font-mono-num">
                    ৳{product.originalPriceBdt.toLocaleString('en-US')}
                  </span>
                  <span className="text-xs font-bold text-accent dark:text-accent-bright">
                    Save ৳{(product.originalPriceBdt - product.priceBdt).toLocaleString('en-US')}
                  </span>
                </>
              )}
            </div>
          </div>

          <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
            {product.description}
          </p>

          {/* Stock Status */}
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {!effectiveProductInStock ? (
              <>
                <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                <span className="font-semibold text-rose-600 dark:text-rose-400">
                  Out of Stock
                </span>
                <span className="text-[var(--text-muted)] font-mono-num">
                  · Total available: 0
                </span>
              </>
            ) : !isSelectedColorInStock ? (
              <>
                <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                <span className="font-semibold text-rose-600 dark:text-rose-400">
                  {activeColor.name}: 0 available (Out of Stock)
                </span>
                <span className="text-[var(--text-secondary)] font-mono-num">
                  · Total available: {totalAvailable}
                </span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span className="font-medium text-emerald-600 dark:text-emerald-400">
                  In Stock
                </span>
                <span className="text-[var(--text-main)] font-mono-num font-semibold">
                  · {activeColor.name}: {selectedColorAvailable} available
                </span>
                <span className="text-[var(--text-secondary)] font-mono-num">
                  · Total available: {totalAvailable}
                </span>
              </>
            )}
          </div>

          {/* Clickable Body Colour Swatches & Multi Ink Colour Selector */}
          <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] space-y-4">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[var(--text-main)]">
                    {otherItem ? 'Colour:' : 'Body Colour:'}
                  </span>
                  <span
                    className={`font-semibold ${
                      isSelectedColorInStock
                        ? 'text-accent dark:text-accent-bright'
                        : 'text-rose-500'
                    }`}
                  >
                    {activeColor.name}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-mono-num">
                  <span
                    className={`font-semibold ${
                      isSelectedColorInStock
                        ? 'text-[var(--text-main)]'
                        : 'text-rose-500'
                    }`}
                  >
                    {activeColor.name}:{' '}
                    {isSelectedColorInStock
                      ? `${selectedColorAvailable} available`
                      : '0 (Out of Stock)'}
                  </span>
                  <span className="text-[var(--text-muted)]" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[var(--text-secondary)]">
                    Total available: {totalAvailable}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {product.colors.map((color) => {
                  const selected = color.id === selectedColorId;
                  const colorCount = getColorAvailableCount(product, color);
                  const out = colorCount <= 0;
                  return (
                    <button
                      key={color.id}
                      type="button"
                      onClick={() => handleSelectColor(color.id)}
                      aria-label={
                        out
                          ? `${color.name} colour (Out of Stock)`
                          : `Select colour ${color.name} (${colorCount} available)`
                      }
                      aria-pressed={selected}
                      className={`group relative w-11 h-11 sm:w-10 sm:h-10 rounded-full overflow-hidden flex items-center justify-center transition-all duration-200 active:scale-95 ${
                        selected
                          ? 'ring-2 ring-accent ring-offset-2 ring-offset-[var(--bg-card)] scale-110 shadow-[0_0_16px_rgba(var(--accent-rgb),0.45)]'
                          : 'ring-1 ring-black/20 dark:ring-white/25 hover:scale-105'
                      } ${out ? 'opacity-45' : ''}`}
                      style={{ backgroundColor: color.hex }}
                      title={
                        out
                          ? `${color.name} (Out of Stock)`
                          : `${color.name} (${colorCount} available)`
                      }
                    >
                      {out && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 flex items-center justify-center"
                        >
                          <span className="w-[140%] h-[2.5px] bg-white shadow-[0_0_2px_rgba(0,0,0,0.9)] -rotate-45" />
                        </span>
                      )}
                      {selected && !out && (
                        <Check className="w-4 h-4 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]" />
                      )}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs font-mono-num text-[var(--text-muted)]">
                {availableColorCount} of {totalColorCount}{' '}
                {totalColorCount === 1 ? 'colour' : 'colours'} available
              </p>
            </div>

            {!otherItem && (
              <div className="pt-3 border-t border-[var(--border-subtle)]/60 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-semibold text-[var(--text-main)]">
                    Ink Colour <span className="text-xs font-normal text-[var(--text-muted)]">({activeColor.name} body)</span>:
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-accent dark:text-accent-bright">
                    <span
                      className="w-3 h-3 rounded-full border border-black/20 dark:border-white/30 inline-block shrink-0"
                      style={{ backgroundColor: activeInk.hex }}
                    />
                    <span>{activeInk.name}</span>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Select ink colour">
                  {variantInkColors.map((ink) => {
                    const selected = ink.id === activeInk.id;
                    return (
                      <button
                        key={ink.id}
                        type="button"
                        onClick={() => setSelectedInkId(ink.id)}
                        aria-pressed={selected}
                        className={`min-h-[44px] sm:min-h-[40px] px-3.5 sm:px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-all ${
                          selected
                            ? 'border-accent bg-accent/15 text-[var(--text-main)] font-semibold shadow-[0_0_12px_rgba(var(--accent-rgb),0.22)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:border-accent/60 hover:text-[var(--text-main)]'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-black/20 dark:border-white/30 shrink-0 flex items-center justify-center"
                          style={{ backgroundColor: ink.hex }}
                        >
                          {selected && (
                            <Check className="w-2.5 h-2.5 text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.85)]" />
                          )}
                        </span>
                        <span>{ink.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Quantity + Action Buttons */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <div className="inline-flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] h-12">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="w-11 h-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-main)]"
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-10 text-center text-sm font-bold font-mono-num text-[var(--text-main)]">
                  {quantity}
                </span>
                <button
                  type="button"
                  disabled={!canPurchase || quantity >= Math.max(1, remainingAddableForColor)}
                  onClick={() =>
                    setQuantity((q) => Math.min(Math.max(1, remainingAddableForColor), q + 1))
                  }
                  className="w-11 h-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-main)] disabled:opacity-40"
                  aria-label="Increase quantity"
                  title={
                    remainingAddableForColor <= 0
                      ? `All ${selectedColorAvailable} ${activeColor.name} already in cart`
                      : `Max ${remainingAddableForColor} more available`
                  }
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={!canPurchase}
                onClick={() =>
                  addToCart(product, selectedColorId, quantity, true, otherItem ? undefined : activeInk.id)
                }
                className={`flex-1 min-w-[140px] h-12 px-5 sm:px-6 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 ${
                  canPurchase
                    ? 'cta-glow-red'
                    : 'bg-black/10 dark:bg-white/10 text-[var(--text-muted)] border border-[var(--border-subtle)] cursor-not-allowed'
                }`}
              >
                <ShoppingBag className="w-4 h-4" />
                <span>
                  {!effectiveProductInStock
                    ? 'Out of Stock'
                    : !isSelectedColorInStock
                    ? 'Colour Out of Stock'
                    : 'Add to Cart'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
                className={`w-12 h-12 rounded-xl border flex items-center justify-center transition-colors ${
                  wishlisted
                    ? 'border-accent bg-accent/15 text-accent-bright'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-main)] hover:border-accent'
                }`}
              >
                <Heart className={`w-5 h-5 ${wishlisted ? 'fill-current' : ''}`} />
              </button>
            </div>
            {canPurchase && inCartForSelectedColor > 0 && (
              <p className="text-xs font-mono-num text-[var(--text-secondary)]">
                {inCartForSelectedColor} {activeColor.name} already in your cart
                {remainingAddableForColor > 0
                  ? ` · up to ${remainingAddableForColor} more can be added`
                  : ` · maximum stock (${selectedColorAvailable}) reached`}
              </p>
            )}

            <button
              type="button"
              disabled={!canPurchase}
              onClick={() => {
                if (!canPurchase) return;
                addToCart(product, selectedColorId, quantity, false, otherItem ? undefined : activeInk.id);
                navigate('checkout');
              }}
              className={`w-full h-12 rounded-xl border text-sm font-semibold transition-colors ${
                canPurchase
                  ? 'border-accent/65 text-[var(--text-main)] hover:bg-accent/10'
                  : 'border-[var(--border-subtle)] text-[var(--text-muted)] opacity-60 cursor-not-allowed'
              }`}
            >
              {!effectiveProductInStock
                ? 'Currently Out of Stock'
                : !isSelectedColorInStock
                ? `${activeColor.name} Colour Out of Stock — Select Another Colour`
                : 'Buy Now — Proceed to Checkout'}
            </button>
          </div>

          {/* Delivery Info */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-2.5 text-xs sm:text-sm">
            <div className="flex items-start gap-3">
              <Truck className="w-4 h-4 text-accent-bright mt-0.5 shrink-0" />
              <div className="space-y-1 text-[var(--text-secondary)]">
                <p className="font-semibold text-[var(--text-main)]">Sylhet Uposhahr Delivery Only</p>
                <p>
                  Delivery is available exclusively in Sylhet Uposhahr (including Al Amanah Academy).
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 pt-2 border-t border-[var(--border-subtle)]/50 text-[var(--text-secondary)]">
              <ShieldCheck className="w-4 h-4 text-accent-bright shrink-0" />
              <span>Cash on Delivery available within Sylhet Uposhahr only.</span>
            </div>
          </div>
        </div>
      </div>

      {/* Specifications & Sample Reviews */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8">
        <div className="lg:col-span-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-[var(--text-main)]">
            Product Specifications
          </h2>
          <dl className="divide-y divide-[var(--border-subtle)]/60 text-sm">
            {(otherItem
              ? [
                  { label: 'Category', value: product.categoryLabel },
                  {
                    label: 'Available Colours',
                    value: product.colors.map((c) => c.name).join(', '),
                  },
                  {
                    label: 'Total Stock',
                    value: `${totalAvailable} available`,
                  },
                ]
              : [
                  { label: 'Tip / Nib Size', value: product.specs.tipSize },
                  { label: 'Ink / Lead Type', value: product.specs.inkType },
                  {
                    label: allProductInkColors.length > 1 ? 'Ink Colours' : 'Ink Colour',
                    value: allProductInkColors.map((i) => i.name).join(', '),
                    inks: allProductInkColors,
                  },
                  { label: 'Body Material', value: product.specs.bodyMaterial },
                  { label: 'Weight', value: product.specs.weight },
                  { label: 'Series / Origin', value: product.specs.origin },
                ]
            ).map((row) => (
              <div key={row.label} className="py-3 flex justify-between items-center gap-4">
                <dt className="text-[var(--text-muted)]">{row.label}</dt>
                <dd className="text-[var(--text-main)] font-medium text-right inline-flex flex-wrap justify-end items-center gap-2">
                  {'inks' in row && row.inks && (
                    <span className="inline-flex items-center -space-x-1">
                      {row.inks.map((ink) => (
                        <span
                          key={ink.id}
                          className="w-3 h-3 rounded-full border border-black/20 dark:border-white/30 inline-block shrink-0"
                          style={{ backgroundColor: ink.hex }}
                        />
                      ))}
                    </span>
                  )}
                  <span>{row.value}</span>
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div
          id="customer-ratings-section"
          className="lg:col-span-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--text-main)]">
                Customer Ratings &amp; Reviews
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Ratings directly power Popularity sorting in the catalogue
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-accent/40 bg-accent/10 font-mono-num text-xs">
              <Star
                className={`w-4 h-4 ${
                  product.reviewCount > 0 && product.rating > 0
                    ? 'text-accent-bright fill-accent-bright'
                    : 'text-[var(--text-muted)]'
                }`}
              />
              {product.reviewCount > 0 && product.rating > 0 ? (
                <>
                  <span className="font-bold text-[var(--text-main)]">
                    {product.rating.toFixed(1)} / 5
                  </span>
                  <span className="text-[var(--text-muted)]">
                    ({product.reviewCount} {product.reviewCount === 1 ? 'rating' : 'ratings'})
                  </span>
                </>
              ) : (
                <span className="text-[var(--text-secondary)]">No ratings yet</span>
              )}
            </div>
          </div>

          {/* Interactive Rating Submission Box */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setRatingError(null);
              if (selectedStars < 1 || selectedStars > 5) {
                setRatingError('Please tap 1 to 5 stars before submitting.');
                return;
              }
              if (!isCustomerSignedIn) {
                pendingAutoSubmitRef.current = true;
                const authRes = await loginCustomerWithGoogle();
                if (!authRes.ok) {
                  pendingAutoSubmitRef.current = false;
                  setRatingError(authRes.error || 'Google sign-in is required to rate.');
                }
                return;
              }
              setIsSubmittingRating(true);
              const res = await submitProductRating(product.id, selectedStars, reviewComment);
              setIsSubmittingRating(false);
              if (!res.ok && res.error) {
                setRatingError(res.error);
              }
            }}
            className="p-4 rounded-xl border border-accent/35 bg-[var(--bg-secondary)] space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[var(--text-main)]">
                {myExistingRating
                  ? 'Your Rating'
                  : `Rate This ${otherItem ? 'Product' : 'Pen'}`}
              </span>
              {(hoverStars || selectedStars) > 0 && (
                <span className="text-xs font-semibold text-accent dark:text-accent-bright">
                  {['', 'Poor (1/5)', 'Fair (2/5)', 'Good (3/5)', 'Very Good (4/5)', 'Excellent (5/5)'][
                    hoverStars || selectedStars
                  ]}
                </span>
              )}
            </div>

            <div
              className="flex items-center gap-1.5"
              onMouseLeave={() => setHoverStars(0)}
              role="group"
              aria-label={`Select star rating for ${product.name}`}
            >
              {[1, 2, 3, 4, 5].map((starVal) => {
                const active = starVal <= (hoverStars || selectedStars);
                return (
                  <button
                    key={starVal}
                    type="button"
                    onMouseEnter={() => setHoverStars(starVal)}
                    onClick={() => {
                      setSelectedStars(starVal);
                      setRatingError(null);
                    }}
                    aria-label={`Rate ${starVal} out of 5 stars`}
                    aria-pressed={selectedStars === starVal}
                    className="min-w-[44px] min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-accent/65 flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                  >
                    <Star
                      className={`w-5 h-5 transition-colors ${
                        active
                          ? 'text-accent-bright fill-accent-bright'
                          : 'text-[var(--text-muted)]'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            <textarea
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              maxLength={400}
              rows={2}
              placeholder={
                otherItem
                  ? 'Share a short review (optional)...'
                  : 'Share how smoothly this pen writes or feels (optional)...'
              }
              aria-label="Optional review comment"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-accent resize-y"
            />

            {ratingError && (
              <p className="text-xs font-medium text-rose-500">{ratingError}</p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={isSubmittingRating}
                  className="min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold cta-glow-red disabled:opacity-60"
                >
                  {isSubmittingRating
                    ? 'Saving...'
                    : !isCustomerSignedIn
                    ? 'Sign in with Google & Submit'
                    : myExistingRating
                    ? 'Update Rating'
                    : 'Submit Rating'}
                </button>
                {myExistingRating && (
                  <button
                    type="button"
                    disabled={isSubmittingRating}
                    onClick={async () => {
                      setIsSubmittingRating(true);
                      const res = await deleteProductRating(myExistingRating.id);
                      setIsSubmittingRating(false);
                      if (res.ok) {
                        setSelectedStars(0);
                        setReviewComment('');
                      }
                    }}
                    className="min-h-[40px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] hover:text-rose-500 hover:border-rose-500/50 inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
              {isCustomerSignedIn && demoUser && (
                <span className="text-[11px] text-[var(--text-muted)] truncate max-w-[200px]">
                  Rating as {demoUser.name}
                </span>
              )}
            </div>
          </form>

          {/* Customer Reviews Feed */}
          <div className="space-y-3">
            {liveProductReviews.length > 0 ? (
              liveProductReviews.map((rev) => {
                const isOwn = Boolean(demoUser?.uid && rev.userId === demoUser.uid);
                const dateLabel = rev.updatedAtMs || rev.createdAtMs
                  ? new Date(rev.updatedAtMs || rev.createdAtMs || 0).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })
                  : 'Verified';
                return (
                  <div
                    key={rev.id}
                    className="p-4 rounded-xl border border-[var(--border-subtle)]/70 bg-[var(--bg-secondary)] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[var(--text-main)] inline-flex items-center gap-2">
                        <span>{rev.customerName}</span>
                        {isOwn && (
                          <span className="px-1.5 py-0.5 rounded bg-accent/15 border border-accent/40 text-[10px] font-bold text-accent dark:text-accent-bright">
                            You
                          </span>
                        )}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num text-[var(--text-muted)]">{dateLabel}</span>
                        {(isOwn || isFirebaseAdmin) && (
                          <button
                            type="button"
                            onClick={() => void deleteProductRating(rev.id)}
                            aria-label="Delete rating"
                            className="text-[var(--text-muted)] hover:text-rose-500 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5" aria-label={`${rev.rating} out of 5 stars`}>
                      {Array.from({ length: 5 }).map((_, idx) => (
                        <Star
                          key={idx}
                          className={`w-3.5 h-3.5 ${
                            idx < rev.rating
                              ? 'text-accent-bright fill-accent-bright'
                              : 'text-[var(--text-muted)]/40'
                          }`}
                        />
                      ))}
                    </div>
                    {rev.comment && (
                      <p className="text-sm text-[var(--text-secondary)]">{rev.comment}</p>
                    )}
                  </div>
                );
              })
            ) : product.sampleReviews.length > 0 ? (
              product.sampleReviews.map((rev) => (
                <div
                  key={rev.id}
                  className="p-4 rounded-xl border border-[var(--border-subtle)]/70 bg-[var(--bg-secondary)] space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--text-main)]">
                      {rev.author} · {rev.city}
                    </span>
                    <span className="font-mono-num text-[var(--text-muted)]">{rev.date}</span>
                  </div>
                  <div className="flex items-center gap-0.5">
                    {Array.from({ length: rev.rating }).map((_, idx) => (
                      <Star key={idx} className="w-3.5 h-3.5 text-accent-bright fill-accent-bright" />
                    ))}
                  </div>
                  <p className="text-sm text-[var(--text-secondary)]">{rev.comment}</p>
                </div>
              ))
            ) : (
              <p className="text-xs sm:text-sm text-[var(--text-muted)] text-center py-3">
                No customer ratings yet — be the first to rate this {otherItem ? 'product' : 'pen'}!
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <div className="space-y-6">
          <h2 className="font-display text-2xl font-bold text-[var(--text-main)]">
            Related{' '}
            <span className="text-accent">
              {otherItem ? 'Products' : 'Writing Instruments'}
            </span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6">
            {relatedProducts.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </div>
      )}

      <ImageLightboxModal
        isOpen={isLightboxOpen}
        slides={lightboxSlides}
        initialIndex={activeSlideIndex}
        title={product.name}
        onClose={() => setIsLightboxOpen(false)}
      />

      {/* Mobile Sticky Quick-Buy Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-accent/35 bg-[var(--bg-header)] backdrop-blur-xl px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] shadow-[0_-10px_30px_-10px_rgba(0,0,0,0.45)]">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono-num text-lg font-extrabold text-accent dark:text-accent-bright leading-tight">
              ৳{product.priceBdt.toLocaleString('en-US')}
            </p>
            <p className="text-[11px] text-[var(--text-secondary)] truncate">
              {activeColor.name}
              {!otherItem ? ` · ${activeInk.name} Ink` : ''}
            </p>
          </div>
          <button
            type="button"
            disabled={!canPurchase}
            onClick={() =>
              addToCart(product, selectedColorId, quantity, true, otherItem ? undefined : activeInk.id)
            }
            className={`min-h-[44px] px-5 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0 ${
              canPurchase
                ? 'cta-glow-red'
                : 'bg-black/10 dark:bg-white/10 text-[var(--text-muted)] border border-[var(--border-subtle)] cursor-not-allowed'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>
              {!effectiveProductInStock
                ? 'Out of Stock'
                : !isSelectedColorInStock
                ? 'Out of Stock'
                : `Add (${quantity})`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
