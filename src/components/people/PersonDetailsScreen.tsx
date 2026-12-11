import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import { deleteExpense, deleteSettlementSafely } from '../../db/repositories';
import { calculateRoommateBalance } from '../../domain/balanceEngine';
import { formatINR } from '../../domain/currencyUtils';
import { generateWhatsAppReminderLink } from '../../domain/whatsappUtils';
import { BalanceStatus, EditExpenseData, ME_ID, Person, Transaction, TransactionType } from '../../types';
import { DigitalBillModal } from '../history/DigitalBillModal';
import { AddExpenseModal } from '../expense/AddExpenseModal';
import { ClearHistoryModal } from './ClearHistoryModal';
import { Toast } from '../common/Toast';
import { ArrowLeft, CreditCard, ArrowUpRight, Receipt, X, MessageCircle, Phone, Pencil, Trash2 } from 'lucide-react';
import './PersonDetailsScreen.css';

interface PersonDetailsScreenProps {
  person: Person;
  onBack: () => void;
  onOpenSettle: (person: Person) => void;
}

export const PersonDetailsScreen: React.FC<PersonDetailsScreenProps> = ({
  person, onBack, onOpenSettle
}) => {
  const transactions = useLiveQuery(() => db.transactions.toArray(), []);
  const people = useLiveQuery(() => db.people.toArray(), []);
  const meUser = useLiveQuery(() => db.people.get(ME_ID), []);

  const [selectedSplitGroupId, setSelectedSplitGroupId] = useState<string | null>(null);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [editExpenseData, setEditExpenseData] = useState<EditExpenseData | null>(null);
  const [showClearModal, setShowClearModal] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  if (!transactions || !people) return null;

  const balance = calculateRoommateBalance(person, transactions);
  const isRoommateOwesUser = balance.status === BalanceStatus.OWES_YOU && balance.absAmountPaise > 0;
  const whatsappLink = isRoommateOwesUser
    ? generateWhatsAppReminderLink(person.name, person.phoneNumber, balance.absAmountPaise, meUser?.upiId)
    : '';

  // Filter visible transactions involving this person and ME (hide system anchors & cleared items)
  const personTxs = transactions
    .filter((tx) => {
      if (tx.isSystemAnchor || tx.type === TransactionType.BALANCE_ANCHOR) return false;
      if (tx.clearedForPersonIds?.includes(person.id)) return false;
      return (
        (tx.payerId === person.id && tx.receiverId === ME_ID) ||
        (tx.payerId === ME_ID && tx.receiverId === person.id)
      );
    })
    .sort((a, b) => b.dateTimestamp - a.dateTimestamp);

  const handleDeleteSettlement = async (e: React.MouseEvent, settlementId: string) => {
    e.stopPropagation();
    if (window.confirm('Delete this settlement receipt? Your live balance will stay locked via a system balance anchor.')) {
      await deleteSettlementSafely(settlementId);
      setToastMsg('Settlement receipt deleted & balance preserved');
    }
  };

  // Group by date
  const grouped: Record<string, Transaction[]> = {};
  personTxs.forEach((tx) => {
    const d = new Date(tx.dateTimestamp);
    const dateStr = d.toLocaleDateString('en-IN', {
      day: 'numeric', month: 'long', year: 'numeric'
    }).toUpperCase();
    if (!grouped[dateStr]) grouped[dateStr] = [];
    grouped[dateStr].push(tx);
  });

  return (
    <div className="person-details-container">
      {/* Header */}
      <div className="pd-header">
        <button className="pd-back-btn" onClick={onBack}><ArrowLeft size={20} /></button>
        <div className="pd-avatar" style={{ backgroundColor: person.colorHex }}>
          {person.name.charAt(0).toUpperCase()}
        </div>
        <div className="pd-info">
          <h2>{person.name}</h2>
          <div className="pd-meta-row">
            {person.upiId && <span className="pd-upi">{person.upiId}</span>}
            {person.phoneNumber && <span className="pd-phone"><Phone size={12} /> {person.phoneNumber}</span>}
          </div>
        </div>
        <button
          type="button"
          className="pd-clear-btn"
          onClick={() => setShowClearModal(true)}
          title="Clear History"
        >
          <Trash2 size={15} /> Clear History
        </button>
      </div>

      {/* Balance Card */}
      <div className={`pd-balance-card ${balance.status}`}>
        <div className="pd-balance-label">
          {balance.status === BalanceStatus.YOU_OWE && 'YOU OWE'}
          {balance.status === BalanceStatus.OWES_YOU && `${person.name.toUpperCase()} OWES YOU`}
          {balance.status === BalanceStatus.SETTLED && 'ALL SETTLED'}
        </div>
        <div className="pd-balance-amount num-mono">{formatINR(balance.absAmountPaise)}</div>
        {balance.absAmountPaise > 0 && (
          <div className="pd-balance-actions">
            <button className="pd-settle-btn" onClick={() => onOpenSettle(person)}>
              <CreditCard size={16} /> Settle Up
            </button>
            {isRoommateOwesUser && (
              <a
                href={whatsappLink}
                target="_blank"
                rel="noopener noreferrer"
                className="pd-wa-btn"
                title="Send WhatsApp Payment Reminder"
              >
                <MessageCircle size={16} /> Send WhatsApp Reminder
              </a>
            )}
          </div>
        )}
      </div>

      {/* Transaction History with this person */}
      <div className="pd-history-section">
        <h3 className="pd-section-title">SHARED HISTORY ({personTxs.length})</h3>

        {personTxs.length === 0 ? (
          <div className="empty-card cozy-card">No shared expenses with {person.name} yet.</div>
        ) : (
          <div className="date-groups">
            {Object.entries(grouped).map(([dateLabel, txs]) => (
              <div key={dateLabel} className="date-group">
                <div className="date-group-title">{dateLabel}</div>
                <div className="tx-list">
                  {txs.map((tx) => {
                    const isSplit = !!tx.groupId;
                    const isSettlement = tx.type === TransactionType.SETTLEMENT;
                    const iMePaid = tx.payerId === ME_ID;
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
                      <div key={tx.id} className="tx-card cozy-card"
                        onClick={() => {
                          if (isSplit && tx.groupId) {
                            setSelectedSplitGroupId(tx.groupId);
                          } else {
                            setSelectedTx(tx);
                          }
                        }}>
                        <div className="tx-left">
                          <div className={`tx-icon ${isSettlement ? 'settlement' : isSplit ? 'split' : 'expense'}`}>
                            {isSettlement ? <CreditCard size={18} /> : isSplit ? <Receipt size={18} /> : <ArrowUpRight size={18} />}
                          </div>
                          <div className="tx-info">
                            <span className="tx-desc">{tx.description}</span>
                            <div className="tx-sub-flow">
                              <span className="tx-flow">
                                {iMePaid ? 'You' : person.name} &rarr; {iMePaid ? person.name : 'You'}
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
                          {isSplit && <span className="split-badge">SPLIT</span>}
                          {isSettlement && <span className="settlement-badge">SETTLED</span>}
                          {isSettlement && (
                            <button
                              type="button"
                              className="tx-delete-icon-btn"
                              title="Delete settlement receipt safely"
                              aria-label="Delete settlement receipt"
                              onClick={(e) => handleDeleteSettlement(e, tx.id)}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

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

      {/* Clear History Modal */}
      {showClearModal && (
        <ClearHistoryModal
          person={person}
          transactions={transactions}
          onClose={() => setShowClearModal(false)}
          onCleared={(msg) => setToastMsg(msg)}
        />
      )}

      {/* Transaction Detail Modal */}
      {selectedTx && !selectedTx.groupId && (
        <div className="modal-overlay">
          <div className="modal-content cozy-card">
            <div className="modal-header">
              <h3>Transaction Details</h3>
              <button onClick={() => setSelectedTx(null)}><X size={20} /></button>
            </div>
            <div className="tx-detail-body">
              <div className="detail-row"><span className="lbl">Description</span><span>{selectedTx.description}</span></div>
              <div className="detail-row"><span className="lbl">Amount</span><span className="num-mono">{formatINR(selectedTx.amountPaise)}</span></div>
              <div className="detail-row"><span className="lbl">Paid by</span><span>{selectedTx.payerId === ME_ID ? 'You' : person.name}</span></div>
              <div className="detail-row"><span className="lbl">Paid for</span><span>{selectedTx.receiverId === ME_ID ? 'You' : person.name}</span></div>
              <div className="detail-row"><span className="lbl">Type</span><span>{selectedTx.type}</span></div>
              <div className="detail-row">
                <span className="lbl">Date & Time</span>
                <span className="num-mono">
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
            </div>
            <div className="modal-actions">
              {selectedTx.type === TransactionType.EXPENSE ? (
                <>
                  <button
                    className="btn-secondary"
                    onClick={() => {
                      const editData: EditExpenseData = {
                        expenseId: selectedTx.id,
                        payerId: selectedTx.payerId,
                        beneficiaryIds: [selectedTx.receiverId],
                        totalAmountPaise: selectedTx.amountPaise,
                        description: selectedTx.description,
                        category: selectedTx.category,
                        dateTimestamp: selectedTx.dateTimestamp,
                        splitType: 'EQUAL'
                      };
                      setSelectedTx(null);
                      setEditExpenseData(editData);
                    }}
                  >
                    <Pencil size={16} /> Edit Expense
                  </button>
                  <button
                    className="btn-danger"
                    onClick={async () => {
                      if (window.confirm('Are you sure you want to delete this expense? This will recalculate all balances.')) {
                        await deleteExpense(selectedTx.id);
                        setSelectedTx(null);
                        setToastMsg('Expense deleted & balances updated');
                      }
                    }}
                  >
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

