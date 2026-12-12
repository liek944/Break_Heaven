import { useEffect, useId, useRef } from 'react';
import type {
  BoonArchetype,
  BoonChoiceSnapshot,
  BoonRarity,
  BoonRewardOffer,
  SynergyDefinition,
  SynergyTag,
} from '../sim/boons/types';

export interface BoonSelectModalProps {
  offer: BoonRewardOffer | null;
  activeTags: readonly SynergyTag[];
  activeSynergyIds: readonly string[];
  synergies: readonly SynergyDefinition[];
  onSelect: (boonId: string) => void;
}

const ARCHETYPE_LABEL: Record<BoonArchetype, string> = {
  senior: 'Senior Cultivator',
  artifact: 'Ancient Artifact',
  forbidden: 'Forbidden Art',
};

const RARITY_LABEL: Record<BoonRarity, string> = {
  common: 'Common',
  rare: 'Rare',
  epic: 'Epic',
  immortal: 'Immortal',
};

function findReadySynergy(
  choice: BoonChoiceSnapshot,
  activeTags: readonly SynergyTag[],
  activeSynergyIds: readonly string[],
  synergies: readonly SynergyDefinition[],
): SynergyDefinition | undefined {
  const activeTagSet = new Set(activeTags);
  const ownedSynSet = new Set(activeSynergyIds);
  for (const syn of synergies) {
    if (ownedSynSet.has(syn.id)) continue;
    const [a, b] = syn.requiredTags;
    const hasA = activeTagSet.has(a) || choice.tags.includes(a);
    const hasB = activeTagSet.has(b) || choice.tags.includes(b);
    if (hasA && hasB && (choice.tags.includes(a) || choice.tags.includes(b))) {
      return syn;
    }
  }
  return undefined;
}

export function BoonSelectModal({
  offer,
  activeTags,
  activeSynergyIds,
  synergies,
  onSelect,
}: BoonSelectModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (offer) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [offer]);

  useEffect(() => {
    if (!offer) return;

    function onKeyDown(e: KeyboardEvent): void {
      if (e.key === '1' || e.key === '2' || e.key === '3') {
        const idx = Number(e.key) - 1;
        const choice = offer?.choices[idx];
        if (choice) {
          e.preventDefault();
          onSelect(choice.id);
        }
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [offer, onSelect]);

  return (
    <dialog
      ref={dialogRef}
      className="bh-boon-dialog"
      aria-labelledby={titleId}
      onCancel={(e) => e.preventDefault()}
      {...({ closedby: 'none' } as Record<string, string>)}
    >
      {offer && (
        <div className="bh-boon-panel">
          <header className="bh-boon-header">
            <p className="bh-boon-kicker">Chamber {offer.waveCleared} Cleared</p>
            <h1 id={titleId} className="bh-boon-title">
              Select Cultivation Boon
            </h1>
          </header>

          <div className="bh-boon-grid">
            {offer.choices.map((choice, idx) => {
              const readySynergy = findReadySynergy(
                choice,
                activeTags,
                activeSynergyIds,
                synergies,
              );
              return (
                <button
                  key={choice.id}
                  type="button"
                  autoFocus={idx === 0}
                  className={`bh-boon-card is-${choice.archetype} rarity-${choice.rarity}`}
                  onClick={() => onSelect(choice.id)}
                >
                  <div className="bh-boon-card-top">
                    <span className={`bh-boon-arch is-${choice.archetype}`}>
                      {ARCHETYPE_LABEL[choice.archetype]}
                    </span>
                    <span className={`bh-boon-rarity rarity-${choice.rarity}`}>
                      {RARITY_LABEL[choice.rarity]}
                    </span>
                  </div>

                  <div className="bh-boon-name-row">
                    <strong className="bh-boon-name">{choice.name}</strong>
                    {choice.currentStacks > 0 && (
                      <span className="bh-boon-stack">Rank {choice.currentStacks + 1}</span>
                    )}
                  </div>

                  <span className="bh-boon-source">{choice.source}</span>
                  <p className="bh-boon-desc">{choice.description}</p>

                  {choice.drawback && (
                    <p className="bh-boon-drawback">
                      <strong>Backlash:</strong> {choice.drawback}
                    </p>
                  )}

                  <div className="bh-boon-tags">
                    {choice.tags.map((tag) => (
                      <span key={tag} className="bh-boon-tag">
                        #{tag}
                      </span>
                    ))}
                    {readySynergy && (
                      <span className="bh-boon-synergy-pill">
                        Resonance: {readySynergy.name}
                      </span>
                    )}
                  </div>

                  <span className="bh-boon-keyhint">Press {idx + 1} or Tap</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </dialog>
  );
}
