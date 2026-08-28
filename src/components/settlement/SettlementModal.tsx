import React, { useState, useMemo } from 'react';
import { addTransaction } from '../../db/repositories';
import { calculateRoommateBalance } from '../../domain/balanceEngine';
import { rupeesToPaise, formatINR, paiseToRupees } from '../../domain/currencyUtils';
import { BalanceStatus, Category, ME_ID, Person, TransactionType } from '../../types';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import { X, CheckCircle2, Banknote, Smartphone } from 'lucide-react';
import './SettlementModal.css';

interface SettlementModalProps {
  roommate: Person;
  onClose: () => void;
}

export const SettlementModal: React.FC<SettlementModalProps> = ({ roommate, onClose }) => {
  const transactions = useLiveQuery(() => db.transactions.toArray(), []);

  const [settleMode, setSettleMode] = useState<'FULL' | 'CUSTOM'>('FULL');
  const [customRupees, setCustomRupees] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [showSuccess, setShowSuccess] = useState(false);

  const balance = useMemo(() => {
    if (!transactions) return null;
    return calculateRoommateBalance(roommate, transactions);
  }, [transactions, roommate]);

  if (!transactions || !balance) return null;

  const isIOwe = balance.status === BalanceStatus.YOU_OWE;
  const maxPaise = balance.absAmountPaise;

  if (maxPaise === 0) {
    return (
      <div className="modal-overlay">
        <div className="settlement-card cozy-card">
          <div className="modal-header">
            <h3>Settle Up</h3>
            <button onClick={onClose}><X size={20} /></button>
          </div>
          <div className="settlement-summary">
            <div className="relationship-label">
              <span className="settled-text">ALL SETTLED WITH {roommate.name.toUpperCase()}</span>
            </div>
            <div className="summary-amount num-mono">₹0</div>
          </div>
          <div className="modal-actions">
            <button className="btn-primary" onClick={onClose}>Close</button>
          </div>
        </div>
      </div>
    );
  }

  const settlePaise = settleMode === 'FULL' ? maxPaise : rupeesToPaise(customRupees);

  const handleOpenUPI = () => {
    if (!roommate.upiId) return;
    const amountStr = (settlePaise / 100).toFixed(2);
    // PhonePe deep link format
    const upiUrl = `upi://pay?pa=${encodeURIComponent(roommate.upiId)}&pn=${encodeURIComponent(roommate.name)}&am=${amountStr}&cu=INR`;
    window.open(upiUrl, '_blank');
  };

  const handleConfirmSettlement = async () => {
    if (settlePaise <= 0) {
      setErrorMsg('Enter a valid amount.');
      return;
    }
    if (settlePaise > maxPaise) {
      setErrorMsg(`Cannot exceed balance of ${formatINR(maxPaise)}.`);
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');
    try {
      if (isIOwe) {
        // I owe roommate → settlement: ME paid roommate back
        await addTransaction(
          ME_ID, roommate.id, settlePaise,
          `Settlement to ${roommate.name}`, Category.OTHER, Date.now(),
          TransactionType.SETTLEMENT
        );
      } else {
        // Roommate owes ME → settlement: roommate paid me back
        await addTransaction(
          roommate.id, ME_ID, settlePaise,
          `Settlement from ${roommate.name}`, Category.OTHER, Date.now(),
          TransactionType.SETTLEMENT
        );
      }
      setShowSuccess(true);
      setTimeout(() => onClose(), 1200);
    } catch (err) {
      setErrorMsg((err as Error).message);
      setIsSubmitting(false);
    }
  };

  if (showSuccess) {
    return (
      <div className="modal-overlay">
        <div className="settlement-card cozy-card success-card">
          <CheckCircle2 size={48} className="success-icon" />
          <h3>Settlement Recorded!</h3>
          <p>{formatINR(settlePaise)} marked as paid</p>
        </div>
      </div>
    );
  }

  return (
    <div className="modal-overlay">
      <div className="settlement-card cozy-card">
        <div className="modal-header">
          <h3>Settle Up</h3>
          <button onClick={onClose}><X size={20} /></button>
        </div>

        {errorMsg && <div className="error-banner">{errorMsg}</div>}

        {/* Balance Summary */}
        <div className="settlement-summary">
          <div className="relationship-label">
            {isIOwe ? (
              <span className="owe-text">YOU OWE {roommate.name.toUpperCase()}</span>
            ) : (
              <span className="receive-text">{roommate.name.toUpperCase()} OWES YOU</span>
            )}
          </div>
          <div className="summary-amount num-mono">{formatINR(maxPaise)}</div>
        </div>

        {/* Amount Selection */}
        <div className="amount-mode-toggle">
          <button type="button" className={`mode-btn ${settleMode === 'FULL' ? 'active' : ''}`}
            onClick={() => setSettleMode('FULL')}>
            Pay Full {formatINR(maxPaise)}
          </button>
          <button type="button" className={`mode-btn ${settleMode === 'CUSTOM' ? 'active' : ''}`}
            onClick={() => setSettleMode('CUSTOM')}>
            Custom Amount
          </button>
        </div>

        {settleMode === 'CUSTOM' && (
          <div className="form-group">
            <label>Enter Amount (₹)</label>
            <input type="number" step="0.01" placeholder={paiseToRupees(maxPaise).toString()}
              value={customRupees} onChange={(e) => setCustomRupees(e.target.value)}
              autoFocus className="num-mono" />
          </div>
        )}

        {/* Payment Method Options */}
        <div className="payment-methods">
          <div className="pm-label">HOW ARE YOU PAYING?</div>

          {/* Cash / Other → just mark as settled */}
          <button className="pm-option" onClick={handleConfirmSettlement} disabled={isSubmitting}>
            <Banknote size={20} />
            <div className="pm-info">
              <span className="pm-title">Cash / Other</span>
              <span className="pm-desc">Mark {formatINR(settlePaise)} as paid directly</span>
            </div>
          </button>

          {/* UPI / PhonePe */}
          {roommate.upiId && isIOwe && (
            <div className="pm-upi-option">
              <button className="pm-option upi" onClick={handleOpenUPI}>
                <Smartphone size={20} />
                <div className="pm-info">
                  <span className="pm-title">Pay via UPI (PhonePe / GPay)</span>
                  <span className="pm-desc">Opens {roommate.upiId} with {formatINR(settlePaise)}</span>
                </div>
              </button>
              <button className="btn-mark-paid" onClick={handleConfirmSettlement} disabled={isSubmitting}>
                <CheckCircle2 size={14} /> I've paid — Mark as settled
              </button>
            </div>
          )}
        </div>

        <div className="modal-actions">
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
};
