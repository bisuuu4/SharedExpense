import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { QRCodeSVG } from 'qrcode.react';
import { db } from '../../db/database';
import { addTransaction, getAccounts, recordAccountSettlement } from '../../db/repositories';
import { calculateRoommateBalance } from '../../domain/balanceEngine';
import { rupeesToPaise, formatINR, paiseToRupees } from '../../domain/currencyUtils';
import { generateWhatsAppReminderLink } from '../../domain/whatsappUtils';
import { BalanceStatus, Category, ME_ID, Person, TransactionType } from '../../types';
import { X, CheckCircle2, Banknote, Smartphone, QrCode, AlertCircle, Copy, Check, MessageCircle } from 'lucide-react';
import './SettlementModal.css';

interface SettlementModalProps {
  roommate: Person;
  onClose: () => void;
  onNavigateSettings?: () => void;
  onNavigatePeople?: () => void;
}

export const SettlementModal: React.FC<SettlementModalProps> = ({
  roommate,
  onClose,
  onNavigateSettings,
  onNavigatePeople
}) => {
  const transactions = useLiveQuery(() => db.transactions.toArray(), []);
  const meUser = useLiveQuery(() => db.people.get(ME_ID), []);
  const accounts = useLiveQuery(() => getAccounts(), []);

  const [selectedAccountId, setSelectedAccountId] = useState<string>('');

  React.useEffect(() => {
    if (accounts && accounts.length > 0 && !selectedAccountId) {
      const primary = accounts.find((a) => a.isDefaultPrimary) || accounts[0];
      setSelectedAccountId(primary.id);
    }
  }, [accounts]);

  const [settleMode, setSettleMode] = useState<'FULL' | 'CUSTOM'>('FULL');
  const [customRupees, setCustomRupees] = useState<string>('');
  const [showQR, setShowQR] = useState<boolean>(false);
  const [copiedUPI, setCopiedUPI] = useState<boolean>(false);

  const [errorMsg, setErrorMsg] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [showSuccess, setShowSuccess] = useState<boolean>(false);

  const balance = useMemo(() => {
    if (!transactions) return null;
    return calculateRoommateBalance(roommate, transactions);
  }, [transactions, roommate]);

  if (!transactions || !balance) return null;

  const isUserOwesRoommate = balance.status === BalanceStatus.YOU_OWE;
  const isRoommateOwesUser = balance.status === BalanceStatus.OWES_YOU;
  const maxPaise = balance.absAmountPaise;
  const maxRupees = paiseToRupees(maxPaise);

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

  // Active settlement amount in rupees & paise
  const parsedCustom = parseFloat(customRupees);
  const activeSettlementAmount = settleMode === 'FULL'
    ? maxRupees
    : (isNaN(parsedCustom) || parsedCustom < 0 ? 0 : parsedCustom);
  const activeSettlementPaise = rupeesToPaise(activeSettlementAmount);

  // Target UPI ID & Name construction
  const targetUpiId = isRoommateOwesUser
    ? (meUser?.upiId || '')
    : (roommate.upiId || '');

  const targetName = isRoommateOwesUser
    ? (meUser?.nickname || meUser?.name || 'User')
    : roommate.name;

  // Construct dynamic UPI Payload String
  // upi://pay?pa=TARGET_UPI_ID&pn=TARGET_NAME&am=ACTIVE_SETTLEMENT_AMOUNT&cu=INR&tn=...
  // NOTE: UPI ID (pa) must NOT be encodeURIComponent'd — encoding @ to %40 breaks UPI app parsing.
  // NOTE: tr (transaction reference) is omitted — it's for verified merchants and triggers P2P validation failures.
  const upiPayload = targetUpiId
    ? `upi://pay?pa=${targetUpiId}&pn=${encodeURIComponent(targetName)}&am=${activeSettlementAmount.toFixed(2)}&cu=INR&tn=${encodeURIComponent('Settlement via Cozy Ledger')}`
    : '';

  const handleCopyUPI = () => {
    if (!targetUpiId) return;
    navigator.clipboard.writeText(targetUpiId);
    setCopiedUPI(true);
    setTimeout(() => setCopiedUPI(false), 3000);
  };

  const handleLaunchUPIApp = () => {
    if (!upiPayload) return;
    // On Android Chrome, use intent:// scheme to launch UPI apps through the proper
    // Android Intent pipeline instead of raw upi:// navigation (which gets classified
    // as "Gallery QR" by PhonePe/GPay and applies restrictive payment limits).
    const isAndroid = /android/i.test(navigator.userAgent);
    const launchUrl = isAndroid
      ? `intent://pay?pa=${targetUpiId}&pn=${encodeURIComponent(targetName)}&am=${activeSettlementAmount.toFixed(2)}&cu=INR&tn=${encodeURIComponent('Settlement via Cozy Ledger')}#Intent;scheme=upi;action=android.intent.action.VIEW;end`
      : upiPayload;
    
    // Use anchor click instead of window.location.href for better intent handling
    const link = document.createElement('a');
    link.href = launchUrl;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleConfirmSettlement = async () => {
    if (activeSettlementAmount <= 0) {
      setErrorMsg('Enter a valid settlement amount greater than 0.');
      return;
    }
    if (activeSettlementPaise > maxPaise) {
      setErrorMsg(`Amount cannot exceed current balance of ${formatINR(maxPaise)}.`);
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');
    try {
      const now = Date.now();
      if (isUserOwesRoommate) {
        // User owes roommate → ME pays roommate
        const tx = await addTransaction(
          ME_ID, roommate.id, activeSettlementPaise,
          `Settlement to ${roommate.name}`, Category.OTHER, now,
          TransactionType.SETTLEMENT
        );
        if (selectedAccountId) {
          await recordAccountSettlement(
            selectedAccountId, activeSettlementPaise, false,
            `Settlement to ${roommate.name}`, now, tx.id
          );
        }
      } else {
        // Roommate owes user → roommate pays ME
        const tx = await addTransaction(
          roommate.id, ME_ID, activeSettlementPaise,
          `Settlement from ${roommate.name}`, Category.OTHER, now,
          TransactionType.SETTLEMENT
        );
        if (selectedAccountId) {
          await recordAccountSettlement(
            selectedAccountId, activeSettlementPaise, true,
            `Settlement from ${roommate.name}`, now, tx.id
          );
        }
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
          <CheckCircle2 size={52} className="success-icon" />
          <h3>Settlement Recorded!</h3>
          <p>{formatINR(activeSettlementPaise)} logged successfully</p>
          <span className="remaining-text">
            Remaining Debt: {formatINR(maxPaise - activeSettlementPaise)}
          </span>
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

        {/* Balance Summary Header */}
        <div className="settlement-summary">
          <div className="relationship-label">
            {isUserOwesRoommate ? (
              <span className="owe-text">YOU OWE {roommate.name.toUpperCase()}</span>
            ) : (
              <span className="receive-text">{roommate.name.toUpperCase()} OWES YOU</span>
            )}
          </div>
          <div className="summary-amount num-mono">{formatINR(maxPaise)}</div>
          <div className="active-amount-badge">
            Settling Amount: <strong className="num-mono">{formatINR(activeSettlementPaise)}</strong>
          </div>
        </div>

        {/* Toggle Switch: Pay Full Amount vs Custom Amount */}
        <div className="amount-mode-toggle">
          <button
            type="button"
            className={`mode-btn ${settleMode === 'FULL' ? 'active' : ''}`}
            onClick={() => {
              setSettleMode('FULL');
              setCustomRupees('');
              setErrorMsg('');
            }}
          >
            Pay Full ({formatINR(maxPaise)})
          </button>
          <button
            type="button"
            className={`mode-btn ${settleMode === 'CUSTOM' ? 'active' : ''}`}
            onClick={() => {
              setSettleMode('CUSTOM');
              setCustomRupees(maxRupees.toString());
              setErrorMsg('');
            }}
          >
            Custom Amount
          </button>
        </div>

        {/* Custom Amount Input Field */}
        {settleMode === 'CUSTOM' && (
          <div className="form-group custom-amount-group">
            <label>Custom Settlement Amount (₹)</label>
            <input
              type="number"
              step="0.01"
              placeholder={`Max: ${maxRupees}`}
              value={customRupees}
              onChange={(e) => {
                setCustomRupees(e.target.value);
                setErrorMsg('');
              }}
              autoFocus
              className="num-mono amount-input"
            />
          </div>
        )}

        {/* MODAL UI OPTIONS FOR RECEIVING MONEY (Roommate Owes User) */}
        {isRoommateOwesUser && (
          <div className="settlement-actions-group">
            <div className="pm-label">RECEIVE MONEY OPTIONS</div>

            {/* Action 1: Mark as Received (Cash/Offline) */}
            <button
              className="action-btn cash-btn"
              onClick={handleConfirmSettlement}
              disabled={isSubmitting || activeSettlementAmount <= 0}
            >
              <Banknote size={20} />
              <div className="btn-text-col">
                <span className="btn-main">Mark as Received (Cash/Offline)</span>
                <span className="btn-sub">Deduct {formatINR(activeSettlementPaise)} from {roommate.name}'s debt</span>
              </div>
            </button>

            {/* Action 2: Show QR Code */}
            {!meUser?.upiId ? (
              <div className="fallback-banner">
                <AlertCircle size={18} className="fallback-icon" />
                <div className="fallback-text">
                  <span>Set your UPI ID in Settings to show QR Code.</span>
                  {onNavigateSettings && (
                    <button type="button" className="inline-link" onClick={() => { onClose(); onNavigateSettings(); }}>
                      Go to Settings →
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="qr-option-container">
                <button
                  type="button"
                  className={`action-btn qr-toggle-btn ${showQR ? 'active' : ''}`}
                  onClick={() => setShowQR(!showQR)}
                >
                  <QrCode size={20} />
                  <div className="btn-text-col">
                    <span className="btn-main">{showQR ? 'Hide QR Code' : 'Show QR Code'}</span>
                    <span className="btn-sub">Generate dynamic QR for {formatINR(activeSettlementPaise)}</span>
                  </div>
                </button>

                {showQR && (
                  <div className="qr-code-box cozy-card">
                    <div className="qr-header">
                      <span className="qr-title">SCAN TO PAY ME</span>
                      <span className="qr-target-upi num-mono">{meUser.upiId}</span>
                    </div>

                    <div className="qr-svg-wrapper">
                      <QRCodeSVG
                        value={upiPayload}
                        size={210}
                        bgColor="#ffffff"
                        fgColor="#000000"
                        level="M"
                        includeMargin={true}
                      />
                    </div>

                    <div className="qr-amount-caption">
                      Scan with PhonePe, GPay, Paytm or any UPI App to pay <strong className="num-mono">{formatINR(activeSettlementPaise)}</strong>
                    </div>

                    <div className="qr-actions-row">
                      <button type="button" className="btn-copy-upi" onClick={handleCopyUPI}>
                        {copiedUPI ? <Check size={14} /> : <Copy size={14} />}
                        {copiedUPI ? 'UPI ID Copied' : 'Copy UPI ID'}
                      </button>
                      <button
                        type="button"
                        className="btn-mark-received-inline"
                        onClick={handleConfirmSettlement}
                        disabled={isSubmitting || activeSettlementAmount <= 0}
                      >
                        <CheckCircle2 size={14} /> Mark as Received
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Action 3: Remind on WhatsApp */}
            <a
              href={generateWhatsAppReminderLink(
                roommate.name,
                roommate.phoneNumber,
                activeSettlementPaise,
                meUser?.upiId
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="action-btn wa-remind-btn"
            >
              <MessageCircle size={20} />
              <div className="btn-text-col">
                <span className="btn-main">Remind {roommate.name} on WhatsApp</span>
                <span className="btn-sub">Send prefilled payment reminder for {formatINR(activeSettlementPaise)}</span>
              </div>
            </a>
          </div>
        )}

        {/* MODAL UI OPTIONS FOR PAYING MONEY (User Owes Roommate) */}
        {isUserOwesRoommate && (
          <div className="settlement-actions-group">
            <div className="pm-label">PAY MONEY OPTIONS</div>

            {/* Action 1: Mark as Paid (Cash/Offline) */}
            <button
              className="action-btn cash-btn"
              onClick={handleConfirmSettlement}
              disabled={isSubmitting || activeSettlementAmount <= 0}
            >
              <Banknote size={20} />
              <div className="btn-text-col">
                <span className="btn-main">Mark as Paid (Cash/Offline)</span>
                <span className="btn-sub">Deduct {formatINR(activeSettlementPaise)} from your debt</span>
              </div>
            </button>

            {/* Action 2: Pay via UPI App */}
            {!roommate.upiId ? (
              <div className="fallback-banner">
                <AlertCircle size={18} className="fallback-icon" />
                <div className="fallback-text">
                  <span>Add Roommate UPI ID in People tab to pay directly.</span>
                  {onNavigatePeople && (
                    <button type="button" className="inline-link" onClick={() => { onClose(); onNavigatePeople(); }}>
                      Go to People →
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="upi-app-pay-container">
                <div className="upi-buttons-grid">
                  <button
                    type="button"
                    className="action-btn upi-btn"
                    onClick={handleLaunchUPIApp}
                    disabled={activeSettlementAmount <= 0}
                  >
                    <Smartphone size={20} />
                    <div className="btn-text-col">
                      <span className="btn-main">Pay {formatINR(activeSettlementPaise)} via UPI App</span>
                      <span className="btn-sub">Opens GPay, PhonePe, Paytm prefilled for {roommate.upiId}</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    className="action-btn copy-upi-btn"
                    onClick={handleCopyUPI}
                  >
                    {copiedUPI ? <Check size={20} /> : <Copy size={20} />}
                    <div className="btn-text-col">
                      <span className="btn-main">{copiedUPI ? 'UPI ID Copied!' : 'Copy UPI ID'}</span>
                      <span className="btn-sub">{roommate.upiId}</span>
                    </div>
                  </button>
                </div>

                {copiedUPI && (
                  <div className="copy-toast-banner">
                    <CheckCircle2 size={16} />
                    <span>UPI ID copied! Open GPay or PhonePe to pay.</span>
                  </div>
                )}

                <button
                  type="button"
                  className="btn-mark-settled-after-upi"
                  onClick={handleConfirmSettlement}
                  disabled={isSubmitting || activeSettlementAmount <= 0}
                >
                  <CheckCircle2 size={14} /> I've Paid &bull; Mark as Settled
                </button>
              </div>
            )}
          </div>
        )}

        <div className="modal-actions">
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
};
