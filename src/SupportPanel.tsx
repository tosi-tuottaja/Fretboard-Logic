import { useEffect, useRef, useState } from 'react';
import { supportConfig } from './supportConfig';

const SUPPORT_PANEL_ID = 'support-panel';

export default function SupportPanel() {
  const { walletAddress, network, acceptedTokens, altLinkLabel, altLinkUrl } = supportConfig;
  const [isOpen, setIsOpen] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const addressRef = useRef<HTMLElement>(null);
  const copyStatusTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (!panelRef.current?.contains(event.target) && !buttonRef.current?.contains(event.target)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        buttonRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  useEffect(() => () => {
    if (copyStatusTimeoutRef.current !== null) {
      window.clearTimeout(copyStatusTimeoutRef.current);
    }
  }, []);

  if (!walletAddress && !altLinkUrl) return null;

  const showCopyFallback = () => {
    if (addressRef.current) {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(addressRef.current);
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
    setCopyStatus('Press Ctrl+C or Cmd+C to copy');
  };

  const copyAddress = async () => {
    try {
      if (typeof navigator.clipboard?.writeText !== 'function') {
        showCopyFallback();
        return;
      }

      await navigator.clipboard.writeText(walletAddress);
      setCopyStatus('Address copied');
      if (copyStatusTimeoutRef.current !== null) {
        window.clearTimeout(copyStatusTimeoutRef.current);
      }
      copyStatusTimeoutRef.current = window.setTimeout(() => setCopyStatus(''), 2000);
    } catch {
      showCopyFallback();
    }
  };

  return (
    <>
      <button
        ref={buttonRef}
        className="support-trigger"
        type="button"
        aria-expanded={isOpen}
        aria-controls={SUPPORT_PANEL_ID}
        onClick={() => setIsOpen((open) => !open)}
      >
        Support the project
      </button>
      <section
        ref={panelRef}
        className="support-panel"
        id={SUPPORT_PANEL_ID}
        aria-labelledby="support-panel-heading"
        hidden={!isOpen}
      >
        <h2 id="support-panel-heading">Support JamMatrix</h2>
        <p>JamMatrix is free to use, your practice data stays on your device, and donations help cover the domain name.</p>
        {walletAddress && (
          <>
            <div className="support-address-row">
              <code ref={addressRef} className="support-address">{walletAddress}</code>
              <button className="support-copy" type="button" onClick={() => { void copyAddress(); }}>Copy address</button>
            </div>
            <p className="support-network-notice">Send {acceptedTokens} on the {network} network only. Funds sent on another network can't be recovered.</p>
            <span className="support-copy-status" aria-live="polite">{copyStatus}</span>
          </>
        )}
        {altLinkUrl && <a className="support-alt-link" href={altLinkUrl} target="_blank" rel="noopener noreferrer">{altLinkLabel}</a>}
      </section>
    </>
  );
}
