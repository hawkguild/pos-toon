import React, { useState, useRef, useEffect } from 'react';
import { usePOS } from '../context/POSContext';
import { useTheme } from '../context/ThemeContext';
import { ThemeSelectorModal } from './common/ThemeSelectorModal';
import { ManagerAuthModal } from './common/ManagerAuthModal';
import { UserAvatar } from './common/UserAvatar';
import {
  Store,
  ShieldAlert,
  RotateCcw,
  Volume2,
  ChevronDown,
  Info,
  LogOut,
  ShoppingCart,
  Leaf,
  Coffee,
  Package,
  Truck,
  Sprout,
  Users,
  UserCog,
  ShieldCheck,
  FileSpreadsheet,
  Settings,
  Check,
  Menu,
  Palette,
  Lock,
  Sun,
  Moon,
  Tag,
  X,
} from 'lucide-react';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ activeTab, setActiveTab }) => {
  const {
    currentUser,
    users,
    shopSettings,
    resetToDemoData,
    logout,
    isCloudSynced,
    isSyncing,
    pendingSyncCount,
    lastSyncTime,
  } = usePOS();
  const { activeTheme, isDarkMode, toggleDarkMode } = useTheme();
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [showResetAuth, setShowResetAuth] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowUserDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const navigationMenus = [
    { id: 'pos', label: 'หน้าหลัก POS (ขายสินค้า)', icon: ShoppingCart, badge: 'ขายสินค้า' },
    { id: 'cannabis', label: 'กัญชา (Compliance)', icon: Leaf, badge: '2569' },
    { id: 'kratom', label: 'น้ำกระท่อม (Batch)', icon: Coffee, badge: 'สูตรต้ม' },
    { id: 'inventory', label: 'คลังสินค้า (Stock)', icon: Package },
    { id: 'sources', label: 'แหล่งที่มาวัตถุดิบ (Origins)', icon: Sprout, badge: 'Trace' },
    { id: 'suppliers', label: 'ซัพพลายเออร์', icon: Truck },
    { id: 'customers', label: 'สมาชิก & ผู้ป่วย', icon: Users },
    { id: 'promotions', label: 'โปรโมชั่น & ส่วนลด', icon: Tag, badge: 'โปรโมชั่น' },
    { id: 'users', label: 'ผู้ใช้งานระบบ', icon: UserCog, badge: 'Admin' },
    { id: 'audit', label: 'Audit Trail', icon: ShieldCheck },
    { id: 'reports', label: 'รายงาน & บัญชี', icon: FileSpreadsheet },
    { id: 'settings', label: 'ตั้งค่าร้านค้า', icon: Settings, badge: 'แอดมิน' },
  ];

  const currentMenu = navigationMenus.find((m) => m.id === activeTab) || navigationMenus[0];

  const getRoleLabel = (role: string) => {
    switch (role) {
      case 'super_admin':
        return 'Super Admin';
      case 'manager':
        return 'ผู้จัดการ (Manager)';
      case 'cashier':
        return 'แคชเชียร์ (Cashier)';
      case 'warehouse':
        return 'คลังสินค้า (Warehouse)';
      case 'kitchen':
        return 'พ่อครัว (Kitchen)';
      default:
        return role;
    }
  };

  const syncStatus = isSyncing
    ? {
        label: `กำลังซิงค์... (${pendingSyncCount})`,
        title: `กำลังซิงค์ข้อมูล ${pendingSyncCount} รายการลง Supabase...`,
        dot: 'bg-sky-500 animate-pulse',
      }
    : isCloudSynced
    ? {
        label: 'เรียลไทม์ ซิงค์แล้ว',
        title: lastSyncTime ? `ซิงค์กับ Supabase ล่าสุดเมื่อ ${lastSyncTime}` : 'เชื่อมต่อระบบ Cloud เรียบร้อย',
        dot: 'bg-emerald-500',
      }
    : {
        label: 'กำลังเชื่อมต่อ Cloud...',
        title: 'กำลังเชื่อมต่อ Cloud...',
        dot: 'bg-amber-500 animate-pulse',
      };

  const focusRing = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500';
  const menuRow = `w-full min-h-11 px-3 rounded-xl flex items-center gap-3 text-sm font-medium text-left transition cursor-pointer ${focusRing}`;

  return (
    <header
      data-busy={showUserDropdown || showThemeModal || showInfoModal || showResetAuth || undefined}
      className={`bg-white text-slate-800 border-b border-slate-200 sticky top-0 z-40 ${
        activeTab === 'pos' ? 'print:hidden' : ''
      }`}
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center gap-2 sm:gap-3">
        {/* Logo & Store Title */}
        <button
          onClick={() => setActiveTab('pos')}
          className={`w-10 h-10 shrink-0 rounded-xl bg-emerald-600 hover:bg-emerald-700 flex items-center justify-center transition cursor-pointer ${focusRing}`}
          title="หน้าหลัก POS (ขายสินค้า)"
          aria-label="หน้าหลัก POS (ขายสินค้า)"
        >
          <Store className="w-5 h-5 text-white" />
        </button>
        <h1 className="flex-1 min-w-0 flex font-bold text-base sm:text-lg text-slate-900">
          <button
            onClick={() => setActiveTab('pos')}
            className={`h-10 max-w-full truncate rounded-lg text-left cursor-pointer ${focusRing}`}
            title={shopSettings.shopName || 'THAI MULTI BUSINESS POS'}
          >
            {shopSettings.shopName || 'THAI MULTI BUSINESS POS'}
          </button>
        </h1>

        {/* Cloud status (dot only on small screens) */}
        <div
          role="status"
          title={syncStatus.title}
          className="shrink-0 flex items-center gap-2 p-1 sm:px-3 sm:py-1.5 rounded-full sm:border border-slate-200 text-xs font-medium text-slate-600"
        >
          <span className={`w-2.5 h-2.5 rounded-full ${syncStatus.dot}`} />
          <span className="sr-only sm:not-sr-only">{syncStatus.label}</span>
        </div>

        {/* Info Trigger */}
        <button
          onClick={() => setShowInfoModal(true)}
          className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 transition cursor-pointer ${focusRing}`}
          title="ข้อมูลการรองรับกฎหมาย 2569"
          aria-label="ข้อมูลการรองรับกฎหมาย 2569"
        >
          <Info className="w-5 h-5" />
        </button>

        {/* LOGGED-IN USER & MAIN MENU DROPDOWN CONTAINER */}
        <div className="relative shrink-0" ref={dropdownRef}>
          <button
            onClick={() => setShowUserDropdown(!showUserDropdown)}
            className={`h-11 flex items-center gap-2 pl-1.5 pr-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 transition text-left cursor-pointer ${focusRing}`}
            aria-label={`เมนูผู้ใช้: ${currentUser.name}`}
            aria-expanded={showUserDropdown}
          >
            <UserAvatar
              src={currentUser.avatar}
              className="w-8 h-8 rounded-lg object-cover bg-slate-200"
            />
            <span className="hidden md:block max-w-40">
              <span className="block truncate text-xs font-bold text-slate-900">{currentUser.name}</span>
              <span className="block truncate text-xs text-slate-500">{currentMenu.label}</span>
            </span>
            <Menu className="w-5 h-5 text-slate-600 md:hidden" />
            <ChevronDown
              className={`hidden md:block w-4 h-4 text-slate-500 transition-transform ${showUserDropdown ? 'rotate-180' : ''}`}
            />
          </button>

          {/* MAIN MENU & USER DROPDOWN PANEL */}
          {showUserDropdown && (
            <div
              data-testid="user-menu"
              className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-1.5rem)] max-h-[calc(100dvh-5rem)] overflow-y-auto overscroll-contain bg-white rounded-2xl shadow-xl border border-slate-200 p-2 z-50 text-slate-800 animate-fadeIn"
            >
              <div className="flex items-center gap-3 px-3 pt-2 pb-3 border-b border-slate-100">
                <UserAvatar
                  src={currentUser.avatar}
                  className="w-10 h-10 rounded-xl object-cover bg-slate-200"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900">{currentUser.name}</p>
                  <p className="truncate text-xs text-slate-500">{getRoleLabel(currentUser.role)}</p>
                </div>
              </div>

              {/* MAIN NAVIGATION MENU SECTION */}
              <nav className="py-2 space-y-0.5 border-b border-slate-100">
                <p className="px-3 py-1 text-xs font-bold text-slate-500">เมนูหลักระบบ</p>
                {navigationMenus.map((menu) => {
                  const Icon = menu.icon;
                  const isActive = activeTab === menu.id;
                  const isCashier = currentUser?.role === 'cashier';
                  const isRestricted = isCashier && ['inventory', 'users', 'reports', 'settings'].includes(menu.id);

                  return (
                    <button
                      key={menu.id}
                      onClick={() => {
                        setActiveTab(menu.id);
                        setShowUserDropdown(false);
                      }}
                      aria-current={isActive ? 'page' : undefined}
                      className={`${menuRow} ${
                        isActive ? 'bg-emerald-600 text-white' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? '' : 'text-slate-500'}`} />
                      <span className="flex-1">{menu.label}</span>
                      {isRestricted ? (
                        <span className="shrink-0 text-xs px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 flex items-center gap-1">
                          <Lock className="w-3 h-3" />
                          <span>ขออนุมัติ</span>
                        </span>
                      ) : menu.badge && !isActive ? (
                        <span className="shrink-0 text-xs text-slate-500">{menu.badge}</span>
                      ) : null}
                      {isActive && <Check className="w-4 h-4 shrink-0" />}
                    </button>
                  );
                })}
              </nav>

              {/* USER ROLE SWITCHER SECTION */}
              <div className="py-2 border-b border-slate-100">
                <p className="px-3 py-1 text-xs font-bold text-slate-500">สลับผู้ใช้งาน (ต้องเข้าสู่ระบบใหม่)</p>
                <div className="grid grid-cols-2 gap-1.5 px-1">
                  {(users || []).map((u) => (
                    <button
                      key={u.id}
                      onClick={() => {
                        setShowUserDropdown(false);
                        // another account needs its own password or PIN
                        if (u.id !== currentUser.id) logout();
                      }}
                      aria-pressed={currentUser.id === u.id}
                      className={`min-w-0 min-h-12 p-2 rounded-xl border flex items-center gap-2 text-left transition cursor-pointer hover:bg-slate-100 ${focusRing} ${
                        currentUser.id === u.id ? 'border-emerald-600 ring-1 ring-emerald-600' : 'border-slate-200'
                      }`}
                    >
                      <UserAvatar src={u.avatar} className="w-6 h-6 shrink-0 rounded-full object-cover bg-slate-200" />
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-medium text-slate-800">{u.name}</span>
                        <span className="block text-xs text-slate-500 capitalize">{u.role}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* BOTTOM UTILITY ACTIONS */}
              <div className="pt-2 space-y-0.5">
                <button
                  onClick={() => {
                    toggleDarkMode();
                    setShowUserDropdown(false);
                  }}
                  className={`${menuRow} text-slate-700 hover:bg-slate-100`}
                >
                  {isDarkMode ? <Sun className="w-4 h-4 text-slate-500" /> : <Moon className="w-4 h-4 text-slate-500" />}
                  <span>{isDarkMode ? 'สลับเป็นโหมดสว่าง' : 'สลับเป็นโหมดมืด'}</span>
                </button>

                <button
                  onClick={() => {
                    setShowUserDropdown(false);
                    setShowThemeModal(true);
                  }}
                  className={`${menuRow} text-slate-700 hover:bg-slate-100`}
                >
                  <Palette className="w-4 h-4 text-slate-500" />
                  <span className="flex-1">เปลี่ยนธีมสีประจำร้าน (5 แบบ)</span>
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: activeTheme.primaryColor }} />
                </button>

                <button
                  role="switch"
                  aria-checked={soundEnabled}
                  onClick={() => setSoundEnabled(!soundEnabled)}
                  className={`${menuRow} text-slate-700 hover:bg-slate-100`}
                >
                  <Volume2 className="w-4 h-4 text-slate-500" />
                  <span className="flex-1">เสียงการแจ้งเตือน</span>
                  <span
                    className={`w-9 h-5 p-0.5 rounded-full flex transition ${
                      soundEnabled ? 'bg-emerald-600 justify-end' : 'bg-slate-300 justify-start'
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full bg-[#fff]" />
                  </span>
                </button>

                <button
                  onClick={() => {
                    setShowUserDropdown(false);
                    setShowResetAuth(true);
                  }}
                  className={`${menuRow} text-slate-700 hover:bg-slate-100`}
                >
                  <RotateCcw className="w-4 h-4 text-slate-500" />
                  <span>รีเซ็ตข้อมูลสาธิต</span>
                </button>

                <button
                  onClick={() => {
                    setShowUserDropdown(false);
                    logout();
                  }}
                  className={`${menuRow} text-rose-800 hover:bg-slate-100`}
                >
                  <LogOut className="w-4 h-4" />
                  <span>ออกจากระบบ</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <ManagerAuthModal
        isOpen={showResetAuth}
        onClose={() => setShowResetAuth(false)}
        onSuccess={() => {
          if (confirm('คุณต้องการรีเซ็ตข้อมูลตัวอย่างย้อนกลับเป็นค่าเริ่มต้นหรือไม่?')) {
            resetToDemoData();
          }
        }}
        actionTitle="ขออนุมัติรีเซ็ตข้อมูลสาธิต"
      />

      {/* Theme Selector Modal */}
      <ThemeSelectorModal isOpen={showThemeModal} onClose={() => setShowThemeModal(false)} />

      {/* Compliance Info Modal */}
      {showInfoModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full max-h-[calc(100dvh-2rem)] overflow-y-auto p-6 text-slate-800 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center space-x-2">
                <ShieldAlert className="w-6 h-6 text-emerald-600" />
                <h3 className="font-bold text-lg text-slate-900">ข้อกำหนดกฎหมายกัญชาและกระท่อม ปี 2569</h3>
              </div>
              <button
                onClick={() => setShowInfoModal(false)}
                className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center text-slate-400 hover:bg-slate-100 cursor-pointer ${focusRing}`}
                aria-label="ปิด"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs text-slate-600 leading-relaxed">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1">
                <p>
                  ใบอนุญาตสมุนไพร:{' '}
                  <span className="font-mono font-semibold text-slate-900">{shopSettings.cannabisLicenseNo}</span>
                </p>
                <p>
                  อย. กระท่อม:{' '}
                  <span className="font-mono font-semibold text-slate-900">{shopSettings.kratomFdaNo}</span>
                </p>
                <p className="font-semibold text-emerald-800">B.E. 2569 Compliant</p>
              </div>

              <div className="bg-emerald-50/80 p-3 rounded-xl border border-emerald-200 text-emerald-950">
                <p className="font-semibold text-emerald-800 mb-1">🌿 1. กัญชา (สมุนไพรควบคุม):</p>
                <p>
                  ตามประกาศกฎหมายปี 2569 ช่อดอกกัญชาจัดเป็น “สมุนไพรควบคุม”
                  การจำหน่ายต้องเก็บข้อมูล Lot, COA, ใบอนุญาตผู้จำหน่าย, ประวัติการรับจ่าย (Stock Audit Trail)
                  และไม่อนุญาตให้จัดส่งออนไลน์หรือจำหน่ายแก่ผู้มีอายุต่ำกว่า 20 ปี/สตรีมีครรภ์
                </p>
              </div>

              <div className="bg-blue-50/80 p-3 rounded-xl border border-blue-200 text-blue-950">
                <p className="font-semibold text-blue-800 mb-1">🥤 2. น้ำกระท่อม (ข้อกำหนด อย.):</p>
                <p>
                  การจำหน่ายน้ำกระท่อมต้องมีการบันทึกสูตรผสม (Recipe) และเลข Batch
                  ในการผลิตแต่ละครั้ง พร้อมพิมพ์ข้อความเตือนบนฉลากตามที่ อย. กำหนดอย่างเคร่งครัด
                </p>
              </div>

              <div className="bg-amber-50/80 p-3 rounded-xl border border-amber-200 text-amber-950">
                <p className="font-semibold text-amber-800 mb-1">📦 3. ระบบตัดสต็อกและวัตถุดิบอัตโนมัติ:</p>
                <p>
                  ระบบจะทำการตัดสต็อกวัตถุดิบรายรายการตามบิลขายโดยอัตโนมัติ
                  พร้อมระบบตรวจสอบความถูกต้อง ตรวจสอบย้อนกลับ (Traceability) และแจ้งเตือนสต็อกต่ำ
                </p>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setShowInfoModal(false)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-4 py-2 rounded-xl text-xs transition shadow-md cursor-pointer"
              >
                รับทราบและเข้าใจ
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};

