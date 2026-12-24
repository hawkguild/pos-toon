import React, { useState, useEffect, useRef } from 'react';
import { usePOS } from '../../context/POSContext';
import { Product, BusinessCategory, Customer } from '../../types';
import {
  Leaf,
  Coffee,
  Utensils,
  Package,
  Search,
  Plus,
  Minus,
  Trash2,
  UserCheck,
  ShieldCheck,
  CreditCard,
  QrCode,
  DollarSign,
  ArrowRight,
  Barcode,
  Camera,
  Sparkles,
  FileText,
  AlertCircle,
  Tag,
  Keyboard,
  HelpCircle,
  Command,
  CornerDownLeft,
  X,
  Sparkle,
  History,
  RotateCcw,
  Lock,
  Percent,
  Gift,
  Tags,
  Zap,
  MoreHorizontal,
} from 'lucide-react';
import { PaymentModal } from './PaymentModal';
import { ReceiptModal } from './ReceiptModal';
import { AddEditProductModal } from '../inventory/AddEditProductModal';
import { PromptPayQRCard } from './PromptPayQRCard';
import { CameraScannerModal } from '../common/CameraScannerModal';
import { OrderHistoryReturnsModal } from './OrderHistoryReturnsModal';
import { ManagerAuthModal } from '../common/ManagerAuthModal';
import { PromotionSelectModal } from './PromotionSelectModal';
import { QuickActionsModal } from './QuickActionsModal';
import { getBusinessBadgeStyle } from '../../utils/businessColorUtils';

const focusRing = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500';
const toolbarInput = 'w-full h-11 bg-slate-50 text-slate-800 text-sm rounded-xl border border-slate-200 focus:outline-none focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30 placeholder-slate-400 transition';
const inputKeyHint = 'absolute right-2 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-500 bg-white border border-slate-200 px-1.5 rounded pointer-events-none hidden sm:inline-block';
const moreMenuRow = `w-full min-h-11 px-3 rounded-xl flex items-center gap-3 text-sm font-medium text-left text-slate-700 hover:bg-slate-100 transition cursor-pointer ${focusRing}`;
const pinHint = 'text-xs font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 flex items-center gap-1';
const badge = 'text-xs font-semibold whitespace-nowrap px-1.5 py-0.5 rounded-md border';

/** Product picture with a neutral placeholder when it is missing or fails to load. */
const ProductImage: React.FC<{ src?: string }> = ({ src }) => {
  const [failedSrc, setFailedSrc] = useState<string>();

  if (!src || src === failedSrc) {
    return (
      <span data-testid="image-placeholder" className="w-full aspect-[4/3] bg-slate-100 text-slate-400 flex items-center justify-center">
        <Package className="w-10 h-10" />
      </span>
    );
  }
  // Decorative: the product name is part of the same card
  return <img src={src} alt="" onError={() => setFailedSrc(src)} className="w-full aspect-[4/3] object-cover bg-slate-100" />;
};

