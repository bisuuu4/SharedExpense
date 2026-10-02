import React, { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import { addTransaction, addSplitTransactionsWithDetails, updateExpense, getFavoriteItems, getAccounts, recordAccountExpenseOut } from '../../db/repositories';
import { calculateEqualSplit, validateCustomSplit, autoBalanceCustomSplit } from '../../domain/splitEngine';
import { rupeesToPaise, formatINR, paiseToRupees } from '../../domain/currencyUtils';
import { evaluateMathExpression, containsMathOperator } from '../../utils/mathParser';
import { Category, EditExpenseData, ExpensePayload, ME_ID, FavoriteItem } from '../../types';
import { X, Plus, Trash2, CheckCircle2, UserCheck, RotateCcw, Lock, Unlock, ShoppingBag } from 'lucide-react';
import './AddExpenseModal.css';

interface AddExpenseModalProps {
  onClose: () => void;
  editData?: EditExpenseData | null;
  onSuccessToast?: (msg: string) => void;
}

export const AddExpenseModal: React.FC<AddExpenseModalProps> = ({ onClose, editData, onSuccessToast }) => {
  const people = useLiveQuery(() => db.people.toArray(), []);
  const favoriteItems = useLiveQuery(() => getFavoriteItems(), []);
  const accounts = useLiveQuery(() => getAccounts(), []);

  const [payerId, setPayerId] = useState<string>(editData ? editData.payerId : ME_ID);
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [selectedBeneficiaries, setSelectedBeneficiaries] = useState<string[]>(editData ? editData.beneficiaryIds : []);
  const [amountRupees, setAmountRupees] = useState<string>(editData ? paiseToRupees(editData.totalAmountPaise).toString() : '');

  useEffect(() => {
    if (accounts && accounts.length > 0 && !selectedAccountId) {
      const primary = accounts.find((a) => a.isDefaultPrimary) || accounts[0];
      setSelectedAccountId(primary.id);
    }
  }, [accounts]);

  const [description, setDescription] = useState<string>(editData ? editData.description : '');
  const [category, setCategory] = useState<Category>(editData ? editData.category : Category.FOOD);
  const [dateStr, setDateStr] = useState<string>(
    editData ? new Date(editData.dateTimestamp).toISOString().substring(0, 10) : new Date().toISOString().substring(0, 10)
  );

  const [splitType, setSplitType] = useState<'EQUAL' | 'CUSTOM'>(editData?.splitType || 'EQUAL');

  // Custom line items state
  const [lineItemsMap, setLineItemsMap] = useState<Record<string, Array<{ id: string; name: string; amountPaise: number }>>>(() => {
    if (!editData?.lineItemsMap) return {};
    const map: Record<string, Array<{ id: string; name: string; amountPaise: number }>> = {};
    Object.entries(editData.lineItemsMap).forEach(([pId, items]) => {
      map[pId] = items.map((it) => ({
        id: it.id || 'li_tmp_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
        name: it.name,
        amountPaise: it.amountPaise
      }));
    });
    return map;
  });

  // Custom split share state (for direct amount entry & auto-balancing)
  const [customDirectPaise, setCustomDirectPaise] = useState<Record<string, number>>({});
  const [lockedParticipants, setLockedParticipants] = useState<Set<string>>(new Set());

  // Quick Cart state: itemId -> count
  const [cartCounts, setCartCounts] = useState<Record<string, number>>({});

  const [addItemPersonId, setAddItemPersonId] = useState<string | null>(null);
  const [newItemName, setNewItemName] = useState<string>('');
  const [newItemRupees, setNewItemRupees] = useState<string>('');

  const [errorMsg, setErrorMsg] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Auto-select first active roommate on initial load if creating new expense and none selected
  useEffect(() => {
    if (people && !editData && selectedBeneficiaries.length === 0) {
      const activeRoommates = people.filter((p) => !p.isArchived && p.id !== ME_ID);
      if (activeRoommates.length > 0) {
        setSelectedBeneficiaries([activeRoommates[0].id]);
      }
    }
  }, [people, editData]);

  // Math evaluator live preview
  const mathEvaluatedResult = containsMathOperator(amountRupees) ? evaluateMathExpression(amountRupees) : null;
  const effectiveAmountRupees = mathEvaluatedResult !== null ? mathEvaluatedResult : (parseFloat(amountRupees) || 0);
  const totalBillPaise = Math.round(effectiveAmountRupees * 100);

  const isMultiPerson = selectedBeneficiaries.length > 1;

  // Compute equal split map
  const equalSplitMap = calculateEqualSplit(totalBillPaise, selectedBeneficiaries);

  // When total bill changes or locked shares change in custom split mode, auto-balance unlocked participants
  useEffect(() => {
    if (people && splitType === 'CUSTOM' && selectedBeneficiaries.length > 0) {
      const initialShares: Record<string, number> = {};
      selectedBeneficiaries.forEach((pId) => {
        const itemsSum = (lineItemsMap[pId] || []).reduce((acc, it) => acc + it.amountPaise, 0);
        initialShares[pId] = itemsSum > 0 ? itemsSum : (customDirectPaise[pId] ?? (equalSplitMap.get(pId) || 0));
      });

      const balanced = autoBalanceCustomSplit(totalBillPaise, lockedParticipants, initialShares, selectedBeneficiaries);
      setCustomDirectPaise(balanced);
    }
  }, [people, totalBillPaise, selectedBeneficiaries.join(','), splitType]);

  if (!people) return null;

  const activePeople = people.filter((p) => !p.isArchived);

  const toggleBeneficiary = (personId: string) => {
    if (selectedBeneficiaries.includes(personId)) {
      if (selectedBeneficiaries.length === 1) return; // Keep at least one selected
      const updated = selectedBeneficiaries.filter((id) => id !== personId);
      setSelectedBeneficiaries(updated);

      const newLocked = new Set(lockedParticipants);
      newLocked.delete(personId);
      setLockedParticipants(newLocked);
    } else {
      const updated = [...selectedBeneficiaries, personId];
      setSelectedBeneficiaries(updated);
    }
  };

  // Compute final custom shares
  const customSharesPaise: Record<string, number> = {};
  selectedBeneficiaries.forEach((pId) => {
    const items = lineItemsMap[pId] || [];
    const itemsSum = items.reduce((acc, it) => acc + it.amountPaise, 0);
    customSharesPaise[pId] = itemsSum > 0 ? itemsSum : (customDirectPaise[pId] || 0);
  });

  const activeShares = splitType === 'EQUAL' ? Object.fromEntries(equalSplitMap) : customSharesPaise;
  const customValidation = validateCustomSplit(totalBillPaise, activeShares);

  // Handle manual edit of custom share for a person
  const handleCustomShareChange = (personId: string, valueStr: string) => {
    const newRupees = parseFloat(valueStr) || 0;
    const newPaise = Math.round(newRupees * 100);

    const newLocked = new Set(lockedParticipants);
    newLocked.add(personId);
    setLockedParticipants(newLocked);

    const updatedShares = { ...customDirectPaise, [personId]: newPaise };
    const rebalanced = autoBalanceCustomSplit(totalBillPaise, newLocked, updatedShares, selectedBeneficiaries);
    setCustomDirectPaise(rebalanced);
  };

  const handleResetCustomLocks = () => {
    setLockedParticipants(new Set());
    const equalShares = Object.fromEntries(calculateEqualSplit(totalBillPaise, selectedBeneficiaries));
    setCustomDirectPaise(equalShares);
  };

  // Helper to format cart description: e.g. "5x Milk, 1x Water"
  const formatCartDescription = (counts: Record<string, number>, favItems: FavoriteItem[] = []) => {
    const parts: string[] = [];
    Object.entries(counts).forEach(([itemId, count]) => {
      if (count > 0) {
        const item = favItems.find((f) => f.id === itemId);
        if (item) {
          parts.push(`${count}x ${item.name}`);
        }
      }
    });
    return parts.join(', ');
  };

  // Quick Cart item click handlers
  const handleIncrementCartItem = (item: FavoriteItem) => {
    const currentCount = cartCounts[item.id] || 0;
    const newCount = currentCount + 1;
    const newCounts = { ...cartCounts, [item.id]: newCount };
    setCartCounts(newCounts);

    // Update total amount
    const itemRupees = item.defaultAmountPaise / 100;
    const newTotalRupees = (effectiveAmountRupees + itemRupees).toFixed(2);
    setAmountRupees(newTotalRupees);

    // Grouped description auto-formatting: 5x Milk, 1x Water
    const formattedDesc = formatCartDescription(newCounts, favoriteItems || []);
    if (formattedDesc) {
      setDescription(formattedDesc);
    }

    setCategory(item.category);
  };

  const handleDecrementCartItem = (item: FavoriteItem) => {
    const currentCount = cartCounts[item.id] || 0;
    if (currentCount <= 0) return;
    const newCount = currentCount - 1;
    const newCounts = { ...cartCounts, [item.id]: newCount };
    setCartCounts(newCounts);

    const itemRupees = item.defaultAmountPaise / 100;
    const newTotalRupees = Math.max(0, effectiveAmountRupees - itemRupees).toFixed(2);
    setAmountRupees(newTotalRupees);

    const formattedDesc = formatCartDescription(newCounts, favoriteItems || []);
    setDescription(formattedDesc);
  };

  const handleBlurAmount = () => {
    if (mathEvaluatedResult !== null) {
      setAmountRupees(mathEvaluatedResult.toFixed(2));
    }
  };

  const handleOpenAddItem = (personId: string) => {
    setAddItemPersonId(personId);
    setNewItemName('');
    setNewItemRupees('');
  };

  // Add favorite item directly to a roommate's custom share
  const handleAddFavoriteToPerson = (personId: string, item: FavoriteItem) => {
    const currentItems = lineItemsMap[personId] || [];
    const newItem = {
      id: 'li_fav_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      name: item.name,
      amountPaise: item.defaultAmountPaise
    };

    const updatedLineItemsMap = {
      ...lineItemsMap,
      [personId]: [...currentItems, newItem]
    };
    setLineItemsMap(updatedLineItemsMap);

    // Lock roommate share
    const newLocked = new Set(lockedParticipants);
    newLocked.add(personId);
    setLockedParticipants(newLocked);

    // Calculate updated share for person & auto-balance unlocked roommates
    const newPersonSharePaise = updatedLineItemsMap[personId].reduce((acc, it) => acc + it.amountPaise, 0);
    const updatedShares = { ...customDirectPaise, [personId]: newPersonSharePaise };
    const rebalanced = autoBalanceCustomSplit(totalBillPaise, newLocked, updatedShares, selectedBeneficiaries);
    setCustomDirectPaise(rebalanced);
  };

  const handleConfirmAddItem = () => {
    if (!addItemPersonId) return;

    const itemPaise = rupeesToPaise(newItemRupees);
    if (!newItemName.trim() || itemPaise <= 0) return;

    const currentItems = lineItemsMap[addItemPersonId] || [];
    const newItem = {
      id: 'li_tmp_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      name: newItemName.trim(),
      amountPaise: itemPaise
    };

    const updatedLineItemsMap = {
      ...lineItemsMap,
      [addItemPersonId]: [...currentItems, newItem]
    };
    setLineItemsMap(updatedLineItemsMap);

    // Lock roommate share
    const newLocked = new Set(lockedParticipants);
    newLocked.add(addItemPersonId);
    setLockedParticipants(newLocked);

    // Calculate updated share for person & auto-balance unlocked roommates
    const newPersonSharePaise = updatedLineItemsMap[addItemPersonId].reduce((acc, it) => acc + it.amountPaise, 0);
    const updatedShares = { ...customDirectPaise, [addItemPersonId]: newPersonSharePaise };
    const rebalanced = autoBalanceCustomSplit(totalBillPaise, newLocked, updatedShares, selectedBeneficiaries);
    setCustomDirectPaise(rebalanced);

    setNewItemName('');
    setNewItemRupees('');
    setAddItemPersonId(null);
  };

  const handleRemoveLineItem = (personId: string, itemId: string) => {
    const currentItems = lineItemsMap[personId] || [];
    const updatedItems = currentItems.filter((it) => it.id !== itemId);
    const updatedLineItemsMap = {
      ...lineItemsMap,
      [personId]: updatedItems
    };
    setLineItemsMap(updatedLineItemsMap);

    const newPersonSharePaise = updatedItems.reduce((acc, it) => acc + it.amountPaise, 0);
    const updatedShares = { ...customDirectPaise, [personId]: newPersonSharePaise };
    const rebalanced = autoBalanceCustomSplit(totalBillPaise, lockedParticipants, updatedShares, selectedBeneficiaries);
    setCustomDirectPaise(rebalanced);
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg('');

    // If math expression is entered, resolve it first
    let finalBillPaise = totalBillPaise;
    if (mathEvaluatedResult !== null) {
      setAmountRupees(mathEvaluatedResult.toFixed(2));
      finalBillPaise = Math.round(mathEvaluatedResult * 100);
    }

    if (finalBillPaise <= 0) {
      setErrorMsg('Please enter a valid amount.');
      return;
    }
    if (!description.trim()) {
      setErrorMsg('Please enter a description.');
      return;
    }
    if (selectedBeneficiaries.length === 0) {
      setErrorMsg('Please select at least one person under "PAID FOR?".');
      return;
    }

    const now = new Date();
    const selectedDate = new Date(dateStr + 'T' + now.toTimeString().split(' ')[0]);
    const timestamp = isNaN(selectedDate.getTime()) ? now.getTime() : selectedDate.getTime();

    setIsSubmitting(true);
    try {
      if (editData) {
        if (splitType === 'CUSTOM' && isMultiPerson && !customValidation.isValid) {
          throw new Error(`Allocated total (${formatINR(customValidation.allocated)}) must equal bill total (${formatINR(finalBillPaise)}).`);
        }

        const lineItemsPlain: Record<string, Array<{ name: string; amountPaise: number }>> = {};
        Object.entries(lineItemsMap).forEach(([pId, items]) => {
          lineItemsPlain[pId] = items.map((i) => ({ name: i.name, amountPaise: i.amountPaise }));
        });

        const payload: ExpensePayload = {
          payerId,
          beneficiaryIds: selectedBeneficiaries,
          totalAmountPaise: finalBillPaise,
          description: description.trim(),
          category,
          dateTimestamp: timestamp,
          splitType,
          splitAmounts: activeShares,
          lineItemsMap: lineItemsPlain
        };

        await updateExpense(editData.expenseId, payload);
        if (onSuccessToast) {
          onSuccessToast('Expense updated & balances recalculated');
        }
      } else {
        if (!isMultiPerson) {
          const receiverId = selectedBeneficiaries[0];
          if (payerId === receiverId) {
            throw new Error('Payer and beneficiary cannot be the same person for a single expense.');
          }
          const tx = await addTransaction(payerId, receiverId, finalBillPaise, description, category, timestamp);
          if (payerId === ME_ID && selectedAccountId) {
            await recordAccountExpenseOut(selectedAccountId, finalBillPaise, description.trim(), category, timestamp, tx.id);
          }
        } else {
          if (splitType === 'CUSTOM' && !customValidation.isValid) {
            throw new Error(`Allocated total (${formatINR(customValidation.allocated)}) must equal bill total (${formatINR(finalBillPaise)}).`);
          }

          const lineItemsPlain: Record<string, Array<{ name: string; amountPaise: number }>> = {};
          Object.entries(lineItemsMap).forEach(([pId, items]) => {
            lineItemsPlain[pId] = items.map((i) => ({ name: i.name, amountPaise: i.amountPaise }));
          });

          const splitTxs = await addSplitTransactionsWithDetails(
            payerId, selectedBeneficiaries, activeShares,
            lineItemsPlain, finalBillPaise, description, category, timestamp
          );
          if (payerId === ME_ID && selectedAccountId && splitTxs.length > 0) {
            await recordAccountExpenseOut(selectedAccountId, finalBillPaise, description.trim(), category, timestamp, splitTxs[0].groupId || undefined);
          }
        }

        if (onSuccessToast) {
          onSuccessToast('Expense saved & balances updated');
        }
      }
      onClose();
    } catch (err) {
      setErrorMsg((err as Error).message);
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="add-expense-card cozy-card">
        <div className="modal-header">
          <h3>{editData ? 'Edit Expense' : 'Add Expense'}</h3>
          <button type="button" onClick={onClose}><X size={20} /></button>
        </div>

        {errorMsg && <div className="error-banner">{errorMsg}</div>}

        {/* QUICK CART CHIPS BAR */}
        {favoriteItems && favoriteItems.length > 0 && (
          <div className="quick-cart-section">
            <div className="quick-cart-header">
              <ShoppingBag size={14} className="cart-icon" />
              <span>QUICK CART CHIPS</span>
            </div>
            <div className="quick-cart-chips">
              {favoriteItems.map((item) => {
                const count = cartCounts[item.id] || 0;
                return (
                  <div key={item.id} className={`cart-chip ${count > 0 ? 'active' : ''}`}>
                    <span className="chip-name" onClick={() => handleIncrementCartItem(item)}>
                      + {item.name} <span className="chip-price">₹{(item.defaultAmountPaise / 100).toFixed(0)}</span>
                    </span>
                    {count > 0 && (
                      <div className="stepper-controls">
                        <button type="button" className="step-btn" onClick={() => handleDecrementCartItem(item)}>-</button>
                        <span className="step-count">{count}</span>
                        <button type="button" className="step-btn" onClick={() => handleIncrementCartItem(item)}>+</button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <form onSubmit={handleSave} className="expense-form">
          <div className="form-row two-col">
            <div className="form-group relative">
              <div className="label-with-preview">
                <label>Amount (₹) *</label>
                {mathEvaluatedResult !== null && (
                  <span className="math-preview-badge">= ₹{mathEvaluatedResult.toFixed(2)}</span>
                )}
              </div>
              <input
                type="text"
                placeholder="0.00"
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                onBlur={handleBlurAmount}
                autoFocus
                className="amount-input num-mono"
              />
            </div>
            <div className="form-group">
              <label>Description *</label>
              <input type="text" placeholder="e.g. Dinner, 5x Milk, 1x Water" value={description}
                onChange={(e) => setDescription(e.target.value)} />
            </div>
          </div>

          <div className="form-row two-col">
            <div className="form-group">
              <label>Category</label>
              <select value={category} onChange={(e) => setCategory(e.target.value as Category)}>
                {Object.values(Category).map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Date</label>
              <input type="date" value={dateStr} onChange={(e) => setDateStr(e.target.value)} />
            </div>
          </div>

          {/* WHO PAID */}
          <div className="form-group">
            <label>WHO PAID?</label>
            <div className="person-chips-row">
              {activePeople.map((p) => (
                <button key={p.id} type="button"
                  className={`person-chip ${payerId === p.id ? 'selected' : ''}`}
                  onClick={() => setPayerId(p.id)}>
                  <div className="chip-dot" style={{ backgroundColor: p.colorHex }} />
                  <span>{p.id === ME_ID ? 'ME' : p.name}</span>
                </button>
              ))}
            </div>
          </div>

          {payerId === ME_ID && accounts && accounts.length > 0 && (
            <div className="form-group">
              <label>PAID FROM ACCOUNT (CASHBOOK)</label>
              <select
                value={selectedAccountId}
                onChange={(e) => setSelectedAccountId(e.target.value)}
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.type}) {a.isDefaultPrimary ? '★ Primary' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}


          {/* PAID FOR */}
          <div className="form-group">
            <div className="label-with-hint">
              <label>PAID FOR?</label>
              <span className="hint-text">Tap multiple for Split</span>
            </div>
            <div className="person-chips-row">
              {activePeople.map((p) => {
                const isSelected = selectedBeneficiaries.includes(p.id);
                return (
                  <button key={p.id} type="button"
                    className={`person-chip ${isSelected ? 'selected-multi' : ''}`}
                    onClick={() => toggleBeneficiary(p.id)}>
                    {isSelected && <UserCheck size={14} className="check-icon" />}
                    <div className="chip-dot" style={{ backgroundColor: p.colorHex }} />
                    <span>{p.id === ME_ID ? 'ME' : p.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* SPLIT SECTION */}
          {isMultiPerson && (
            <div className="split-section">
              <div className="split-tabs">
                <button type="button" className={`split-tab ${splitType === 'EQUAL' ? 'active' : ''}`}
                  onClick={() => setSplitType('EQUAL')}>Equal Split</button>
                <button type="button" className={`split-tab ${splitType === 'CUSTOM' ? 'active' : ''}`}
                  onClick={() => setSplitType('CUSTOM')}>Custom Split (Auto-Balance)</button>
              </div>

              {splitType === 'EQUAL' && (
                <div className="split-summary-box">
                  <div className="summary-title">EQUAL SPLIT ({selectedBeneficiaries.length} PEOPLE)</div>
                  <div className="shares-list">
                    {selectedBeneficiaries.map((pId) => {
                      const p = activePeople.find((x) => x.id === pId);
                      return (
                        <div key={pId} className="share-row">
                          <span>{pId === ME_ID ? 'ME' : p?.name}</span>
                          <span className="num-mono">{formatINR(equalSplitMap.get(pId) || 0)}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {splitType === 'CUSTOM' && (
                <div className="custom-split-box">
                  <div className="custom-split-header flex-between mb-2">
                    <span className="text-muted text-xs">Edit share or tap + ADD ITEM to assign items. Unlocked shares auto-balance.</span>
                    {lockedParticipants.size > 0 && (
                      <button type="button" className="btn-reset-split" onClick={handleResetCustomLocks}>
                        <RotateCcw size={12} /> Unlock & Auto-Split
                      </button>
                    )}
                  </div>

                  {selectedBeneficiaries.map((pId) => {
                    const p = activePeople.find((x) => x.id === pId);
                    const items = lineItemsMap[pId] || [];
                    const isLocked = lockedParticipants.has(pId);
                    const currentSharePaise = customSharesPaise[pId] || 0;
                    const currentShareRupees = (currentSharePaise / 100).toString();

                    return (
                      <div key={pId} className={`custom-person-card ${isLocked ? 'locked' : ''}`}>
                        <div className="cp-header">
                          <span className="cp-name flex-center gap-1">
                            {isLocked ? <Lock size={12} className="lock-icon" /> : <Unlock size={12} className="unlock-icon" />}
                            {pId === ME_ID ? 'ME' : p?.name}
                          </span>
                          <div className="cp-input-wrap">
                            <span>₹</span>
                            <input
                              type="number"
                              step="0.01"
                              className="cp-share-input num-mono"
                              value={currentShareRupees}
                              onChange={(e) => handleCustomShareChange(pId, e.target.value)}
                            />
                          </div>
                        </div>

                        {items.length > 0 && (
                          <div className="cp-items-list">
                            {items.map((it) => (
                              <div key={it.id} className="cp-item">
                                <span>{it.name}</span>
                                <div className="cp-item-right">
                                  <span className="num-mono">{formatINR(it.amountPaise)}</span>
                                  <button type="button" onClick={() => handleRemoveLineItem(pId, it.id)}>
                                    <Trash2 size={13} color="#ff5555" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        <button type="button" className="btn-add-item" onClick={() => handleOpenAddItem(pId)}>
                          <Plus size={14} /> ADD ITEM / FAVORITE
                        </button>
                      </div>
                    );
                  })}

                  <div className={`allocation-status ${customValidation.isValid ? 'valid' : 'invalid'}`}>
                    <div>
                      <span>BILL: {formatINR(totalBillPaise)}</span> |
                      <span> ALLOCATED: {formatINR(customValidation.allocated)}</span>
                    </div>
                    <div>
                      {customValidation.isValid ? (
                        <span className="valid-lbl"><CheckCircle2 size={14} /> BALANCED</span>
                      ) : customValidation.difference > 0 ? (
                        <span className="invalid-lbl">UNALLOCATED {formatINR(customValidation.difference)}</span>
                      ) : (
                        <span className="invalid-lbl">EXCEEDS BY {formatINR(-customValidation.difference)}</span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => handleSave()}
              disabled={isSubmitting || (isMultiPerson && splitType === 'CUSTOM' && !customValidation.isValid)}
            >
              {isSubmitting ? 'Saving...' : editData ? 'Update Expense' : 'Save Expense'}
            </button>
          </div>
        </form>
      </div>

      {/* Sub-modal: Add Line Item / Favorite Selector */}
      {addItemPersonId && (
        <div className="modal-overlay sub-modal">
          <div className="sub-modal-content cozy-card">
            <div className="modal-header">
              <h4>Add Item for {addItemPersonId === ME_ID ? 'ME' : activePeople.find((p) => p.id === addItemPersonId)?.name}</h4>
              <button type="button" onClick={() => setAddItemPersonId(null)}><X size={18} /></button>
            </div>

            {/* Favorite Items Quick Selector */}
            {favoriteItems && favoriteItems.length > 0 && (
              <div className="sub-modal-fav-section">
                <div className="sub-modal-fav-header">
                  <ShoppingBag size={13} className="cart-icon" />
                  <span>TAP TO ASSIGN FAVORITE ITEM</span>
                </div>
                <div className="sub-modal-fav-chips">
                  {favoriteItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="sub-fav-chip"
                      onClick={() => handleAddFavoriteToPerson(addItemPersonId, item)}
                    >
                      + {item.name} <span className="chip-price">₹{(item.defaultAmountPaise / 100).toFixed(0)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="add-item-form">
              <div className="sub-modal-divider"><span>OR CUSTOM ITEM</span></div>
              <div className="form-group">
                <label>Item Name</label>
                <input
                  type="text"
                  placeholder="e.g. Coke, Smoke, Meal"
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleConfirmAddItem(); }}
                  autoFocus
                />
              </div>
              <div className="form-group">
                <label>Amount (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  value={newItemRupees}
                  onChange={(e) => setNewItemRupees(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleConfirmAddItem(); }}
                  className="num-mono"
                />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn-secondary" onClick={() => setAddItemPersonId(null)}>Done</button>
                <button type="button" className="btn-primary" onClick={handleConfirmAddItem}>Add Custom</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
