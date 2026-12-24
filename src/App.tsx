import React, { useState } from 'react';
import { POSProvider, usePOS } from './context/POSContext';
import { ThemeProvider } from './context/ThemeContext';
import { Navbar } from './components/Navbar';
import { NavigationTabs } from './components/NavigationTabs';
import { POSTerminal } from './components/pos/POSTerminal';
import { CannabisManager } from './components/cannabis/CannabisManager';
import { KratomManager } from './components/kratom/KratomManager';
import { InventoryManager } from './components/inventory/InventoryManager';
import { RawMaterialSourceManager } from './components/sources/RawMaterialSourceManager';
import { SupplierManager } from './components/suppliers/SupplierManager';
import { CustomerManager } from './components/customers/CustomerManager';
import { PromotionManager } from './components/promotions/PromotionManager';
import { UserManager } from './components/users/UserManager';
import { AuditLogViewer } from './components/audit/AuditLogViewer';
import { ReportsDashboard } from './components/reports/ReportsDashboard';
import { SettingsManager } from './components/settings/SettingsManager';
import { LoginScreen } from './components/auth/LoginScreen';

// An open window marked data-print-window is printed alone: the page behind it leaves the print layout
const PRINT_WINDOW_ROOT =
  'print:has-[[data-print-window]]:block print:has-[[data-print-window]]:min-h-0 print:has-[[data-print-window]]:[&>:not(main)]:hidden';
const PRINT_WINDOW_MAIN =
  'print:has-[[data-print-window]]:p-0 print:has-[[data-print-window]]:overflow-visible print:has-[[data-print-window]]:[&>*]:p-0 print:has-[[data-print-window]]:[&>*>:not([data-print-window])]:hidden';

function MainApp() {
  const { isAuthenticated } = usePOS();
  const [activeTab, setActiveTab] = useState('pos');

  if (!isAuthenticated) {
    return (
      <div className="flex flex-col min-h-screen">
        <div className="flex-1 flex flex-col">
          <LoginScreen />
        </div>
        <footer className="py-2.5 bg-slate-900 text-slate-300 text-center text-xs sm:text-sm font-bold flex items-center justify-center space-x-2 border-t border-slate-800 z-20">
          <span className="text-base">⛵</span>
          <span>พัฒนาโปรแกรมโดย ที พกท 81</span>
          <span className="text-base">⛵</span>
        </footer>
      </div>
    );
  }

  // The POS tab prints receipts of any length, so nothing around them may take up space on paper
  const isPos = activeTab === 'pos';

  return (
    <div className={`${isPos ? 'print:block print:min-h-0' : PRINT_WINDOW_ROOT} min-h-screen bg-slate-100/90 bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(16,185,129,0.06),rgba(255,255,255,0))] text-slate-900 flex flex-col font-sans selection:bg-emerald-600 selection:text-white`}>
      {/* Top Header Navbar with Integrated Main Menu Dropdown under User */}
      <Navbar activeTab={activeTab} setActiveTab={setActiveTab} />

      {/* Dynamic View Body (a scroll container here would break the sticky cart on the POS tab) */}
      <main className={`flex-1 p-3 sm:p-5 md:p-6 max-w-7xl w-full mx-auto ${isPos ? 'print:p-0' : `overflow-y-auto ${PRINT_WINDOW_MAIN}`}`}>
        {activeTab === 'pos' && <POSTerminal />}
        {activeTab === 'cannabis' && <CannabisManager />}
        {activeTab === 'kratom' && <KratomManager />}
        {activeTab === 'inventory' && <InventoryManager />}
        {activeTab === 'sources' && <RawMaterialSourceManager />}
        {activeTab === 'suppliers' && <SupplierManager />}
        {activeTab === 'customers' && <CustomerManager />}
        {activeTab === 'promotions' && <PromotionManager />}
        {activeTab === 'users' && <UserManager />}
        {activeTab === 'audit' && <AuditLogViewer />}
        {activeTab === 'reports' && <ReportsDashboard />}
        {activeTab === 'settings' && <SettingsManager />}
      </main>

      {/* Footer at the very bottom (on small screens the POS tab leaves room for its cart bar) */}
      <footer
        className={`py-3 bg-slate-900 text-slate-300 text-center text-xs sm:text-sm font-bold flex items-center justify-center space-x-2 border-t border-slate-800 shadow-inner ${
          isPos ? 'print:hidden mb-[calc(4rem+env(safe-area-inset-bottom))] lg:mb-0' : ''
        }`}
      >
        <span className="text-base">⛵</span>
        <span>พัฒนาโปรแกรมโดย ที พกท 81</span>
        <span className="text-base">⛵</span>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <POSProvider>
        <MainApp />
      </POSProvider>
    </ThemeProvider>
  );
}
