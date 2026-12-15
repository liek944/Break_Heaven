import { useEffect, useId, useRef, useState } from 'react';
import type { DialogueEntry, SpeakerRole } from '../sim/narrative/queue';
import { resolvePixelPortrait } from './portraits';

export interface DialogueOverlayProps {
  dialogue: DialogueEntry | null;
  onComplete: () => void;
}

const ROLE_LABEL: Record<SpeakerRole, string> = {
  senior: 'Senior Cultivator',
  artifact: 'Artifact Spirit',
  boss: 'World-Limit Guardian',
  forbidden: 'Forbidden Echo',
};

export function DialogueOverlay({ dialogue, onComplete }: DialogueOverlayProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const speakerId = useId();
  const [lineIndex, setLineIndex] = useState(0);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  useEffect(() => {
    setLineIndex(0);
    setFailedSrc(null);
  }, [dialogue?.id]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (dialogue) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [dialogue]);

  const lines = dialogue?.lines ?? [];
  const currentLine = lines[lineIndex] ?? lines[0];
  const isLastLine = lineIndex >= lines.length - 1;
  const portraitSrc = currentLine
    ? resolvePixelPortrait(currentLine.speaker, currentLine.role)
    : null;
  const showPortraitImg = Boolean(portraitSrc && portraitSrc !== failedSrc);

  function advance(): void {
    if (!dialogue) return;
    if (!isLastLine) {
      setLineIndex((idx) => idx + 1);
      return;
    }
    onComplete();
  }

  return (
    <dialog
      ref={dialogRef}
      className="bh-dialogue-dialog"
      aria-labelledby={speakerId}
      onClose={() => {
        if (dialogue) {
          onComplete();
        }
      }}
    >
      {dialogue && currentLine && (
        <div
          className={`bh-dialogue-panel is-${currentLine.role}`}
          onClick={advance}
        >
          <div
            className={`bh-dialogue-portrait is-${currentLine.role}${showPortraitImg ? ' has-art' : ''}`}
            aria-hidden="true"
          >
            {showPortraitImg && portraitSrc ? (
              <img
                src={portraitSrc}
                alt=""
                width={96}
                height={96}
                decoding="async"
                fetchPriority="low"
                className="bh-dialogue-portrait-img"
                onError={() => setFailedSrc(portraitSrc)}
              />
            ) : (
              <span className="bh-dialogue-glyph">{currentLine.portraitGlyph}</span>
            )}
          </div>

          <div className="bh-dialogue-body">
            <header className="bh-dialogue-head">
              <div>
                <span className={`bh-dialogue-role is-${currentLine.role}`}>
                  {ROLE_LABEL[currentLine.role]}
                </span>
                <h1 id={speakerId} className="bh-dialogue-speaker">
                  {currentLine.speaker}
                </h1>
                {currentLine.title && (
                  <p className="bh-dialogue-title">{currentLine.title}</p>
                )}
              </div>
              <span className="bh-dialogue-counter">
                {lineIndex + 1}/{lines.length}
              </span>
            </header>

            <p className="bh-dialogue-text">{currentLine.text}</p>

            <footer className="bh-dialogue-footer">
              <span className="bh-dialogue-hint">Tap dialogue or Esc to skip</span>
              <button
                type="button"
                autoFocus
                className="bh-dialogue-next"
                onClick={(e) => {
                  e.stopPropagation();
                  advance();
                }}
              >
                {isLastLine ? 'Continue' : 'Next'}
              </button>
            </footer>
          </div>
        </div>
      )}
    </dialog>
  );
}
