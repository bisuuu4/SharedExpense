import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import { addPerson, updatePerson, archivePerson } from '../../db/repositories';
import { ME_ID, Person } from '../../types';
import { UserPlus, Edit2, Archive, Check, X, QrCode, Phone } from 'lucide-react';
import './PeopleScreen.css';

const NEON_COLORS = ['#00F0FF', '#00FF66', '#FF007F', '#FFE600', '#9D00FF', '#FF6B00'];

interface PeopleScreenProps {
  onSelectPerson?: (person: Person) => void;
}

export const PeopleScreen: React.FC<PeopleScreenProps> = ({ onSelectPerson }) => {
  const people = useLiveQuery(() => db.people.toArray(), []);

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingPerson, setEditingPerson] = useState<Person | null>(null);

  // Form State
  const [name, setName] = useState('');
  const [nickname, setNickname] = useState('');
  const [upiId, setUpiId] = useState('');
  const [phone, setPhone] = useState('');
  const [colorHex, setColorHex] = useState(NEON_COLORS[0]);
  const [errorMsg, setErrorMsg] = useState('');

  if (!people) return <div className="loading-state">Loading roommates...</div>;

  const activeRoommates = people.filter((p) => p.id !== ME_ID && !p.isArchived);
  const archivedRoommates = people.filter((p) => p.id !== ME_ID && p.isArchived);

  const openAdd = () => {
    setName('');
    setNickname('');
    setUpiId('');
    setPhone('');
    setColorHex(NEON_COLORS[Math.floor(Math.random() * NEON_COLORS.length)]);
    setErrorMsg('');
    setEditingPerson(null);
    setShowAddModal(true);
  };

  const openEdit = (p: Person) => {
    setEditingPerson(p);
    setName(p.name);
    setNickname(p.nickname || '');
    setUpiId(p.upiId || '');
    setPhone(p.phoneNumber || '');
    setColorHex(p.colorHex || NEON_COLORS[0]);
    setErrorMsg('');
    setShowAddModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('Name is required');
      return;
    }

    try {
      if (editingPerson) {
        await updatePerson({
          ...editingPerson,
          name: name.trim(),
          nickname: nickname.trim() || null,
          upiId: upiId.trim() || null,
          phoneNumber: phone.trim() || null,
          colorHex
        });
      } else {
        await addPerson(name, nickname, colorHex, upiId, phone);
      }
      setShowAddModal(false);
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleToggleArchive = async (p: Person) => {
    await archivePerson(p.id, !p.isArchived);
  };

  return (
    <div className="people-container">
      <div className="page-header">
        <div>
          <h2>Roommates</h2>
          <p className="page-sub">Manage people you regularly share expenses with</p>
        </div>
        <button className="btn-add-person" onClick={openAdd}>
          <UserPlus size={18} />
          <span>Add Person</span>
        </button>
      </div>

      <div className="people-section">
        <h3>ACTIVE ({activeRoommates.length})</h3>
        {activeRoommates.length === 0 ? (
          <div className="empty-people cozy-card">No active roommates. Tap Add Person to begin.</div>
        ) : (
          <div className="people-list">
            {activeRoommates.map((p) => (
              <div key={p.id} className="person-row cozy-card">
                <div className="p-avatar" style={{ backgroundColor: p.colorHex, cursor: 'pointer' }} onClick={() => onSelectPerson && onSelectPerson(p)}>
                  {p.name.charAt(0).toUpperCase()}
                </div>
                <div className="p-details" style={{ cursor: 'pointer' }} onClick={() => onSelectPerson && onSelectPerson(p)}>
                  <div className="p-name-row">
                    <span className="p-name">{p.name}</span>
                    {p.nickname && <span className="p-nick">({p.nickname})</span>}
                  </div>
                  <div className="p-meta-row">
                    {p.upiId ? (
                      <span className="p-upi"><QrCode size={12} /> {p.upiId}</span>
                    ) : (
                      <span className="p-no-upi">No UPI ID set</span>
                    )}
                    {p.phoneNumber && (
                      <span className="p-phone"><Phone size={12} /> {p.phoneNumber}</span>
                    )}
                  </div>
                </div>
                <div className="p-actions">
                  <button className="icon-action-btn" onClick={() => openEdit(p)} title="Edit">
                    <Edit2 size={16} />
                  </button>
                  <button className="icon-action-btn" onClick={() => handleToggleArchive(p)} title="Archive">
                    <Archive size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {archivedRoommates.length > 0 && (
        <div className="people-section archived">
          <h3>ARCHIVED ({archivedRoommates.length})</h3>
          <div className="people-list">
            {archivedRoommates.map((p) => (
              <div key={p.id} className="person-row cozy-card archived-row">
                <div className="p-avatar muted" style={{ backgroundColor: p.colorHex }}>
                  {p.name.charAt(0).toUpperCase()}
                </div>
                <div className="p-details">
                  <span className="p-name">{p.name}</span>
                  <span className="p-status">Archived</span>
                </div>
                <button className="btn-unarchive" onClick={() => handleToggleArchive(p)}>
                  Unarchive
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add / Edit Person Modal */}
      {showAddModal && (
        <div className="modal-overlay">
          <div className="modal-content cozy-card">
            <div className="modal-header">
              <h3>{editingPerson ? 'Edit Roommate' : 'Add Roommate'}</h3>
              <button onClick={() => setShowAddModal(false)}><X size={20} /></button>
            </div>

            {errorMsg && <div className="error-banner">{errorMsg}</div>}

            <form onSubmit={handleSave} className="person-form">
              <div className="form-group">
                <label>Name *</label>
                <input
                  type="text"
                  placeholder="e.g. Rahul"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoFocus
                />
              </div>

              <div className="form-group">
                <label>Nickname (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Rahu"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>UPI ID (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. rahul@upi"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>WhatsApp Phone Number (Optional)</label>
                <input
                  type="tel"
                  placeholder="e.g. 9876543210 (10 digits)"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                />
              </div>

              <div className="form-group">
                <label>Avatar Color</label>
                <div className="color-picker">
                  {NEON_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`color-dot ${colorHex === c ? 'selected' : ''}`}
                      style={{ backgroundColor: c }}
                      onClick={() => setColorHex(c)}
                    >
                      {colorHex === c && <Check size={14} color="#000" />}
                    </button>
                  ))}
                </div>
              </div>

              <div className="modal-actions">
                <button type="button" className="btn-secondary" onClick={() => setShowAddModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  {editingPerson ? 'Update' : 'Add Person'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
