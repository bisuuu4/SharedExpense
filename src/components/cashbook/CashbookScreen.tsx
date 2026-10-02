import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  getAccounts,
  getPassbookEntries,
  getGlobalBalanceSummary,
  deleteAccount
} from '../../db/repositories';
import { formatINR } from '../../domain/currencyUtils';
import { Account, AccountTransactionType, PassbookEntry } from '../../types';
import {
  Landmark,
  Wallet,
  CreditCard,
  Plus,
  Pencil,
  Trash2,
  Sparkles,
  Layers,
  Calendar
} from 'lucide-react';
import { AddAccountModal } from './AddAccountModal';
import { AddPersonalTransactionModal } from './AddPersonalTransactionModal';
import './CashbookScreen.css';

export const CashbookScreen: React.FC = () => {
  const accounts = useLiveQuery(() => getAccounts(), []);
  const globalSummary = useLiveQuery(() => getGlobalBalanceSummary(), []);

  const [selectedAccountId, setSelectedAccountId] = useState<string | 'ALL'>('ALL');

  // Reactively fetch passbook entries for the selected filter (enforces Contextual Dynamic Running Balance!)
  const passbookEntries = useLiveQuery(
    () => getPassbookEntries(selectedAccountId),
    [selectedAccountId]
  );

  // Modals
  const [showAddAccountModal, setShowAddAccountModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [showPersonalTxModal, setShowPersonalTxModal] = useState(false);

  if (!accounts || !globalSummary) {
    return (
      <div className="cashbook-container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
        <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
          <Landmark size={32} style={{ marginBottom: 8, opacity: 0.4 }} />
          <p>Loading Cashbook...</p>
        </div>
      </div>
    );
  }

  // Calculate live balances per account
  const accountBalancesMap = new Map<string, number>();
  accounts.forEach((acc) => {
    // If passbook entries fetched, we can compute exact current balance
    accountBalancesMap.set(acc.id, acc.initialBalancePaise);
  });

  // Calculate total liquid cash balance
  // Sum current running balances or calculate from passbook entries
  const allEntries = passbookEntries || [];

  // Total Liquid Cash = Sum of current balances across active accounts
  let totalLiquidPaise = 0;
  accounts.forEach((acc) => {
    let bal = acc.initialBalancePaise;
    // Iterate all transactions for this account
    allEntries.forEach((entry) => {
      if (entry.accountId === acc.id) {
        const isCredit =
          entry.type === AccountTransactionType.INCOME_IN ||
          entry.type === AccountTransactionType.TRANSFER_IN;
        if (isCredit) bal += entry.amountPaise;
        else bal -= entry.amountPaise;
      }
    });
    accountBalancesMap.set(acc.id, bal);
    totalLiquidPaise += bal;
  });

  const netFlatDuesPaise = globalSummary.netBalancePaise; // positive = to receive, negative = to pay
  const totalNetWorthPaise = totalLiquidPaise + netFlatDuesPaise;

  const handleEditAccount = (acc: Account, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingAccount(acc);
    setShowAddAccountModal(true);
  };

  const handleDeleteAccount = async (accId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm('Archive this account? Past transactions will be preserved.')) {
      await deleteAccount(accId);
      if (selectedAccountId === accId) {
        setSelectedAccountId('ALL');
      }
    }
  };

  const getAccountTypeIcon = (type: string) => {
    switch (type) {
      case 'BANK':
        return <Landmark size={14} />;
      case 'CASH':
        return <Wallet size={14} />;
      case 'WALLET':
        return <CreditCard size={14} />;
      default:
        return <Landmark size={14} />;
    }
  };

  return (
    <div className="cashbook-container">
      {/* Header */}
      <div className="page-header">
        <div>
          <h2>Cashbook & Passbook</h2>
          <p className="page-sub">Real accounts, running balances & total net worth</p>
        </div>
        <div className="header-actions">
          <button
            className="btn-primary btn-sm"
            onClick={() => setShowPersonalTxModal(true)}
          >
            <Plus size={14} /> Personal Income / Expense
          </button>
        </div>
      </div>

      {/* MASTER NET WORTH OVERVIEW DASHBOARD */}
      <section className="net-worth-card cozy-card">
        <div className="nw-header">
          <Sparkles size={16} className="nw-icon" />
          <span className="nw-title">TOTAL COMBINED NET WORTH</span>
        </div>
        <div className="nw-main-amount num-mono">
          {formatINR(totalNetWorthPaise)}
        </div>

        <div className="nw-breakdown-grid">
          <div className="nw-stat-box liquid">
            <span className="stat-label">💵 LIQUID CASH BALANCE</span>
            <span className="stat-value num-mono">{formatINR(totalLiquidPaise)}</span>
            <span className="stat-hint">Across all active accounts</span>
          </div>

          <div className={`nw-stat-box dues ${netFlatDuesPaise >= 0 ? 'positive' : 'negative'}`}>
            <span className="stat-label">🤝 NET FLAT DUES</span>
            <span className="stat-value num-mono">
              {netFlatDuesPaise >= 0 ? `+${formatINR(netFlatDuesPaise)}` : formatINR(netFlatDuesPaise)}
            </span>
            <span className="stat-hint">
              {netFlatDuesPaise > 0
                ? 'To receive from roommates'
                : netFlatDuesPaise < 0
                ? 'To pay to roommates'
                : 'All roommate debts settled'}
            </span>
          </div>
        </div>
      </section>

      {/* ACCOUNTS CAROUSEL & CARDS */}
      <section className="accounts-section">
        <div className="section-title flex-between mb-2">
          <div className="flex-title">
            <Landmark size={18} className="sec-icon" />
            <h3>MY FINANCIAL ACCOUNTS</h3>
          </div>
          <button
            className="btn-secondary btn-sm"
            onClick={() => {
              setEditingAccount(null);
              setShowAddAccountModal(true);
            }}
          >
            <Plus size={14} /> Add Account
          </button>
        </div>

        <div className="accounts-grid">
          {accounts.map((acc) => {
            const liveBal = accountBalancesMap.get(acc.id) ?? acc.initialBalancePaise;
            const isSelected = selectedAccountId === acc.id;

            return (
              <div
                key={acc.id}
                className={`account-card cozy-card ${isSelected ? 'selected' : ''}`}
                style={{ borderLeftColor: acc.colorHex }}
                onClick={() => setSelectedAccountId(isSelected ? 'ALL' : acc.id)}
              >
                <div className="acc-card-top">
                  <div className="acc-type-pill" style={{ color: acc.colorHex }}>
                    {getAccountTypeIcon(acc.type)}
                    <span>{acc.type}</span>
                    {acc.isDefaultPrimary && <span className="primary-tag">PRIMARY</span>}
                  </div>
                  <div className="acc-card-actions">
                    <button
                      className="icon-btn-subtle"
                      onClick={(e) => handleEditAccount(acc, e)}
                      title="Edit Account"
                    >
                      <Pencil size={13} />
                    </button>
                    {accounts.length > 1 && (
                      <button
                        className="icon-btn-subtle danger"
                        onClick={(e) => handleDeleteAccount(acc.id, e)}
                        title="Archive Account"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="acc-name">{acc.name}</div>
                <div className="acc-balance num-mono">{formatINR(liveBal)}</div>
              </div>
            );
          })}
        </div>
      </section>

      {/* LIVE BANK-STYLE PASSBOOK LEDGER */}
      <section className="passbook-section cozy-card">
        <div className="passbook-header flex-between">
          <div className="flex-title">
            <Layers size={18} className="sec-icon" />
            <h3>LIVE PASSBOOK JOURNAL</h3>
          </div>
          <div className="passbook-filters">
            <button
              className={`filter-pill ${selectedAccountId === 'ALL' ? 'active' : ''}`}
              onClick={() => setSelectedAccountId('ALL')}
            >
              All Accounts ({accounts.length})
            </button>
            {accounts.map((acc) => (
              <button
                key={acc.id}
                className={`filter-pill ${selectedAccountId === acc.id ? 'active' : ''}`}
                style={{
                  borderColor: selectedAccountId === acc.id ? acc.colorHex : undefined,
                  color: selectedAccountId === acc.id ? acc.colorHex : undefined
                }}
                onClick={() => setSelectedAccountId(acc.id)}
              >
                {acc.name}
              </button>
            ))}
          </div>
        </div>

        {/* PASSBOOK ENTRIES TABLE / CARDS */}
        <div className="passbook-list">
          {(!passbookEntries || passbookEntries.length === 0) ? (
            <div className="empty-passbook-box">
              <Calendar size={32} className="empty-icon" />
              <p>No passbook entries recorded for this filter yet.</p>
              <span className="text-xs text-muted">
                Expenses paid by ME, roommate settlements, and personal entries appear here automatically.
              </span>
            </div>
          ) : (
            passbookEntries.map((entry: PassbookEntry) => {
              const isCredit =
                entry.type === AccountTransactionType.INCOME_IN ||
                entry.type === AccountTransactionType.TRANSFER_IN;

              const formattedDate = new Date(entry.dateTimestamp).toLocaleString('en-IN', {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
              });

              return (
                <div key={entry.id} className="passbook-row">
                  <div className="pb-col-left">
                    <div className="pb-date-badge">
                      <span className="pb-date">{formattedDate}</span>
                      <span
                        className="pb-acc-tag"
                        style={{
                          backgroundColor: `${entry.accountColorHex}15`,
                          color: entry.accountColorHex,
                          borderColor: `${entry.accountColorHex}40`
                        }}
                      >
                        {entry.accountName}
                      </span>
                    </div>
                    <div className="pb-desc">{entry.description}</div>
                  </div>

                  <div className="pb-col-right">
                    <div className={`pb-amount num-mono ${isCredit ? 'credit' : 'debit'}`}>
                      {isCredit ? '+' : '-'}{formatINR(entry.amountPaise)}
                    </div>
                    <div className="pb-running-balance num-mono">
                      Bal: <strong>{formatINR(entry.runningBalancePaise)}</strong>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Add Account Modal */}
      {showAddAccountModal && (
        <AddAccountModal
          onClose={() => {
            setShowAddAccountModal(false);
            setEditingAccount(null);
          }}
          editAccount={editingAccount}
        />
      )}

      {/* Add Personal Transaction / Transfer Modal */}
      {showPersonalTxModal && (
        <AddPersonalTransactionModal
          accounts={accounts}
          onClose={() => setShowPersonalTxModal(false)}
          defaultAccountId={selectedAccountId !== 'ALL' ? selectedAccountId : undefined}
        />
      )}
    </div>
  );
};
