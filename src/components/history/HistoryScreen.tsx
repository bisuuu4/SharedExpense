import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import { deleteExpense } from '../../db/repositories';
import { formatINR } from '../../domain/currencyUtils';
import { EditExpenseData, ME_ID, Person, Transaction, TransactionType } from '../../types';
import { DigitalBillModal } from './DigitalBillModal';
import { AddExpenseModal } from '../expense/AddExpenseModal';
import { Toast } from '../common/Toast';
import { Search, Trash2, Pencil, ArrowUpRight, CreditCard, Receipt, X } from 'lucide-react';
import './HistoryScreen.css';

export const HistoryScreen: React.FC = () => {
  const transactions = useLiveQuery(() => db.transactions.orderBy('dateTimestamp').reverse().toArray(), []);
  const people = useLiveQuery(() => db.people.toArray(), []);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPersonId, setSelectedPersonId] = useState<string>('ALL');
  const [showCleared, setShowCleared] = useState<boolean>(false);

  // Modals state
  const [selectedSplitGroupId, setSelectedSplitGroupId] = useState<string | null>(null);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [editExpenseData, setEditExpenseData] = useState<EditExpenseData | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  if (!transactions || !people) {
    return <div className="loading-state">Loading history...</div>;
  }

  const peopleMap: Record<string, Person> = {};
  people.forEach((p) => {
    peopleMap[p.id] = p;
  });

  const activeRoommates = people.filter((p) => p.id !== ME_ID);

  // Filter transactions
  const filteredTxs = transactions.filter((tx) => {
    // Strictly hide invisible system balance anchors
    if (tx.isSystemAnchor || tx.type === TransactionType.BALANCE_ANCHOR) {
      return false;
    }

    // Hide cleared items unless showCleared toggle is enabled
    if (!showCleared) {
      const otherPersonId = tx.payerId === ME_ID ? tx.receiverId : tx.payerId;
      if (tx.clearedForPersonIds?.includes(otherPersonId)) {
        return false;
      }
    }

    // Person filter
    if (selectedPersonId !== 'ALL') {
      if (tx.payerId !== selectedPersonId && tx.receiverId !== selectedPersonId) {
        return false;
      }
    }

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const descMatch = tx.description.toLowerCase().includes(q);
      const payerName = (peopleMap[tx.payerId]?.name || '').toLowerCase();
      const receiverName = (peopleMap[tx.receiverId]?.name || '').toLowerCase();
      return descMatch || payerName.includes(q) || receiverName.includes(q);
    }

    return true;
  });

  // Strict numerical timestamp sorting (descending: newest first)
  const sortedFilteredTxs = [...filteredTxs].sort((a, b) => b.dateTimestamp - a.dateTimestamp);

  // Group by date string (e.g. 19 AUGUST 2026)
  const grouped: Record<string, Transaction[]> = {};
  sortedFilteredTxs.forEach((tx) => {
    const d = new Date(tx.dateTimestamp);
    const dateStr = d.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).toUpperCase();

    if (!grouped[dateStr]) grouped[dateStr] = [];
    grouped[dateStr].push(tx);
  });

  const handleDeleteExpense = async (txId: string) => {
    if (window.confirm('Are you sure you want to delete this expense? This will recalculate all balances.')) {
      await deleteExpense(txId);
      setSelectedTx(null);
      setToastMsg('Expense deleted & balances updated');
    }
  };

  const handleStartEditSingleTx = (tx: Transaction) => {
    const editData: EditExpenseData = {
      expenseId: tx.id,
      payerId: tx.payerId,
      beneficiaryIds: [tx.receiverId],
      totalAmountPaise: tx.amountPaise,
      description: tx.description,
      category: tx.category,
      dateTimestamp: tx.dateTimestamp,
      splitType: 'EQUAL'
    };
    setSelectedTx(null);
    setEditExpenseData(editData);
  };

  return (
    <div className="history-container">
      <div className="page-header">
        <div>
          <h2>History</h2>
          <p className="page-sub">All shared expenses and settlements</p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="filter-bar">
        <div className="search-input-wrapper">
          <Search size={16} className="search-icon" />
          <input
            type="text"
            placeholder="Search description or person..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button className="clear-search" onClick={() => setSearchQuery('')}>
              <X size={14} />
            </button>
          )}
        </div>

        <select
          className="person-filter-select"
          value={selectedPersonId}
          onChange={(e) => setSelectedPersonId(e.target.value)}
        >
          <option value="ALL">All Roommates</option>
          {activeRoommates.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>

        <label className="show-cleared-toggle">
          <input
            type="checkbox"
            checked={showCleared}
            onChange={(e) => setShowCleared(e.target.checked)}
          />
          <span>Show cleared</span>
        </label>
      </div>

      {/* Transactions Grouped List */}
      {Object.keys(grouped).length === 0 ? (
        <div className="empty-card cozy-card">No transactions found.</div>
      ) : (
        <div className="date-groups">
          {Object.entries(grouped).map(([dateLabel, txs]) => (
            <div key={dateLabel} className="date-group">
              <div className="date-group-title">{dateLabel}</div>
              <div className="tx-list">
                {txs.map((tx) => {
                  const payerName = tx.payerId === ME_ID ? 'You' : peopleMap[tx.payerId]?.name || 'Unknown';
                  const receiverName = tx.receiverId === ME_ID ? 'You' : peopleMap[tx.receiverId]?.name || 'Unknown';

                  const isSplit = !!tx.groupId;
                  const isSettlement = tx.type === TransactionType.SETTLEMENT;
                  const otherPersonId = tx.payerId === ME_ID ? tx.receiverId : tx.payerId;
                  const isCleared = !!tx.clearedForPersonIds?.includes(otherPersonId);

                  const isIncoming = isSettlement
                    ? (tx.receiverId === ME_ID)
                    : (tx.payerId === ME_ID);
                  const amountColorClass = isIncoming ? 'pos' : 'neg';

                  const timeStr = new Date(tx.dateTimestamp).toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: true
                  });

                  return (
                    <div
                      key={tx.id}
                      className="tx-card cozy-card"
                      onClick={() => {
                        if (isSplit && tx.groupId) {
                          setSelectedSplitGroupId(tx.groupId);
                        } else {
                          setSelectedTx(tx);
                        }
                      }}
                    >
                      <div className="tx-left">
                        <div className={`tx-icon ${isSettlement ? 'settlement' : isSplit ? 'split' : 'expense'}`}>
                          {isSettlement ? <CreditCard size={18} /> : isSplit ? <Receipt size={18} /> : <ArrowUpRight size={18} />}
                        </div>
                        <div className="tx-info">
                          <span className="tx-desc">{tx.description}</span>
                          <div className="tx-sub-flow">
                            <span className="tx-flow">
                              {payerName} &rarr; {receiverName}
                            </span>
                            <span className="tx-dot">&bull;</span>
                            <span className="tx-time num-mono">{timeStr}</span>
                          </div>
                        </div>
                      </div>

                      <div className="tx-right">
                        <span className={`tx-amount num-mono ${amountColorClass}`}>
                          {isIncoming ? '+' : '-'}{formatINR(tx.amountPaise)}
                        </span>
                        {isSplit && <span className="split-badge">SPLIT BILL</span>}
                        {isSettlement && <span className="settlement-badge">SETTLEMENT</span>}
                        {isCleared && <span className="cleared-badge">CLEARED</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Digital Bill Modal */}
      {selectedSplitGroupId && (
        <DigitalBillModal
          groupId={selectedSplitGroupId}
          onClose={() => setSelectedSplitGroupId(null)}
          onEdit={(editData) => {
            setSelectedSplitGroupId(null);
            setEditExpenseData(editData);
          }}
          onDeleteSuccess={() => {
            setToastMsg('Expense deleted & balances updated');
          }}
        />
      )}

      {/* Edit Expense Modal */}
      {editExpenseData && (
        <AddExpenseModal
          editData={editExpenseData}
          onClose={() => setEditExpenseData(null)}
          onSuccessToast={(msg) => setToastMsg(msg)}
        />
      )}

      {/* Toast Notification */}
      {toastMsg && (
        <Toast message={toastMsg} onClose={() => setToastMsg(null)} />
      )}

      {/* Standard Transaction Detail Modal */}
      {selectedTx && !selectedTx.groupId && (
        <div className="modal-overlay">
          <div className="modal-content cozy-card">
            <div className="modal-header">
              <h3>Transaction Details</h3>
              <button onClick={() => setSelectedTx(null)}><X size={20} /></button>
            </div>

            <div className="tx-detail-body">
              <div className="detail-row">
                <span className="lbl">Description:</span>
                <span className="val">{selectedTx.description}</span>
              </div>
              <div className="detail-row">
                <span className="lbl">Amount:</span>
                <span className="val num-mono">{formatINR(selectedTx.amountPaise)}</span>
              </div>
              <div className="detail-row">
                <span className="lbl">Payer:</span>
                <span className="val">{selectedTx.payerId === ME_ID ? 'You' : peopleMap[selectedTx.payerId]?.name}</span>
              </div>
              <div className="detail-row">
                <span className="lbl">Receiver:</span>
                <span className="val">{selectedTx.receiverId === ME_ID ? 'You' : peopleMap[selectedTx.receiverId]?.name}</span>
              </div>
              <div className="detail-row">
                <span className="lbl">Date & Time:</span>
                <span className="val num-mono">
                  {new Date(selectedTx.dateTimestamp).toLocaleString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: true
                  })}
                </span>
              </div>
              <div className="detail-row">
                <span className="lbl">Type:</span>
                <span className="val">{selectedTx.type}</span>
              </div>
            </div>

            <div className="modal-actions">
              {selectedTx.type === TransactionType.EXPENSE ? (
                <>
                  <button className="btn-secondary" onClick={() => handleStartEditSingleTx(selectedTx)}>
                    <Pencil size={16} /> Edit Expense
                  </button>
                  <button className="btn-danger" onClick={() => handleDeleteExpense(selectedTx.id)}>
                    <Trash2 size={16} /> Delete Expense
                  </button>
                </>
              ) : (
                <button className="btn-secondary" onClick={() => setSelectedTx(null)}>
                  Close
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

