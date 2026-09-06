import React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import { calculateGlobalBalanceSummary } from '../../domain/balanceEngine';
import { formatINR } from '../../domain/currencyUtils';
import { generateWhatsAppReminderLink } from '../../domain/whatsappUtils';
import { BalanceStatus, Person, ME_ID, TransactionType } from '../../types';
import { ArrowUpRight, ArrowDownLeft, UserPlus, CreditCard, Sparkles, MessageCircle } from 'lucide-react';
import { APP_CONFIG } from '../../config/appConfig';
import './HomeScreen.css';

interface HomeScreenProps {
  onOpenSettle: (person: Person) => void;
  onNavigatePeople: () => void;
  onSelectPerson: (person: Person) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onOpenSettle,
  onNavigatePeople,
  onSelectPerson
}) => {
  const people = useLiveQuery(() => db.people.toArray(), []);
  const transactions = useLiveQuery(() => db.transactions.toArray(), []);

  if (!people || !transactions) {
    return <div className="loading-state">Loading ledger...</div>;
  }

  const me = people.find((p) => p.id === ME_ID);
  const userName = me?.nickname || me?.name || 'Bisu';
  const roommates = people.filter((p) => p.id !== ME_ID && !p.isArchived);

  const globalSummary = calculateGlobalBalanceSummary(people, transactions);

  // Calculate monthly stats
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  
  let paidForOthersMonthPaise = 0;
  let othersPaidForMeMonthPaise = 0;

  transactions.forEach((tx) => {
    if (tx.dateTimestamp >= startOfMonth && tx.type === TransactionType.EXPENSE) {
      if (tx.payerId === ME_ID && tx.receiverId !== ME_ID) {
        paidForOthersMonthPaise += tx.amountPaise;
      } else if (tx.payerId !== ME_ID && tx.receiverId === ME_ID) {
        othersPaidForMeMonthPaise += tx.amountPaise;
      }
    }
  });

  const getGreeting = () => {
    const hrs = new Date().getHours();
    if (hrs < 12) return 'GOOD MORNING';
    if (hrs < 17) return 'GOOD AFTERNOON';
    return 'GOOD EVENING';
  };

  return (
    <div className="home-container">
      {/* Greeting Header */}
      <header className="home-header">
        <div>
          <span className="greeting-sub">{getGreeting()}</span>
          <h2 className="user-name">{userName}</h2>
        </div>
        <div className="terminal-badge">
          <Sparkles size={14} />
          <span>{APP_CONFIG.name.toUpperCase()} {APP_CONFIG.version}</span>
        </div>
      </header>

      {/* Hero Net Balance Card */}
      <section className="hero-card">
        <div className="hero-label">NET BALANCE</div>
        <div className={`hero-amount num-mono ${globalSummary.netBalancePaise >= 0 ? 'pos' : 'neg'}`}>
          {formatINR(globalSummary.netBalancePaise)}
        </div>

        <div className="hero-breakdown">
          <div className="breakdown-item to-pay">
            <div className="breakdown-icon"><ArrowUpRight size={16} /></div>
            <div>
              <span className="breakdown-label">TO PAY</span>
              <span className="breakdown-val num-mono">{formatINR(globalSummary.totalToPayPaise)}</span>
            </div>
          </div>

          <div className="divider-v" />

          <div className="breakdown-item to-receive">
            <div className="breakdown-icon"><ArrowDownLeft size={16} /></div>
            <div>
              <span className="breakdown-label">TO RECEIVE</span>
              <span className="breakdown-val num-mono">{formatINR(globalSummary.totalToReceivePaise)}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Monthly Stats Summary */}
      <section className="monthly-stats-card cozy-card">
        <div className="stats-header">THIS MONTH</div>
        <div className="stats-grid">
          <div>
            <span className="stat-lbl">You paid for others</span>
            <span className="stat-val num-mono">{formatINR(paidForOthersMonthPaise)}</span>
          </div>
          <div>
            <span className="stat-lbl">Others paid for you</span>
            <span className="stat-val num-mono">{formatINR(othersPaidForMeMonthPaise)}</span>
          </div>
          <div>
            <span className="stat-lbl">Total tracked</span>
            <span className="stat-val num-mono">{formatINR(paidForOthersMonthPaise + othersPaidForMeMonthPaise)}</span>
          </div>
        </div>
      </section>

      {/* People / Roommates Balances Section */}
      <section className="roommates-section">
        <div className="section-header">
          <h3>ROOMMATES</h3>
          <button className="text-btn" onClick={onNavigatePeople}>Manage</button>
        </div>

        {roommates.length === 0 ? (
          <div className="empty-card cozy-card">
            <UserPlus size={36} className="empty-icon" />
            <h4>No roommates yet</h4>
            <p>Add roommates you regularly share expenses with.</p>
            <button className="btn-primary" onClick={onNavigatePeople}>+ Add Person</button>
          </div>
        ) : (
          <div className="roommate-grid">
            {globalSummary.roommateBalances.map((rb) => (
              <div key={rb.roommate.id} className="roommate-card cozy-card">
                <div className="rm-avatar" style={{ backgroundColor: rb.roommate.colorHex, cursor: 'pointer' }} onClick={() => onSelectPerson(rb.roommate)}>
                  {rb.roommate.name.charAt(0).toUpperCase()}
                </div>

                <div className="rm-info" onClick={() => onSelectPerson(rb.roommate)} style={{ cursor: 'pointer' }}>
                  <span className="rm-name">{rb.roommate.name}</span>
                  {rb.status === BalanceStatus.YOU_OWE && (
                    <span className="status-label status-owe">YOU OWE</span>
                  )}
                  {rb.status === BalanceStatus.OWES_YOU && (
                    <span className="status-label status-receive">OWES YOU</span>
                  )}
                  {rb.status === BalanceStatus.SETTLED && (
                    <span className="status-label status-settled">SETTLED</span>
                  )}
                </div>

                <div className="rm-amount-col">
                  <span className={`rm-amount num-mono ${rb.status}`}>
                    {formatINR(rb.absAmountPaise)}
                  </span>
                  {rb.status !== BalanceStatus.SETTLED && (
                    <div className="rm-actions">
                      <button
                        className="settle-btn"
                        onClick={() => onOpenSettle(rb.roommate)}
                      >
                        <CreditCard size={13} />
                        <span>SETTLE</span>
                      </button>
                      {rb.status === BalanceStatus.OWES_YOU && (
                        <a
                          href={generateWhatsAppReminderLink(
                            rb.roommate.name,
                            rb.roommate.phoneNumber,
                            rb.absAmountPaise,
                            me?.upiId
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="wa-icon-btn"
                          title="Send WhatsApp Payment Reminder"
                        >
                          <MessageCircle size={13} />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
