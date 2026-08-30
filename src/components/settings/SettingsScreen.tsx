import React, { useEffect, useState } from 'react';
import { getUserProfile, updateUserProfile, exportBackup, importBackup, clearAllData } from '../../db/repositories';
import { forceSeedData } from '../../db/seed';
import { BackupDto } from '../../types';
import { User, Download, Upload, Trash2, Sparkles, Check, AlertTriangle } from 'lucide-react';
import { APP_CONFIG } from '../../config/appConfig';
import './SettingsScreen.css';

export const SettingsScreen: React.FC = () => {
  const [nameInput, setNameInput] = useState('');
  const [upiInput, setUpiInput] = useState('');
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Import preview state
  const [importFileContent, setImportFileContent] = useState<string | null>(null);
  const [importDto, setImportDto] = useState<BackupDto | null>(null);
  const [importError, setImportError] = useState<string>('');

  // Clear data confirmation modal
  const [showClearModal, setShowClearModal] = useState(false);

  useEffect(() => {
    async function load() {
      const p = await getUserProfile();
      setNameInput(p.name);
      setUpiInput(p.upiId || '');
    }
    load();
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) return;
    await updateUserProfile(nameInput, upiInput);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2000);
  };

  const handleExportBackup = async () => {
    const data = await exportBackup();
    const jsonStr = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const safeName = APP_CONFIG.name.toLowerCase().replace(/\s+/g, '-');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}-backup_${new Date().toISOString().substring(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError('');
    setImportDto(null);
    setImportFileContent(null);

    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = JSON.parse(text) as BackupDto;

        if (!parsed.backupVersion || !Array.isArray(parsed.people) || !Array.isArray(parsed.transactions)) {
          setImportError('Invalid or corrupted JSON backup file format.');
          return;
        }

        setImportFileContent(text);
        setImportDto(parsed);
      } catch (err) {
        setImportError('Failed to parse JSON file.');
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmImport = async () => {
    if (!importFileContent) return;
    try {
      await importBackup(importFileContent);
      alert('Backup restored successfully!');
      setImportFileContent(null);
      setImportDto(null);
      window.location.reload();
    } catch (err) {
      setImportError((err as Error).message);
    }
  };

  const handleConfirmClearData = async () => {
    await clearAllData();
    setShowClearModal(false);
    alert('All data deleted.');
    window.location.reload();
  };

  const handleSeedData = async () => {
    await forceSeedData();
    alert('Sample test data loaded!');
    window.location.reload();
  };

  return (
    <div className="settings-container">
      <div className="page-header">
        <div>
          <h2>Settings</h2>
          <p className="page-sub">Configure user profile, backups and data</p>
        </div>
      </div>

      {/* User Profile Form */}
      <section className="settings-section cozy-card">
        <div className="section-title">
          <User size={18} className="sec-icon" />
          <h3>YOUR PROFILE</h3>
        </div>

        <form onSubmit={handleSaveProfile} className="settings-form">
          <div className="form-group">
            <label>My Display Name</label>
            <input
              type="text"
              placeholder="e.g. Bisu"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label>My Default UPI ID (Optional)</label>
            <input
              type="text"
              placeholder="e.g. bisu@upi"
              value={upiInput}
              onChange={(e) => setUpiInput(e.target.value)}
            />
          </div>

          <div className="form-footer">
            {savedSuccess && <span className="saved-badge"><Check size={14} /> Saved!</span>}
            <button type="submit" className="btn-primary">Save Profile</button>
          </div>
        </form>
      </section>

      {/* Backup & Export Section */}
      <section className="settings-section cozy-card">
        <div className="section-title">
          <Download size={18} className="sec-icon" />
          <h3>BACKUP & RESTORE</h3>
        </div>

        <div className="actions-list">
          <div className="action-row">
            <div>
              <span className="act-title">Export Backup</span>
              <span className="act-desc">Save a JSON file of your entire database</span>
            </div>
            <button className="btn-secondary" onClick={handleExportBackup}>
              <Download size={16} /> Export JSON
            </button>
          </div>

          <div className="action-row">
            <div>
              <span className="act-title">Import Backup</span>
              <span className="act-desc">Restore database from a previous JSON backup</span>
            </div>
            <label className="btn-secondary file-upload-btn">
              <Upload size={16} /> Select File
              <input type="file" accept=".json" onChange={handleFileChange} hidden />
            </label>
          </div>

          {/* Import Error Banner */}
          {importError && (
            <div className="error-banner">{importError}</div>
          )}

          {/* Import Preview Card */}
          {importDto && (
            <div className="import-preview-box">
              <h4>BACKUP PREVIEW</h4>
              <div className="preview-grid">
                <div><span>Created:</span> <strong>{new Date(importDto.exportedAt).toLocaleDateString()}</strong></div>
                <div><span>People:</span> <strong>{importDto.people.length}</strong></div>
                <div><span>Transactions:</span> <strong>{importDto.transactions.length}</strong></div>
                <div><span>Splits:</span> <strong>{importDto.splitGroups?.length || 0}</strong></div>
              </div>

              <div className="preview-actions">
                <button className="btn-secondary" onClick={() => setImportDto(null)}>Cancel</button>
                <button className="btn-primary" onClick={handleConfirmImport}>Restore Backup</button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Danger Data Management */}
      <section className="settings-section cozy-card danger-zone">
        <div className="section-title">
          <Trash2 size={18} className="sec-icon danger" />
          <h3 className="danger-title">DATA MANAGEMENT</h3>
        </div>

        <div className="action-row">
          <div>
            <span className="act-title">Seed Sample Data</span>
            <span className="act-desc">Populate roommates and transactions for acceptance testing</span>
          </div>
          <button className="btn-secondary" onClick={handleSeedData}>
            Seed Test Data
          </button>
        </div>

        <div className="action-row">
          <div>
            <span className="act-title">Clear All Data</span>
            <span className="act-desc">Permanently wipe all people, expenses, settlements and history</span>
          </div>
          <button className="btn-danger" onClick={() => setShowClearModal(true)}>
            Clear Everything
          </button>
        </div>
      </section>

      {/* About Box */}
      <div className="about-footer">
        <Sparkles size={14} /> {APP_CONFIG.name} v{APP_CONFIG.version} — {APP_CONFIG.tagline}
      </div>

      {/* Clear Confirmation Modal */}
      {showClearModal && (
        <div className="modal-overlay">
          <div className="modal-content cozy-card">
            <div className="modal-header">
              <h3 className="danger-title"><AlertTriangle size={20} /> DELETE ALL DATA?</h3>
            </div>
            <p className="clear-modal-desc">
              This action will permanently delete all people, expenses, settlements, and split history. This action cannot be undone.
            </p>

            <div className="modal-actions">
              <button className="btn-secondary" onClick={() => setShowClearModal(false)}>
                Cancel
              </button>
              <button className="btn-secondary" onClick={handleExportBackup}>
                Export Backup First
              </button>
              <button className="btn-danger" onClick={handleConfirmClearData}>
                DELETE EVERYTHING
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
