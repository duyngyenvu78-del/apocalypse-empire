import type { ReactNode } from 'react';

interface Props {
  title?: string;
  onClose?: () => void;
  children: ReactNode;
  className?: string;
}

export function Modal({ title, onClose, children, className }: Props) {
  return (
    <div className="overlay modal-overlay" onClick={onClose}>
      <div className={`modal de-modal${className ? ` ${className}` : ''}`} onClick={(e) => e.stopPropagation()}>
        {title && <h3>{title}</h3>}
        {children}
      </div>
    </div>
  );
}