export const POSTerminal: React.FC = () => {
  const {
    products,
    cart,
    addToCart,
    removeFromCart,
    updateCartQuantity,
    updateCartDiscount,
    updateCartNotes,
    clearCart,
    customers,
    shopSettings,
    cannabisLots,
    kratomBatches,
    businesses,
    units,
    currentUser,
    promotions,
    appliedPromotions,
    selectedPromoCodes,
    applyPromoCode,
    removePromoCode,
    upsellSuggestions,
  } = usePOS();

  const [isPromotionModalOpen, setIsPromotionModalOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  
  // Element Refs for keyboard focus
  const searchInputRef = useRef<HTMLInputElement>(null);
  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const customerSelectRef = useRef<HTMLSelectElement>(null);
  const categoryRowRef = useRef<HTMLDivElement>(null);

  // "เพิ่มเติม" menu of secondary actions
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);

  // Keyboard shortcut feedback toast & modal
  const [shortcutToast, setShortcutToast] = useState<string | null>(null);
  const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState(false);
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const triggerShortcutToast = (msg: string) => {
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
    }
    setShortcutToast(msg);
    toastTimeoutRef.current = setTimeout(() => {
      setShortcutToast(null);
    }, 2200);
  };
  
  // Cart-level selections
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [ageVerified, setAgeVerified] = useState(true);
  const [patientNote, setPatientNote] = useState('');
  const [prescriptionRef, setPrescriptionRef] = useState('');
  
  // Cannabis weight modal selector
  const [selectedCannabisProduct, setSelectedCannabisProduct] = useState<Product | null>(null);
  const [customGramWeight, setCustomGramWeight] = useState<number>(1);
  const [selectedLotId, setSelectedLotId] = useState<string>('');

  // Payment & Receipt Modals
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [completedOrder, setCompletedOrder] = useState<any | null>(null);
  const [showQuickQrModal, setShowQuickQrModal] = useState(false);
  const [quickQrRefNo, setQuickQrRefNo] = useState('');

  // Add Menu Modal State & Access Control
  const [isAddMenuModalOpen, setIsAddMenuModalOpen] = useState(false);
  const [isManagerAuthForAddMenuOpen, setIsManagerAuthForAddMenuOpen] = useState(false);
  const [isOrderHistoryOpen, setIsOrderHistoryOpen] = useState(false);
  const [isCameraScannerOpen, setIsCameraScannerOpen] = useState(false);
  const [isQuickActionsModalOpen, setIsQuickActionsModalOpen] = useState(false);

  // Close the "เพิ่มเติม" menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target as Node)) {
        setIsMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // A window opened by a shortcut covers the menu, so the menu must not stay open under it
  const hasOpenWindow =
    showPaymentModal ||
    !!completedOrder ||
    showQuickQrModal ||
    !!selectedCannabisProduct ||
    isQuickActionsModalOpen ||
    isShortcutsModalOpen ||
    isCameraScannerOpen ||
    isAddMenuModalOpen ||
    isManagerAuthForAddMenuOpen ||
    isOrderHistoryOpen ||
    isPromotionModalOpen;

  useEffect(() => {
    if (hasOpenWindow) setIsMoreMenuOpen(false);
  }, [hasOpenWindow]);

  // Keep the chosen category visible in the scrolling row (e.g. after Alt+n)
  useEffect(() => {
    categoryRowRef.current
      ?.querySelector('[aria-pressed="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selectedCategory]);

  const chooseFromMoreMenu = (e: React.MouseEvent, action: () => void) => {
    // Keyboard pick (detail 0): the item disappears, so return focus to its button.
    // Not after a mouse click, or a scanner's Enter would press the button.
    if (e.detail === 0) moreButtonRef.current?.focus();
    setIsMoreMenuOpen(false);
    action();
  };

  const handleOpenAddMenu = () => {
    if (currentUser?.role === 'cashier') {
      setIsManagerAuthForAddMenuOpen(true);
    } else {
      setIsAddMenuModalOpen(true);
    }
  };

  // Category row, also switched with Alt+1-9
  const categories = [
    { id: 'all', label: 'ทั้งหมด', icon: '', count: products.length },
    ...(businesses || [])
      .filter((b) => b.enabled)
      .map((b) => ({
        id: b.id,
        label: b.shortName || b.name,
        icon: b.icon || '📦',
        count: products.filter((p) => p.category === b.id).length,
      })),
  ];

  // Filter Products
  const filteredProducts = (products || []).filter((p) => {
    const matchesCategory = selectedCategory === 'all' || p.category === selectedCategory;
    const matchesSearch =
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.cannabisDetails?.strain?.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  // Calculate Cart Totals
  const subtotal = (cart || []).reduce((acc, item) => acc + item.price * item.quantity, 0);
  const totalDiscount = (cart || []).reduce((acc, item) => acc + item.discount, 0);
  const netTotal = (cart || []).reduce((acc, item) => acc + item.subtotal, 0);
  const taxAmount = (netTotal * shopSettings.vatPercent) / (100 + shopSettings.vatPercent);

  // Cannabis Items in Cart check
  const hasCannabisInCart = (cart || []).some((item) => item.category === 'cannabis');
  const totalCannabisWeightGrams = (cart || [])
    .filter((item) => item.category === 'cannabis')
    .reduce((acc, item) => acc + item.quantity, 0);

  // Keyboard shortcut event listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInputFocused =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      const isCtrlOrMeta = e.ctrlKey || e.metaKey;

      // 1. Checkout: Ctrl + Enter / Cmd + Enter
      if (isCtrlOrMeta && e.key === 'Enter') {
        e.preventDefault();
        if (showPaymentModal) return;
        if (cart.length === 0) {
          triggerShortcutToast('⚠️ กรุณาเลือกสินค้าลงตะกร้าก่อนชำระเงิน');
          return;
        }
        if (hasCannabisInCart && !ageVerified) {
          triggerShortcutToast('⚠️ กรุณายืนยันการตรวจสอบอายุ 20+ สำหรับกัญชา');
          return;
        }
        setShowPaymentModal(true);
        triggerShortcutToast('⚡ [Ctrl+Enter] เข้าสู่ขั้นตอนชำระเงิน (Checkout)');
        return;
      }

      // 2. Clear Cart: Ctrl + Delete / Ctrl + Backspace / Cmd + Delete / Cmd + Backspace
      if (isCtrlOrMeta && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault();
        if (cart.length > 0) {
          clearCart();
          triggerShortcutToast('🗑️ [Ctrl+Del] ล้างรายการในตะกร้าเรียบร้อย');
        } else {
          triggerShortcutToast('ℹ️ ตะกร้าสินค้าว่างอยู่แล้ว');
        }
        return;
      }

      // 3. Quick PromptPay QR: Ctrl + Q / Alt + Q
      if ((isCtrlOrMeta || e.altKey) && (e.key === 'q' || e.key === 'Q' || e.key === 'ๆ')) {
        e.preventDefault();
        if (cart.length === 0) {
          triggerShortcutToast('⚠️ กรุณาเลือกสินค้าลงตะกร้าก่อนสร้าง QR');
          return;
        }
        if (hasCannabisInCart && !ageVerified) {
          triggerShortcutToast('⚠️ กรุณายืนยันการตรวจสอบอายุ 20+ สำหรับกัญชา');
          return;
        }
        setShowQuickQrModal((prev) => !prev);
        triggerShortcutToast('📱 [Ctrl+Q] สแกน Thai QR PromptPay');
        return;
      }

      // 4. Focus Product Search: F2 / Ctrl+K / '/' (when not typing in an input)
      if (
        e.key === 'F2' ||
        (isCtrlOrMeta && (e.key === 'k' || e.key === 'K')) ||
        (!isInputFocused && e.key === '/')
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        triggerShortcutToast('🔍 [F2] ค้นหาเมนู / สินค้า');
        return;
      }

      // 5. Focus Barcode / SKU Scanner: F3 / Ctrl+B
      if (
        e.key === 'F3' ||
        (isCtrlOrMeta && (e.key === 'b' || e.key === 'B'))
      ) {
        e.preventDefault();
        barcodeInputRef.current?.focus();
        barcodeInputRef.current?.select();
        triggerShortcutToast('🏷️ [F3] สแกน Barcode / SKU');
        return;
      }

      // 6. Quick Actions Modal: F4 / Alt + Q / Ctrl + M
      if (
        e.key === 'F4' ||
        (e.altKey && (e.key === 'q' || e.key === 'Q' || e.key === 'ๆ')) ||
        (isCtrlOrMeta && (e.key === 'm' || e.key === 'M'))
      ) {
        e.preventDefault();
        setIsQuickActionsModalOpen((prev) => !prev);
        triggerShortcutToast('⚡ [F4] เมนูด่วนหน้าร้าน POS (Quick Actions)');
        return;
      }

      // 6.1 Select Customer: Alt + C
      if (
        (e.altKey && (e.key === 'c' || e.key === 'C'))
      ) {
        e.preventDefault();
        customerSelectRef.current?.focus();
        triggerShortcutToast('👤 [Alt+C] เลือกลูกค้า / สมาชิก');
        return;
      }

      // 7. Toggle Keyboard Shortcuts Help: F1 / '?' (when not in input)
      if (
        e.key === 'F1' ||
        (!isInputFocused && e.key === '?')
      ) {
        e.preventDefault();
        setIsShortcutsModalOpen((prev) => !prev);
        return;
      }

      // 8. Category Switching: Alt + 1-9
      if (e.altKey && ['1', '2', '3', '4', '5', '6', '7', '8', '9'].includes(e.key)) {
        e.preventDefault();
        const category = categories[parseInt(e.key, 10) - 1];
        if (category) {
          setSelectedCategory(category.id);
          triggerShortcutToast(`📂 [Alt+${e.key}] หมวด: ${`${category.icon} ${category.label}`.trim()}`);
        }
        return;
      }

      // 9. Escape key: Close open modals / blur focus
      if (e.key === 'Escape') {
        if (isMoreMenuOpen) {
          if (moreMenuRef.current?.contains(document.activeElement)) moreButtonRef.current?.focus();
          setIsMoreMenuOpen(false);
        } else if (isQuickActionsModalOpen) {
          setIsQuickActionsModalOpen(false);
        } else if (isShortcutsModalOpen) {
          setIsShortcutsModalOpen(false);
        } else if (showQuickQrModal) {
          setShowQuickQrModal(false);
        } else if (selectedCannabisProduct) {
          setSelectedCannabisProduct(null);
        } else if (isCameraScannerOpen) {
          setIsCameraScannerOpen(false);
        } else if (isAddMenuModalOpen) {
          setIsAddMenuModalOpen(false);
        } else if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    };
  }, [
    cart,
    showPaymentModal,
    hasCannabisInCart,
    ageVerified,
    isMoreMenuOpen,
    isQuickActionsModalOpen,
    isShortcutsModalOpen,
    showQuickQrModal,
    selectedCannabisProduct,
    isCameraScannerOpen,
    isAddMenuModalOpen,
    clearCart,
    businesses,
  ]);

  // Barcode Handler
  const handleScanCode = (code: string) => {
    const query = code.trim().toLowerCase();
    if (!query) return;
    const foundProduct = products.find(
      (p) => p.code.toLowerCase() === query
    );
    if (foundProduct) {
      if (foundProduct.category === 'cannabis') {
        setSelectedCannabisProduct(foundProduct);
        setSelectedLotId(foundProduct.cannabisDetails?.activeLotId || '');
      } else {
        addToCart(foundProduct, 1);
      }
      setIsCameraScannerOpen(false);
    } else {
      alert(`ไม่พบสินค้ารหัส Barcode / SKU: ${code}`);
    }
  };

  const handleBarcodeSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!barcodeInput.trim()) return;
    handleScanCode(barcodeInput);
    setBarcodeInput('');
  };

  const handleAddCannabisWithWeight = () => {
    if (!selectedCannabisProduct || customGramWeight <= 0) return;
    addToCart(selectedCannabisProduct, customGramWeight, selectedLotId);
    setSelectedCannabisProduct(null);
    setCustomGramWeight(1);
  };

  return (
    <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[calc(100vh-8rem)]">
      {/* LEFT & CENTER: Product Catalog & Category Nav (7 Cols) */}
      <div className="min-w-0 lg:col-span-7 flex flex-col gap-3">
        {/* Search, barcode scanner and secondary actions */}
        <div className="bg-white border border-slate-200 p-3 rounded-2xl flex flex-wrap items-center gap-2">
          {/* Search Input with Hotkey Ref */}
          <div className="relative flex-1 min-w-48">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              ref={searchInputRef}
              type="text"
              aria-label="ค้นหาสินค้า"
              placeholder="ค้นหาชื่อสินค้า, สายพันธุ์, รหัส"
              title="ค้นหาสินค้า (F2 หรือ /)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`${toolbarInput} pl-9 pr-3 sm:pr-11`}
            />
            <span className={inputKeyHint}>F2</span>
          </div>

          {/* Barcode Form with Hotkey Ref (own row where the column is narrow) */}
          <form
            onSubmit={handleBarcodeSearch}
            className="order-last w-full sm:order-none sm:w-auto lg:order-last lg:w-full xl:order-none xl:w-auto flex items-center gap-2"
          >
            <div className="relative flex-1 min-w-0 sm:flex-none sm:w-44 lg:flex-1 xl:flex-none">
              <Barcode className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={barcodeInputRef}
                type="text"
                aria-label="สแกน Barcode หรือ SKU"
                placeholder="สแกน Barcode"
                title="สแกน Barcode / SKU (F3)"
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                className={`${toolbarInput} pl-9 pr-3 sm:pr-10 font-mono placeholder:font-sans`}
              />
              <span className={inputKeyHint}>F3</span>
            </div>
            <button
              type="submit"
              className={`h-11 shrink-0 bg-emerald-600 hover:bg-emerald-700 text-white px-4 rounded-xl text-sm font-semibold transition cursor-pointer ${focusRing} focus-visible:ring-offset-2`}
            >
              สแกน
            </button>
            <button
              type="button"
              onClick={() => setIsCameraScannerOpen(true)}
              className={`w-11 h-11 shrink-0 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 flex items-center justify-center transition cursor-pointer ${focusRing}`}
              title="เปิดกล้องสแกน Barcode / QR Code"
              aria-label="เปิดกล้องสแกน Barcode / QR Code"
            >
              <Camera className="w-5 h-5" />
            </button>
          </form>

          {/* Secondary actions */}
          <div
            className="relative shrink-0"
            ref={moreMenuRef}
            onBlur={(e) => {
              // Focus moved to something outside the menu (e.g. Tab)
              if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setIsMoreMenuOpen(false);
            }}
          >
            <button
              ref={moreButtonRef}
              type="button"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur(); // a scanner's Enter must not press it again
                setIsMoreMenuOpen((open) => !open);
              }}
              className={`h-11 min-w-11 px-3 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 flex items-center justify-center gap-2 text-sm font-semibold transition cursor-pointer ${focusRing}`}
              title="เพิ่มเติม"
              aria-label="เพิ่มเติม"
              aria-expanded={isMoreMenuOpen}
            >
              <MoreHorizontal className="w-5 h-5" />
              <span className="hidden sm:inline">เพิ่มเติม</span>
            </button>

            {isMoreMenuOpen && (
              <div
                data-testid="more-menu"
                className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-1.5rem)] bg-white border border-slate-200 rounded-2xl shadow-xl p-2 space-y-0.5 z-30 animate-fadeIn"
              >
                <button
                  type="button"
                  onClick={(e) => chooseFromMoreMenu(e, () => setIsOrderHistoryOpen(true))}
                  className={moreMenuRow}
                  title="ประวัติบิล / คืนสินค้า / ขอเงินคืน (Refund)"
                >
                  <History className="w-4 h-4 shrink-0 text-slate-500" />
                  <span className="flex-1">ประวัติบิล/คืนสินค้า</span>
                  {currentUser?.role === 'cashier' && (
                    <span className={pinHint}>
                      <Lock className="w-3 h-3" /> PIN
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={(e) => chooseFromMoreMenu(e, () => setIsQuickActionsModalOpen(true))}
                  className={moreMenuRow}
                  title="เมนูด่วนหน้าร้าน POS (F4 / Alt+Q)"
                >
                  <Zap className="w-4 h-4 shrink-0 text-slate-500" />
                  <span className="flex-1">เมนูด่วน</span>
                  <span className="text-xs font-mono text-slate-500">F4</span>
                </button>

                <button
                  type="button"
                  onClick={(e) => chooseFromMoreMenu(e, handleOpenAddMenu)}
                  className={moreMenuRow}
                  title={currentUser?.role === 'cashier' ? 'เพิ่มเมนูใหม่ (ต้องใช้รหัส PIN ผู้จัดการอนุมัติ)' : 'เพิ่มเมนู / สินค้าใหม่พร้อมรูปภาพ'}
                >
                  <Plus className="w-4 h-4 shrink-0 text-slate-500" />
                  <span className="flex-1">เพิ่มเมนู</span>
                  {currentUser?.role === 'cashier' && (
                    <span className={pinHint}>
                      <Lock className="w-3 h-3" /> PIN
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={(e) => chooseFromMoreMenu(e, () => setIsShortcutsModalOpen(true))}
                  className={moreMenuRow}
                  title="ดูรายการคีย์ลัดทั้งหมด (F1 หรือ ?)"
                >
                  <Keyboard className="w-4 h-4 shrink-0 text-slate-500" />
                  <span className="flex-1">คีย์ลัด</span>
                  <span className="text-xs font-mono text-slate-500">F1</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Categories: a single row that scrolls sideways */}
        <div ref={categoryRowRef} data-testid="category-row" className="flex gap-2 overflow-x-auto p-1 -m-1 scroll-px-1">
          {categories.map((category, idx) => {
            const isSelected = selectedCategory === category.id;
            return (
              <button
                key={category.id}
                type="button"
                onClick={() => setSelectedCategory(category.id)}
                aria-pressed={isSelected}
                title={idx < 9 ? `Alt+${idx + 1}` : undefined}
                className={`h-11 shrink-0 whitespace-nowrap px-4 rounded-xl border flex items-center gap-2 text-sm font-semibold transition cursor-pointer ${focusRing} ${
                  isSelected
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {category.icon && <span aria-hidden="true">{category.icon}</span>}
                <span>{category.label}</span>
                <span className={`text-xs font-mono ${isSelected ? '' : 'text-slate-500'}`}>({category.count})</span>
              </button>
            );
          })}
        </div>

        {/* Product Catalog Grid */}
        <div className="flex-1 p-1 -mx-1 lg:overflow-y-auto lg:max-h-[calc(100vh-16rem)]">
          {filteredProducts.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
              <Package className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <p className="text-slate-500 text-sm font-medium">ไม่พบรายการสินค้าตรงกับคำค้นหา</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
              {filteredProducts.map((product) => {
                const isOutOfStock = product.status === 'out_of_stock' || product.stockQuantity <= 0;
                const isDisabled = product.status === 'disabled';
                const isUnavailable = isOutOfStock || isDisabled;

                return (
                  <button
                    key={product.id}
                    type="button"
                    data-testid="product-card"
                    disabled={isUnavailable}
                    onClick={(e) => {
                      // After a mouse click drop focus, so a scanner's Enter cannot add the item again
                      if (e.detail > 0) e.currentTarget.blur();
                      if (product.category === 'cannabis') {
                        setSelectedCannabisProduct(product);
                        setSelectedLotId(product.cannabisDetails?.activeLotId || '');
                      } else {
                        addToCart(product, 1);
                      }
                    }}
                    className={`group min-w-0 border border-slate-200 rounded-2xl overflow-hidden flex flex-col text-left transition ${focusRing} ${
                      isUnavailable
                        ? 'bg-slate-50 opacity-60 cursor-not-allowed'
                        : 'bg-white hover:border-emerald-500 hover:shadow-md cursor-pointer'
                    }`}
                  >
                    <ProductImage src={product.image} />

                    <span className="w-full flex-1 flex flex-col gap-1 p-3">
                      {/* Code & status badge */}
                      <span className="flex flex-wrap items-center justify-between gap-1">
                        <span className="text-xs font-mono text-slate-500">{product.code}</span>
                        {isDisabled ? (
                          <span className={`${badge} bg-slate-200 text-slate-700 border-slate-300`}>⚪ ระงับการขาย</span>
                        ) : isOutOfStock ? (
                          <span className={`${badge} bg-rose-50 text-rose-800 border-rose-200`}>🔴 สินค้าหมด</span>
                        ) : product.category === 'cannabis' ? (
                          <span className={`${badge} bg-emerald-50 text-emerald-700 border-emerald-200`}>
                            THC {product.cannabisDetails?.thcPercent}%
                          </span>
                        ) : product.category === 'kratom' ? (
                          <span className={`${badge} bg-blue-50 text-blue-700 border-blue-200`}>Batch อย.</span>
                        ) : product.category === 'food' ? (
                          <span className={`${badge} bg-amber-50 text-amber-700 border-amber-200`}>ครัวร้อน</span>
                        ) : null}
                      </span>

                      <span className="text-sm font-semibold leading-5 min-h-10 line-clamp-2 text-slate-900">
                        {product.name}
                      </span>
                      {product.cannabisDetails?.strain && (
                        <span className="block truncate text-xs font-medium text-emerald-800">
                          {product.cannabisDetails.strain}
                        </span>
                      )}
                      <span className="text-xs text-slate-500">
                        คงเหลือ:{' '}
                        <span
                          className={`font-semibold ${
                            product.stockQuantity < product.minStockAlert ? 'text-amber-800' : 'text-slate-700'
                          }`}
                        >
                          {product.stockQuantity} {product.stockUnit}
                        </span>
                      </span>

                      {/* Price & add (the whole card is the target) */}
                      <span className="mt-auto pt-2 flex items-center justify-between gap-2">
                        <span className="min-w-0">
                          <span className="text-base font-bold text-emerald-800">฿{product.price.toLocaleString()}</span>
                          <span className="text-xs text-slate-500"> /{product.stockUnit}</span>
                        </span>
                        <span
                          data-testid="add-icon"
                          aria-hidden="true"
                          className={`w-9 h-9 shrink-0 rounded-xl flex items-center justify-center transition ${
                            isUnavailable ? 'bg-slate-100 text-slate-400' : 'bg-emerald-600 group-hover:bg-emerald-700 text-white'
                          }`}
                        >
                          <Plus className="w-5 h-5" />
                        </span>
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT: Cart & Checkout Panel (5 Cols) */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-4 flex flex-col justify-between shadow-xs relative">
        {/* Cart Header */}
        <div>
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center space-x-2">
              <FileText className="w-5 h-5 text-emerald-600" />
              <h3 className="font-bold text-slate-900 text-sm">รายการขาย (Cart)</h3>
              <span className="bg-emerald-50 text-emerald-700 text-xs px-2 py-0.5 rounded-full border border-emerald-200 font-mono font-semibold">
                {cart.length} รายการ
              </span>
            </div>

            {/* Cart Header Actions */}
            <div className="flex items-center space-x-1.5">
              <button
                onClick={() => setIsPromotionModalOpen(true)}
                className={`text-xs font-semibold flex items-center space-x-1 px-2 py-1 rounded-lg border transition ${
                  appliedPromotions.length > 0
                    ? 'bg-amber-50 text-amber-700 border-amber-300 hover:bg-amber-100'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
                title="เลือกหรือใส่โค้ดโปรโมชั่น"
              >
                <Tag className="w-3.5 h-3.5 text-amber-600" />
                <span>โปรโมชั่น</span>
                {appliedPromotions.length > 0 && (
                  <span className="bg-amber-500 text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full">
                    {appliedPromotions.length}
                  </span>
                )}
              </button>

              {cart.length > 0 && (
                <button
                  onClick={clearCart}
                  className="text-xs text-rose-600 hover:text-rose-700 font-medium flex items-center space-x-1 bg-rose-50 hover:bg-rose-100 border border-rose-200 px-2 py-1 rounded-lg transition"
                  title="ล้างตะกร้าสินค้า (Ctrl + Delete)"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>ล้างตะกร้า</span>
                  <span className="text-[9px] font-mono bg-white border border-rose-300 text-rose-600 px-1 py-0.2 rounded hidden sm:inline">
                    Ctrl+Del
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Upsell Suggestion Banner */}
          {upsellSuggestions && upsellSuggestions.length > 0 && (
            <div className="my-2 bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 rounded-xl p-2.5 flex items-start space-x-2 text-xs">
              <Sparkles className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-bold text-amber-900 text-[11px]">ข้อเสนอสุดพิเศษ / โปรโมชั่นแนะนำ!</p>
                <p className="text-amber-800 text-[11px] mt-0.5 leading-snug">
                  {upsellSuggestions[0].message}
                </p>
              </div>
              <button
                onClick={() => setIsPromotionModalOpen(true)}
                className="text-[10px] bg-amber-600 hover:bg-amber-700 text-white font-bold px-2 py-1 rounded-lg transition shrink-0"
              >
                ดูโปร
              </button>
            </div>
          )}

          {/* Customer Selection */}
          <div className="my-3 flex items-center space-x-2 bg-slate-50 p-2 rounded-xl border border-slate-200 relative">
            <UserCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <select
              ref={customerSelectRef}
              value={selectedCustomer?.id || ''}
              onChange={(e) => {
                const found = customers.find((c) => c.id === e.target.value);
                setSelectedCustomer(found || null);
              }}
              className="bg-transparent text-slate-800 text-xs w-full focus:outline-none font-medium pr-8"
            >
              <option value="" className="bg-white">
                -- เลือกลูกค้า / สมาชิก (สะสมแต้ม) --
              </option>
              {(customers || []).map((c) => (
                <option key={c.id} value={c.id} className="bg-white">
                  {c.name} ({c.phone}) - {c.points} แต้ม
                </option>
              ))}
            </select>
            <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-mono text-slate-400 bg-white border border-slate-200 px-1 rounded pointer-events-none hidden sm:inline">
              F4
            </span>
          </div>

          {/* Cannabis Compliance Banner & Controls if Cannabis in Cart */}
          {hasCannabisInCart && (
            <div className="bg-emerald-50/90 border border-emerald-200 rounded-xl p-3 mb-3 text-xs space-y-2">
              <div className="flex items-center justify-between text-emerald-900 font-semibold">
                <span className="flex items-center gap-1">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  การควบคุมกัญชา 2569 (รวม {totalCannabisWeightGrams} g)
                </span>
                {totalCannabisWeightGrams > shopSettings.ageLimitCannabisGrams && (
                  <span className="text-amber-700 text-[10px] flex items-center gap-1 font-bold">
                    <AlertCircle className="w-3 h-3" /> เกิน {shopSettings.ageLimitCannabisGrams}g
                  </span>
                )}
              </div>

              {/* Age 20+ Checkbox */}
              <label className="flex items-center space-x-2 text-slate-700 cursor-pointer pt-1 border-t border-emerald-200/80">
                <input
                  type="checkbox"
                  checked={ageVerified}
                  onChange={(e) => setAgeVerified(e.target.checked)}
                  className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                />
                <span className="text-[11px] font-medium">
                  ยืนยันตรวจสอบบัตรประชาชน (อายุ 20 ปีขึ้นไป เเละไม่จำหน่ายแก่สตรีมีครรภ์)
                </span>
              </label>

              {/* Patient Note / Prescription Input */}
              <div className="pt-1 space-y-1">
                <input
                  type="text"
                  placeholder="เลขที่ใบสั่งจ่ายสมุนไพร / ใบรับรอง (ถ้ามี)"
                  value={prescriptionRef}
                  onChange={(e) => setPrescriptionRef(e.target.value)}
                  className="w-full bg-white text-slate-800 text-[11px] px-2.5 py-1.5 rounded border border-emerald-300 focus:outline-none placeholder-slate-400 font-mono"
                />
              </div>
            </div>
          )}

          {/* Cart Item List */}
          <div className="overflow-y-auto max-h-[220px] space-y-2 pr-1">
            {cart.length === 0 ? (
              <div className="text-center py-10 text-slate-400 text-xs">
                ยังไม่มีสินค้าในตะกร้า <br /> คลิกเลือกสินค้าจากฝั่งซ้ายเพื่อคิดเงิน
              </div>
            ) : (
              cart.map((item) => (
                <div
                  key={item.id}
                  className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs flex flex-col space-y-2"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <h5 className="font-semibold text-slate-800">{item.productName}</h5>
                      <div className="flex flex-wrap items-center gap-1 text-[10px] text-slate-500 mt-0.5">
                        <span>฿{item.price.toLocaleString()} /{item.unit}</span>
                        {item.lotNumber && (
                          <span className="text-emerald-700 font-mono bg-emerald-100 px-1 rounded border border-emerald-200 font-medium">
                            Lot: {item.lotNumber}
                          </span>
                        )}
                        {item.batchNo && (
                          <span className="text-blue-700 font-mono bg-blue-100 px-1 rounded border border-blue-200 font-medium">
                            Batch: {item.batchNo}
                          </span>
                        )}
                        {item.appliedPromotionName && (
                          <span className="text-amber-700 font-medium bg-amber-100 px-1.5 py-0.2 rounded-md border border-amber-300 flex items-center gap-0.5">
                            <Tag className="w-2.5 h-2.5" />
                            {item.appliedPromotionName}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      onClick={() => removeFromCart(item.id)}
                      className="text-slate-400 hover:text-rose-600 p-1 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Quantity & Discount Controls */}
                  <div className="flex items-center justify-between pt-1 border-t border-slate-200/60">
                    <div className="flex items-center space-x-1">
                      <button
                        onClick={() => updateCartQuantity(item.id, item.quantity - 1)}
                        className="w-6 h-6 bg-slate-200 hover:bg-slate-300 rounded text-slate-700 flex items-center justify-center font-bold"
                      >
                        -
                      </button>
                      <span className="px-2 font-mono font-bold text-slate-800">
                        {item.quantity} {item.unit}
                      </span>
                      <button
                        onClick={() => updateCartQuantity(item.id, item.quantity + 1)}
                        className="w-6 h-6 bg-slate-200 hover:bg-slate-300 rounded text-slate-700 flex items-center justify-center font-bold"
                      >
                        +
                      </button>
                    </div>

                    <div className="text-right">
                      {item.discount > 0 && (
                        <div className="text-[10px] text-rose-600 line-through">
                          ฿{(item.price * item.quantity).toLocaleString()}
                        </div>
                      )}
                      <span className="font-bold text-emerald-700 text-sm">
                        ฿{item.subtotal.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Cart Totals & Checkout Trigger */}
        <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
          <div className="space-y-1 text-xs text-slate-600">
            <div className="flex justify-between">
              <span>ราคารวม (Subtotal):</span>
              <span className="font-mono text-slate-800 font-semibold">฿{subtotal.toLocaleString()}</span>
            </div>
            {totalDiscount > 0 && (
              <div className="flex justify-between text-rose-600 font-medium">
                <span>ส่วนลด (Discount):</span>
                <span className="font-mono">-฿{totalDiscount.toLocaleString()}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-500 text-[11px]">
              <span>ภาษีมูลค่าเพิ่ม VAT ({shopSettings.vatPercent}%):</span>
              <span className="font-mono">฿{taxAmount.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-base font-extrabold text-slate-900 pt-2 border-t border-slate-200">
              <span>ยอดรวมสุทธิ (NET TOTAL):</span>
              <span className="text-emerald-700 font-mono text-lg">
                ฿{netTotal.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Quick Payment Action Buttons with Hotkey Badges */}
          <div className="pt-2 grid grid-cols-5 gap-2">
            <button
              disabled={cart.length === 0 || (hasCannabisInCart && !ageVerified)}
              onClick={() => setShowQuickQrModal(true)}
              className={`col-span-2 py-3 rounded-xl font-bold text-xs flex items-center justify-center space-x-1.5 border transition relative ${
                cart.length === 0 || (hasCannabisInCart && !ageVerified)
                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed border-slate-200'
                  : 'bg-blue-50 text-blue-700 border-blue-300 hover:bg-blue-100 shadow-2xs'
              }`}
              title="แสดง QR พร้อมเพย์สำหรับให้ลูกค้าสแกน (Ctrl + Q)"
            >
              <QrCode className="w-4 h-4 text-blue-600" />
              <span>QR พร้อมเพย์</span>
              <span className="text-[9px] font-mono bg-white/90 border border-blue-300 text-blue-700 px-1 py-0.2 rounded shadow-2xs">
                Ctrl+Q
              </span>
            </button>

            <button
              disabled={cart.length === 0 || (hasCannabisInCart && !ageVerified)}
              onClick={() => setShowPaymentModal(true)}
              className={`col-span-3 py-3 rounded-xl font-bold text-sm flex items-center justify-center space-x-2 shadow-sm transition ${
                cart.length === 0 || (hasCannabisInCart && !ageVerified)
                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-md'
              }`}
              title="เข้าสู่ขั้นตอนชำระเงิน (Ctrl + Enter)"
            >
              <DollarSign className="w-5 h-5" />
              <span>ชำระเงิน (Checkout)</span>
              <span className="text-[10px] font-mono bg-emerald-700 text-emerald-100 border border-emerald-500 px-1.5 py-0.5 rounded shadow-2xs">
                Ctrl+↵
              </span>
              <ArrowRight className="w-4 h-4 ml-0.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Floating Hotkey Feedback Toast */}
      {shortcutToast && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900/95 text-white px-4 py-2.5 rounded-2xl shadow-2xl border border-slate-700 backdrop-blur-md flex items-center space-x-2 text-xs font-semibold animate-in fade-in slide-in-from-bottom-3 duration-200">
          <Keyboard className="w-4 h-4 text-emerald-400" />
          <span>{shortcutToast}</span>
        </div>
      )}

      {/* Keyboard Shortcuts Reference Modal (F1 / ?) */}
      {isShortcutsModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 p-6 max-w-lg w-full text-slate-800 shadow-2xl space-y-4 my-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2.5">
                <div className="w-9 h-9 bg-emerald-50 text-emerald-700 rounded-xl flex items-center justify-center border border-emerald-200">
                  <Keyboard className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-base">
                    คีย์ลัดหน้าจอขาย (POS Keyboard Hotkeys)
                  </h3>
                  <p className="text-slate-500 text-xs">
                    กดคีย์ลัดบนแป้นพิมพ์เพื่อความรวดเร็วในการขายหน้าร้าน
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsShortcutsModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 font-bold text-lg p-1.5 rounded-xl hover:bg-slate-100 transition"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                <span className="font-medium text-slate-700">ชำระเงิน (Checkout)</span>
                <span className="font-mono font-bold bg-emerald-600 text-white px-2 py-0.5 rounded shadow-2xs text-[11px]">
                  Ctrl + Enter
                </span>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                <span className="font-medium text-slate-700">ล้างตะกร้า (Clear Cart)</span>
                <span className="font-mono font-bold bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 rounded shadow-2xs text-[11px]">
                  Ctrl + Del
                </span>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                <span className="font-medium text-slate-700">Thai QR PromptPay</span>
                <span className="font-mono font-bold bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded shadow-2xs text-[11px]">
                  Ctrl + Q
                </span>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                <span className="font-medium text-slate-700">ค้นหาเมนู / สินค้า</span>
                <span className="font-mono font-bold bg-white text-slate-800 border border-slate-300 px-2 py-0.5 rounded shadow-2xs text-[11px]">
                  F2 หรือ /
                </span>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                <span className="font-medium text-slate-700">สแกน Barcode / SKU</span>
                <span className="font-mono font-bold bg-white text-slate-800 border border-slate-300 px-2 py-0.5 rounded shadow-2xs text-[11px]">
                  F3 หรือ Ctrl+B
                </span>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                <span className="font-medium text-slate-700">เมนูด่วน (Quick Actions)</span>
                <span className="font-mono font-bold bg-amber-500 text-white px-2 py-0.5 rounded shadow-2xs text-[11px]">
                  F4 หรือ Alt+Q
                </span>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                <span className="font-medium text-slate-700">เลือกลูกค้า / สมาชิก</span>
                <span className="font-mono font-bold bg-white text-slate-800 border border-slate-300 px-2 py-0.5 rounded shadow-2xs text-[11px]">
                  Alt + C
                </span>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                <span className="font-medium text-slate-700">สลับหมวดหมู่สินค้า</span>
                <span className="font-mono font-bold bg-white text-slate-800 border border-slate-300 px-2 py-0.5 rounded shadow-2xs text-[11px]">
                  Alt + 1..5
                </span>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                <span className="font-medium text-slate-700">ปิดหน้าต่าง / ยกเลิก</span>
                <span className="font-mono font-bold bg-white text-slate-800 border border-slate-300 px-2 py-0.5 rounded shadow-2xs text-[11px]">
                  Esc
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-[11px] text-slate-500">
                💡 รองรับทั้ง Windows (Ctrl) และ macOS (Cmd)
              </span>
              <button
                onClick={() => setIsShortcutsModalOpen(false)}
                className="px-4 py-2 bg-slate-900 text-white font-bold text-xs rounded-xl shadow-xs hover:bg-slate-800 transition"
              >
                เข้าใจแล้ว (Esc)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cannabis Weight Picker Modal */}
      {selectedCannabisProduct && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 text-slate-800 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2">
                <Leaf className="w-5 h-5 text-emerald-600" />
                <h3 className="font-bold text-sm text-slate-900">
                  ระบุน้ำหนักกัญชาช่อดอก (Grams)
                </h3>
              </div>
              <button
                onClick={() => setSelectedCannabisProduct(null)}
                className="text-slate-400 hover:text-slate-700 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              <div>
                <h4 className="font-bold text-emerald-800 text-sm">
                  {selectedCannabisProduct.name}
                </h4>
                <p className="text-slate-500">
                  สายพันธุ์: {selectedCannabisProduct.cannabisDetails?.strain} (THC{' '}
                  {selectedCannabisProduct.cannabisDetails?.thcPercent}%)
                </p>
                <p className="text-slate-500">
                  ราคา: ฿{selectedCannabisProduct.price}/กรัม | สต็อกคงเหลือ:{' '}
                  {selectedCannabisProduct.stockQuantity}g
                </p>
              </div>

              {/* Lot Selection */}
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  เลือก Lot การรับเข้า (Compliance Lot):
                </label>
                <select
                  value={selectedLotId}
                  onChange={(e) => setSelectedLotId(e.target.value)}
                  className="w-full bg-slate-50 text-slate-800 p-2 rounded-xl border border-slate-200 text-xs font-medium"
                >
                  {(cannabisLots || [])
                    .filter((l) => l.productId === selectedCannabisProduct.id)
                    .map((lot) => (
                      <option key={lot.id} value={lot.lotNumber}>
                        Lot: {lot.lotNumber} | COA: {lot.coaNumber} (เหลือ {lot.remainingWeightGrams}g)
                      </option>
                    ))}
                </select>
              </div>

              {/* Quick Weight Presets */}
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  เลือกน้ำหนักด่วน (Quick Presets):
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {[1, 2, 3.5, 5, 10].map((gram) => (
                    <button
                      key={gram}
                      onClick={() => setCustomGramWeight(gram)}
                      className={`py-2 rounded-xl border text-xs font-bold transition ${
                        customGramWeight === gram
                          ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {gram} g
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Input */}
              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  ระบุน้ำหนักตามชั่งจริง (กรัม):
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  max={selectedCannabisProduct.stockQuantity}
                  value={customGramWeight}
                  onChange={(e) => setCustomGramWeight(parseFloat(e.target.value) || 0)}
                  className="w-full bg-slate-50 text-slate-900 text-base font-mono p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:bg-white focus:border-emerald-500 font-bold"
                />
              </div>

              {/* Calculated Price */}
              <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200 flex justify-between items-center text-sm">
                <span className="text-slate-700 font-medium">รวมราคากัญชาช่อดอก:</span>
                <span className="font-extrabold text-emerald-800 text-base font-mono">
                  ฿{(selectedCannabisProduct.price * customGramWeight).toLocaleString()}
                </span>
              </div>
            </div>

            <div className="mt-6 flex justify-end space-x-2">
              <button
                onClick={() => setSelectedCannabisProduct(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl border border-slate-200"
              >
                ยกเลิก
              </button>
              <button
                onClick={handleAddCannabisWithWeight}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-md"
              >
                เพิ่มลงตะกร้า ({customGramWeight} g)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Payment Processing Modal */}
      {showPaymentModal && (
        <PaymentModal
          onClose={() => setShowPaymentModal(false)}
          onSuccess={(order) => {
            setShowPaymentModal(false);
            setCompletedOrder(order);
          }}
          customer={selectedCustomer}
          patientMedicalNote={patientNote}
          prescriptionRef={prescriptionRef}
        />
      )}

      {/* Receipt Modal */}
      {completedOrder && (
        <ReceiptModal
          order={completedOrder}
          onClose={() => setCompletedOrder(null)}
        />
      )}

      {/* Add Menu Modal */}
      <AddEditProductModal
        isOpen={isAddMenuModalOpen}
        onClose={() => setIsAddMenuModalOpen(false)}
      />

      {/* Standalone Quick PromptPay QR Modal */}
      {showQuickQrModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 p-5 max-w-md w-full text-slate-800 shadow-2xl relative space-y-4 my-auto">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2">
                <QrCode className="w-5 h-5 text-blue-600" />
                <h3 className="font-extrabold text-slate-900 text-base">
                  สแกนชำระเงิน Thai QR PromptPay
                </h3>
              </div>
              <button
                onClick={() => setShowQuickQrModal(false)}
                className="text-slate-400 hover:text-slate-700 font-bold text-lg p-1 rounded-lg"
              >
                ✕
              </button>
            </div>

            <PromptPayQRCard
              amount={netTotal}
              promptPayId={shopSettings.promptPayId || shopSettings.taxId || '0105568192083'}
              merchantName={shopSettings.promptPayName || shopSettings.shopName}
              refNo={quickQrRefNo}
              onRefNoChange={setQuickQrRefNo}
            />

            <div className="pt-2 flex justify-between space-x-2">
              <button
                onClick={() => setShowQuickQrModal(false)}
                className="w-1/3 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition"
              >
                ปิดหน้าจอ
              </button>
              <button
                onClick={() => {
                  setShowQuickQrModal(false);
                  setShowPaymentModal(true);
                }}
                className="w-2/3 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center justify-center space-x-1 shadow-md transition"
              >
                <span>ไปที่หน้าชำระเงินหลัก</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Camera Scanner Modal for POS */}
      <CameraScannerModal
        isOpen={isCameraScannerOpen}
        onClose={() => setIsCameraScannerOpen(false)}
        onScan={handleScanCode}
        title="สแกน Barcode / SKU สินค้าด้วยกล้อง"
        description="ส่องกล้องไปที่รหัส Barcode สินค้าเพื่อเพิ่มลงตะกร้าขายอัตโนมัติ"
        sampleCodes={products.slice(0, 4).map((p) => ({
          code: p.code,
          label: p.name,
        }))}
      />

      {/* Promotion Select / Code Modal */}
      <PromotionSelectModal
        isOpen={isPromotionModalOpen}
        onClose={() => setIsPromotionModalOpen(false)}
      />

      {/* Order History & Returns / Refunds Modal */}
      <OrderHistoryReturnsModal
        isOpen={isOrderHistoryOpen}
        onClose={() => setIsOrderHistoryOpen(false)}
      />

      {/* Quick Actions Modal (F4 / Quick Actions Hub) */}
      <QuickActionsModal
        isOpen={isQuickActionsModalOpen}
        onClose={() => setIsQuickActionsModalOpen(false)}
        onOpenOrderHistory={() => setIsOrderHistoryOpen(true)}
        onOpenPromotionModal={() => setIsPromotionModalOpen(true)}
        onOpenAddMenu={handleOpenAddMenu}
        onOpenCameraScanner={() => setIsCameraScannerOpen(true)}
        onOpenQuickQr={() => setShowQuickQrModal(true)}
        onOpenShortcuts={() => setIsShortcutsModalOpen(true)}
      />

      {/* Manager Authorization for Cashier Adding Menu */}
      <ManagerAuthModal
        isOpen={isManagerAuthForAddMenuOpen}
        onClose={() => setIsManagerAuthForAddMenuOpen(false)}
        onSuccess={() => {
          setIsAddMenuModalOpen(true);
        }}
        actionTitle="อนุมัติสร้างสินค้า / แก้ไขราคา (Product Authorization)"
        actionDescription="ตามกฎข้อที่ 1: แคชเชียร์ห้ามแก้ไขราคาสินค้าหรือสร้างสินค้าใหม่ ยกเว้นได้รับอนุมัติจากผู้จัดการร้าน"
        requiredRoleLabel="ผู้จัดการร้าน (Manager) หรือ Admin"
      />
    </div>
  );
};
