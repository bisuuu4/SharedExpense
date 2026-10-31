import React from 'react';
import { Home, Shield, History, Users, Settings, Plus } from 'lucide-react';
import { APP_CONFIG } from '../../config/appConfig';
import './AppLayout.css';

interface AppLayoutProps {
  currentTab: 'home' | 'pocketguard' | 'history' | 'people' | 'settings';
  onSelectTab: (tab: 'home' | 'pocketguard' | 'history' | 'people' | 'settings') => void;
  onOpenAddExpense: () => void;
  children: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({
  currentTab,
  onSelectTab,
  onOpenAddExpense,
  children
}) => {
  const logoInitials = APP_CONFIG.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'CL';

  return (
    <div className="layout-container">
      {/* Desktop Sidebar */}
      <aside className="desktop-sidebar">
        <div className="brand-header">
          <div className="brand-logo">{logoInitials}</div>
          <div>
            <h1 className="brand-title">{APP_CONFIG.name}</h1>
            <p className="brand-subtitle">{APP_CONFIG.tagline}</p>
          </div>
        </div>

        <nav className="desktop-nav">
          <button
            className={`nav-item ${currentTab === 'home' ? 'active' : ''}`}
            onClick={() => onSelectTab('home')}
          >
            <Home size={20} />
            <span>Home</span>
          </button>

          <button
            className={`nav-item ${currentTab === 'pocketguard' ? 'active' : ''}`}
            onClick={() => onSelectTab('pocketguard')}
          >
            <Shield size={20} />
            <span>PocketGuard</span>
          </button>

          <button
            className={`nav-item ${currentTab === 'history' ? 'active' : ''}`}
            onClick={() => onSelectTab('history')}
          >
            <History size={20} />
            <span>History</span>
          </button>

          <button
            className={`nav-item ${currentTab === 'people' ? 'active' : ''}`}
            onClick={() => onSelectTab('people')}
          >
            <Users size={20} />
            <span>People</span>
          </button>

          <button
            className={`nav-item ${currentTab === 'settings' ? 'active' : ''}`}
            onClick={() => onSelectTab('settings')}
          >
            <Settings size={20} />
            <span>Settings</span>
          </button>
        </nav>

        <button className="desktop-add-btn" onClick={onOpenAddExpense}>
          <Plus size={20} />
          <span>Add Expense</span>
        </button>
      </aside>

      {/* Main Content Area */}
      <main className="main-content">
        <div className="content-wrapper">{children}</div>
      </main>

      {/* Mobile Floating Add Button */}
      <button className="mobile-fab" onClick={onOpenAddExpense} aria-label="Add Expense">
        <Plus size={28} />
      </button>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-bottom-nav">
        <button
          className={`bottom-tab ${currentTab === 'home' ? 'active' : ''}`}
          onClick={() => onSelectTab('home')}
        >
          <Home size={20} />
          <span>Home</span>
        </button>

        <button
          className={`bottom-tab ${currentTab === 'pocketguard' ? 'active' : ''}`}
          onClick={() => onSelectTab('pocketguard')}
        >
          <Shield size={20} />
          <span>PocketGuard</span>
        </button>

        <button
          className={`bottom-tab ${currentTab === 'history' ? 'active' : ''}`}
          onClick={() => onSelectTab('history')}
        >
          <History size={20} />
          <span>History</span>
        </button>

        <button
          className={`bottom-tab ${currentTab === 'people' ? 'active' : ''}`}
          onClick={() => onSelectTab('people')}
        >
          <Users size={20} />
          <span>People</span>
        </button>

        <button
          className={`bottom-tab ${currentTab === 'settings' ? 'active' : ''}`}
          onClick={() => onSelectTab('settings')}
        >
          <Settings size={20} />
          <span>Settings</span>
        </button>
      </nav>
    </div>
  );
};

