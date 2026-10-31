import React, { useEffect, useState } from 'react';
import { AppLayout } from './components/layout/AppLayout';
import { HomeScreen } from './components/home/HomeScreen';
import { PocketGuardScreen } from './components/pocketguard/PocketGuardScreen';
import { HistoryScreen } from './components/history/HistoryScreen';
import { PeopleScreen } from './components/people/PeopleScreen';
import { PersonDetailsScreen } from './components/people/PersonDetailsScreen';
import { SettingsScreen } from './components/settings/SettingsScreen';
import { AddExpenseModal } from './components/expense/AddExpenseModal';
import { SettlementModal } from './components/settlement/SettlementModal';
import { seedInitialDataIfNeeded } from './db/seed';
import { Person } from './types';
import { APP_CONFIG } from './config/appConfig';

export const App: React.FC = () => {
  const [currentTab, setCurrentTab] = useState<'home' | 'pocketguard' | 'history' | 'people' | 'settings'>('home');
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [settleTargetPerson, setSettleTargetPerson] = useState<Person | null>(null);
  const [selectedPersonDetail, setSelectedPersonDetail] = useState<Person | null>(null);

  useEffect(() => {
    seedInitialDataIfNeeded();
    document.title = `${APP_CONFIG.name} - ${APP_CONFIG.tagline}`;
  }, []);

  const handleSelectTab = (tab: 'home' | 'pocketguard' | 'history' | 'people' | 'settings') => {
    setSelectedPersonDetail(null);
    setCurrentTab(tab);
  };

  return (
    <AppLayout
      currentTab={currentTab}
      onSelectTab={handleSelectTab}
      onOpenAddExpense={() => setShowAddExpense(true)}
    >
      {selectedPersonDetail ? (
        <PersonDetailsScreen
          person={selectedPersonDetail}
          onBack={() => setSelectedPersonDetail(null)}
          onOpenSettle={(person) => setSettleTargetPerson(person)}
        />
      ) : (
        <>
          {currentTab === 'home' && (
            <HomeScreen
              onOpenSettle={(person) => setSettleTargetPerson(person)}
              onNavigatePeople={() => setCurrentTab('people')}
              onSelectPerson={(person) => setSelectedPersonDetail(person)}
            />
          )}

          {currentTab === 'pocketguard' && <PocketGuardScreen />}

          {currentTab === 'history' && <HistoryScreen />}

          {currentTab === 'people' && (
            <PeopleScreen
              onSelectPerson={(person) => setSelectedPersonDetail(person)}
            />
          )}

          {currentTab === 'settings' && <SettingsScreen />}
        </>
      )}


      {/* Add Expense Modal */}
      {showAddExpense && (
        <AddExpenseModal onClose={() => setShowAddExpense(false)} />
      )}

      {/* Settlement Modal */}
      {settleTargetPerson && (
        <SettlementModal
          roommate={settleTargetPerson}
          onClose={() => setSettleTargetPerson(null)}
          onNavigateSettings={() => handleSelectTab('settings')}
          onNavigatePeople={() => handleSelectTab('people')}
        />
      )}
    </AppLayout>
  );
};
