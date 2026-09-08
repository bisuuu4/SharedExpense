import React, { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import { addTransaction, addSplitTransactionsWithDetails, updateExpense } from '../../db/repositories';
import { calculateEqualSplit, validateCustomSplit } from '../../domain/splitEngine';
import { rupeesToPaise, formatINR, paiseToRupees } from '../../domain/currencyUtils';
import { Category, EditExpenseData, ExpensePayload, ME_ID } from '../../types';
import { X, Plus, Trash2, CheckCircle2, UserCheck } from 'lucide-react';
import './AddExpenseModal.css';

interface AddExpenseModalProps {
  onClose: () => void;
  editData?: EditExpenseData | null;
  onSuccessToast?: (msg: string) => void;
}

export const AddExpenseModal: React.FC<AddExpenseModalProps> = ({ onClose, editData, onSuccessToast }) => {
  const people = useLiveQuery(() => db.people.toArray(), []);

  const [payerId, setPayerId] = useState<string>(editData ? editData.payerId : ME_ID);
  const [selectedBeneficiaries, setSelectedBeneficiaries] = useState<string[]>(editData ? editData.beneficiaryIds : []);
  const [amountRupees, setAmountRupees] = useState<string>(editData ? paiseToRupees(editData.totalAmountPaise).toString() : '');
  const [description, setDescription] = useState<string>(editData ? editData.description : '');
  const [category, setCategory] = useState<Category>(editData ? editData.category : Category.FOOD);
  const [dateStr, setDateStr] = useState<string>(
    editData ? new Date(editData.dateTimestamp).toISOString().substring(0, 10) : new Date().toISOString().substring(0, 10)
  );

  const [splitType, setSplitType] = useState<'EQUAL' | 'CUSTOM'>(editData?.splitType || 'EQUAL');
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

  if (!people) return null;

  const activePeople = people.filter((p) => !p.isArchived);
  const totalBillPaise = rupeesToPaise(amountRupees);
  const isMultiPerson = selectedBeneficiaries.length > 1;

  const toggleBeneficiary = (personId: string) => {
    if (selectedBeneficiaries.includes(personId)) {
      if (selectedBeneficiaries.length === 1) return; // Keep at least one selected
      setSelectedBeneficiaries(selectedBeneficiaries.filter((id) => id !== personId));
    } else {
      setSelectedBeneficiaries([...selectedBeneficiaries, personId]);
    }
  };

  const equalSplitMap = calculateEqualSplit(totalBillPaise, selectedBeneficiaries);

  const customSharesPaise: Record<string, number> = {};
  selectedBeneficiaries.forEach((pId) => {
    const items = lineItemsMap[pId] || [];
    customSharesPaise[pId] = items.reduce((acc, it) => acc + it.amountPaise, 0);
  });

  const activeShares = splitType === 'EQUAL' ? Object.fromEntries(equalSplitMap) : customSharesPaise;
  const customValidation = validateCustomSplit(totalBillPaise, activeShares);

  const handleOpenAddItem = (personId: string) => {
    setAddItemPersonId(personId);
    setNewItemName('');
    setNewItemRupees('');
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

    setLineItemsMap({
      ...lineItemsMap,
      [addItemPersonId]: [...currentItems, newItem]
    });

    setNewItemName('');
    setNewItemRupees('');
    setAddItemPersonId(null);
  };

  const handleRemoveLineItem = (personId: string, itemId: string) => {
    const currentItems = lineItemsMap[personId] || [];
    setLineItemsMap({
      ...lineItemsMap,
      [personId]: currentItems.filter((it) => it.id !== itemId)
    });
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg('');

    if (totalBillPaise <= 0) {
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
          throw new Error(`Allocated total (${formatINR(customValidation.allocated)}) must equal bill total (${formatINR(totalBillPaise)}).`);
        }

        const lineItemsPlain: Record<string, Array<{ name: string; amountPaise: number }>> = {};
        Object.entries(lineItemsMap).forEach(([pId, items]) => {
          lineItemsPlain[pId] = items.map((i) => ({ name: i.name, amountPaise: i.amountPaise }));
        });

        const payload: ExpensePayload = {
          payerId,
          beneficiaryIds: selectedBeneficiaries,
          totalAmountPaise: totalBillPaise,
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
          await addTransaction(payerId, receiverId, totalBillPaise, description, category, timestamp);
        } else {
          if (splitType === 'CUSTOM' && !customValidation.isValid) {
            throw new Error(`Allocated total (${formatINR(customValidation.allocated)}) must equal bill total (${formatINR(totalBillPaise)}).`);
          }

          const lineItemsPlain: Record<string, Array<{ name: string; amountPaise: number }>> = {};
          Object.entries(lineItemsMap).forEach(([pId, items]) => {
            lineItemsPlain[pId] = items.map((i) => ({ name: i.name, amountPaise: i.amountPaise }));
          });

          await addSplitTransactionsWithDetails(
            payerId, selectedBeneficiaries, activeShares,
            lineItemsPlain, totalBillPaise, description, category, timestamp
          );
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

        <form onSubmit={handleSave} className="expense-form">
          <div className="form-row two-col">
            <div className="form-group">
              <label>Amount (₹) *</label>
              <input type="number" step="0.01" placeholder="0.00" value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)} autoFocus className="amount-input num-mono" />
            </div>
            <div className="form-group">
              <label>Description *</label>
              <input type="text" placeholder="e.g. Dinner, Cold Drink" value={description}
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
                  onClick={() => setSplitType('CUSTOM')}>Custom Split (Line Items)</button>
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
                  {selectedBeneficiaries.map((pId) => {
                    const p = activePeople.find((x) => x.id === pId);
                    const items = lineItemsMap[pId] || [];
                    const sharePaise = customSharesPaise[pId] || 0;

                    return (
                      <div key={pId} className="custom-person-card">
                        <div className="cp-header">
                          <span className="cp-name">{pId === ME_ID ? 'ME' : p?.name}</span>
                          <span className="cp-total num-mono">{formatINR(sharePaise)}</span>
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
                          <Plus size={14} /> ADD ITEM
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
                        <span className="valid-lbl"><CheckCircle2 size={14} /> MATCH</span>
                      ) : customValidation.difference > 0 ? (
                        <span className="invalid-lbl">REMAINING {formatINR(customValidation.difference)}</span>
                      ) : (
                        <span className="invalid-lbl">OVER {formatINR(-customValidation.difference)}</span>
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

      {/* Sub-modal: Add Line Item */}
      {addItemPersonId && (
        <div className="modal-overlay sub-modal">
          <div className="sub-modal-content cozy-card">
            <div className="modal-header">
              <h4>Add Line Item</h4>
              <button type="button" onClick={() => setAddItemPersonId(null)}><X size={18} /></button>
            </div>
            <div className="add-item-form">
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
                <button type="button" className="btn-secondary" onClick={() => setAddItemPersonId(null)}>Cancel</button>
                <button type="button" className="btn-primary" onClick={handleConfirmAddItem}>Add Item</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
