'use client';

import { Modal } from '@heroui/react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/cn';

type DialogProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  className?: string;
  animateClassName?: string;
};

export function Dialog({
  open,
  onClose,
  title,
  children,
  className,
  animateClassName = 'anim-claim-reveal',
}: DialogProps) {
  return (
    <Modal.Backdrop isOpen={open} onOpenChange={(next) => !next && onClose()}>
      <Modal.Container>
        <Modal.Dialog className={cn('sm:max-w-md', animateClassName, className)}>
          <Modal.CloseTrigger />
          <Modal.Header>
            <Modal.Heading>{title}</Modal.Heading>
          </Modal.Header>
          <Modal.Body>{children}</Modal.Body>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
