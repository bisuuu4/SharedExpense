import React, { useEffect, useState } from 'react';
import { getSplitGroupWithDetails, deleteExpense } from '../../db/repositories';
import { db } from '../../db/database';
import { formatINR } from '../../domain/currencyUtils';
import { Category, EditExpenseData, ME_ID, Person, SplitGroupWithDetails } from '../../types';
import { X, Receipt, Calendar, User, Pencil, Trash2 } from 'lucide-react';
import './DigitalBillModal.css';

interface DigitalBillModalProps {
  groupId: string;
  onClose: () => void;
  onEdit?: (editData: EditExpenseData) => void;
  onDeleteSuccess?: () => void;
}

export const DigitalBillModal: React.FC<DigitalBillModalProps> = ({ groupId, onClose, onEdit, onDeleteSuccess }) => {
  const [details, setDetails] = useState<SplitGroupWithDetails | null>(null);
  const [peopleMap, setPeopleMap] = useState<Record<string, Person>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const data = await getSplitGroupWithDetails(groupId);
      const allPeople = await db.people.toArray();
      const pMap: Record<string, Person> = {};
      allPeople.forEach((p) => {
        pMap[p.id] = p;
      });

      setPeopleMap(pMap);
      setDetails(data);
      setLoading(false);
    }
    load();
  }, [groupId]);

  if (loading || !details) {
    return (
      <div className="modal-overlay">
        <div className="modal-content cozy-card">Loading bill details...</div>
      </div>
    );
  }

  const { group, participants, lineItems } = details;
  const payer = peopleMap[group.payerId];
  const payerName = group.payerId === ME_ID ? (peopleMap[ME_ID]?.nickname || 'Bisu') : payer?.name || 'Unknown';

  const myParticipant = participants.find((p) => p.personId === ME_ID);
  const mySharePaise = myParticipant ? myParticipant.totalSharePaise : 0;

  const totalAllocatedPaise = participants.reduce((acc, p) => acc + p.totalSharePaise, 0);

  const formattedDate = new Date(group.dateTimestamp).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  const handleDelete = async () => {
    if (window.confirm('Are you sure you want to delete this expense? This will recalculate all balances.')) {
      await deleteExpense(groupId);
      onClose();
      if (onDeleteSuccess) {
        onDeleteSuccess();
      }
    }
  };

  const handleEdit = () => {
    if (!details || !onEdit) return;
    const editData: EditExpenseData = {
      expenseId: group.id,
      payerId: group.payerId,
      beneficiaryIds: participants.map((p) => p.personId),
      totalAmountPaise: group.totalAmountPaise,
      description: group.description,
      category: group.categoryName as Category,
      dateTimestamp: group.dateTimestamp,
      splitType: lineItems.length > 0 ? 'CUSTOM' : 'EQUAL',
      lineItemsMap: (() => {
        const map: Record<string, Array<{ id?: string; name: string; amountPaise: number }>> = {};
        participants.forEach((p) => {
          const pItems = lineItems.filter((li) => li.personId === p.personId);
          if (pItems.length > 0) {
            map[p.personId] = pItems.map((item) => ({
              id: item.id,
              name: item.name,
              amountPaise: item.amountPaise
            }));
          }
        });
        return map;
      })()
    };
    onClose();
    onEdit(editData);
  };

  return (
    <div className="modal-overlay">
      <div className="digital-bill-card cozy-card">
        <div className="bill-header">
          <div className="bill-brand">
            <Receipt size={22} className="bill-icon" />
            <span>DIGITAL RECEIPT</span>
          </div>
          <button className="close-btn" onClick={onClose}><X size={20} /></button>
        </div>

        <div className="bill-title-section">
          <h2>{group.description}</h2>
          <div className="bill-meta">
            <span><Calendar size={13} /> {formattedDate}</span>
            <span><User size={13} /> Paid by {payerName}</span>
          </div>
        </div>

        <div className="bill-amount-banner">
          <span className="banner-lbl">TOTAL BILL</span>
          <span className="banner-val num-mono">{formatINR(group.totalAmountPaise)}</span>
        </div>

        <div className="bill-section-divider">SPLIT BREAKDOWN</div>

        <div className="participants-list">
          {participants.map((p) => {
            const person = peopleMap[p.personId];
            const pName = p.personId === ME_ID ? (peopleMap[ME_ID]?.nickname || 'Bisu (ME)') : person?.name || 'Unknown';
            const personItems = lineItems.filter((li) => li.personId === p.personId);

            return (
              <div key={p.id} className="participant-card">
                <div className="p-header-row">
                  <span className="participant-name">{pName}</span>
                  <span className="participant-total num-mono">{formatINR(p.totalSharePaise)}</span>
                </div>

                {personItems.length > 0 && (
                  <div className="itemized-list">
                    {personItems.map((item) => (
                      <div key={item.id} className="item-row">
                        <span className="item-name">{item.name}</span>
                        <span className="item-price num-mono">{formatINR(item.amountPaise)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="bill-footer-summary">
          <div className="summary-row">
            <span>TOTAL ALLOCATED</span>
            <span className="num-mono">{formatINR(totalAllocatedPaise)}</span>
          </div>

          <div className="summary-row highlight">
            <span>YOUR SHARE</span>
            <span className="num-mono">{formatINR(mySharePaise)}</span>
          </div>

          {group.payerId === ME_ID ? (
            <div className="summary-row result receive">
              <span>YOU WILL RECEIVE</span>
              <span className="num-mono">{formatINR(group.totalAmountPaise - mySharePaise)}</span>
            </div>
          ) : (
            <div className="summary-row result owe">
              <span>YOU OWE ({payerName})</span>
              <span className="num-mono">{formatINR(mySharePaise)}</span>
            </div>
          )}
        </div>

        <div className="bill-actions-footer">
          {onEdit && (
            <button type="button" className="btn-edit-expense" onClick={handleEdit}>
              <Pencil size={16} /> Edit Expense
            </button>
          )}
          <button type="button" className="btn-delete-expense" onClick={handleDelete}>
            <Trash2 size={16} /> Delete Expense
          </button>
        </div>
      </div>
    </div>
  );
};

