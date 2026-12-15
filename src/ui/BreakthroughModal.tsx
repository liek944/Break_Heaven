import { useEffect, useId, useRef } from 'react';

export interface BreakthroughModalProps {
  open: boolean;
  worldName: string;
  bossName: string;
  nextWorldName: string | null;
  daoInsight: number;
  ascensionCount: number;
  onAscend: () => void;
  onRestartRealm: () => void;
  onReturnMortal: () => void;
}

export function BreakthroughModal({
  open,
  worldName,
  bossName,
  nextWorldName,
  daoInsight,
  ascensionCount,
  onAscend,
  onRestartRealm,
  onReturnMortal,
}: BreakthroughModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="bh-breakthrough-dialog"
      aria-labelledby={titleId}
      onCancel={(e) => e.preventDefault()}
      {...({ closedby: 'none' } as Record<string, string>)}
    >
      {open && (
        <div className="bh-breakthrough-panel">
          <p className="bh-breakthrough-kicker">Heavenly Gate Unsealed · {worldName}</p>
          <h1 id={titleId} className="bh-breakthrough-title">
            World-Limit Broken
          </h1>
          <p className="bh-breakthrough-copy">
            You vanquished <strong>{bossName}</strong> and shattered the shackles of the{' '}
            {worldName}.
          </p>

          <div className="bh-breakthrough-stats">
            <span className="bh-badge">Dao Insight {daoInsight}</span>
            <span className="bh-badge">Ascensions {ascensionCount}</span>
          </div>

          <div className="bh-breakthrough-actions">
            {nextWorldName ? (
              <button
                type="button"
                autoFocus
                className="bh-ascend-btn"
                onClick={onAscend}
              >
                Break Heaven — Ascend to {nextWorldName}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  autoFocus
                  className="bh-ascend-btn"
                  onClick={onRestartRealm}
                >
                  Cultivate Again in {worldName}
                </button>
                <button
                  type="button"
                  className="bh-return-btn"
                  onClick={onReturnMortal}
                >
                  Return to Mortal Realm
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
