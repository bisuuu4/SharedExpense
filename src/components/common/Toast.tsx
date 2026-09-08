import React, { useEffect } from 'react';
import { CheckCircle2 } from 'lucide-react';
import './Toast.css';

interface ToastProps {
  message: string;
  onClose: () => void;
  durationMs?: number;
}

export const Toast: React.FC<ToastProps> = ({ message, onClose, durationMs = 3000 }) => {
  useEffect(() => {
    const timer = setTimeout(() => {
      onClose();
    }, durationMs);
    return () => clearTimeout(timer);
  }, [onClose, durationMs]);

  return (
    <div className="cozy-toast-container">
      <div className="cozy-toast">
        <CheckCircle2 size={18} className="toast-icon" />
        <span>{message}</span>
      </div>
    </div>
  );
};
