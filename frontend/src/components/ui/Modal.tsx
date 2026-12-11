import React, { useRef } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { Button } from './primitives';

interface ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidth?: string;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onOpenChange,
  title,
  description,
  children,
  maxWidth = 'max-w-lg',
}) => {
  const opener = useRef<HTMLElement | null>(null);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/[.55]" />
        <Dialog.Content
          {...(!description ? { 'aria-describedby': undefined } : {})}
          onOpenAutoFocus={() => {
            const active = document.activeElement;
            opener.current = active instanceof HTMLElement && active !== document.body ? active : null;
          }}
          onCloseAutoFocus={(event) => {
            // These dialogs are controlled by buttons outside the Radix root.
            if (!opener.current?.isConnected) return;
            event.preventDefault();
            opener.current.focus({ preventScroll: true });
            opener.current = null;
          }}
          className={`mocha-modal fixed left-1/2 top-1/2 z-50 w-[94vw] ${maxWidth} -translate-x-1/2 -translate-y-1/2 border bg-card p-4 sm:p-6 shadow-xl max-h-[90dvh] overflow-y-auto`}
        >
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <Dialog.Title className="mocha-modal-title text-lg font-semibold text-foreground">{title}</Dialog.Title>
              {description && <Dialog.Description className="text-xs text-muted-foreground mt-1">{description}</Dialog.Description>}
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close dialog"
                className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirm',
  destructive = false,
  loading = false,
  onConfirm,
}) => (
  <Modal open={open} onOpenChange={onOpenChange} title={title} description={description} maxWidth="max-w-md">
    <div className="flex justify-end gap-2 mt-4">
      <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
        Cancel
      </Button>
      <Button variant={destructive ? 'destructive' : 'default'} onClick={onConfirm} disabled={loading}>
        {loading ? 'Processing...' : confirmLabel}
      </Button>
    </div>
  </Modal>
);
