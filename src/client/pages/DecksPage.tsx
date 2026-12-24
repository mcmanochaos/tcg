import { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Play,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { FanContentFooter } from '../components/FanContentFooter.tsx';
import { ColorIdentityPips } from '../components/ManaCostBadges.tsx';
import { deleteCustomDeck, listAllDecks, upsertCustomDeck } from '../lib/deckStorage.ts';
import { fetchCardsByIdentifiers } from '../lib/scryfallClient.ts';
import { parseDecklist } from '../../shared/games/edh/deckParser.ts';
import {
  DEFAULT_FORMAT_ID,
  MAGIC_FORMAT_LIST,
  getFormatConfig,
  type MagicFormatId,
} from '../../shared/games/edh/formats.ts';
import { validateDeck } from '../../shared/games/edh/rules.ts';
import { createFallbackCardDefinition, normalizeCardId, type ScryfallIdentifier } from '../../shared/games/edh/scryfall.ts';
import type {
  CardDefinition,
  DeckValidationResult,
  SavedDeck,
} from '../../shared/games/edh/types.ts';

interface DecksPageProps {
  onNavigate: (path: string) => void;
  onTestGoldfish: (deckId: string) => void;
}

export function DecksPage({ onNavigate, onTestGoldfish }: DecksPageProps) {
  const [decks, setDecks] = useState<SavedDeck[]>(() => listAllDecks());
  const [deckName, setDeckName] = useState('');
  const [selectedFormatId, setSelectedFormatId] = useState<MagicFormatId>(DEFAULT_FORMAT_ID);
  const [rawList, setRawList] = useState('');
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [parseWarnings, setParseWarnings] = useState<string[]>([]);
  const [previewDeck, setPreviewDeck] = useState<SavedDeck | null>(null);
  const [validation, setValidation] = useState<DeckValidationResult | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const selectedFormat = getFormatConfig(selectedFormatId);

  const handleImport = async () => {
    setFeedback(null);
    setPreviewDeck(null);
    setValidation(null);

    if (!rawList.trim()) {
      setFeedback('Cole uma decklist antes de importar.');
      return;
    }

    const parsed = parseDecklist(rawList, selectedFormatId);
    setParseWarnings(parsed.warnings);

    const allEntries = [
      ...parsed.commanderEntries,
      ...parsed.mainboardEntries,
      ...parsed.sideboardEntries,
    ];
    if (allEntries.length === 0) {
      setFeedback('Nenhuma carta reconhecida na lista.');
      return;
    }

    setLoading(true);
    setProgress({ done: 0, total: allEntries.length });

    try {
      const identifiers: ScryfallIdentifier[] = allEntries.map((e) =>
        e.setCode && e.collectorNumber
          ? { set: e.setCode, collector_number: e.collectorNumber }
          : { name: e.name },
      );

      const { cards, missingNames } = await fetchCardsByIdentifiers(identifiers, (done, total) => {
        setProgress({ done, total });
      });

      const definitions: Record<string, CardDefinition> = {};
      const resolveDef = (entryName: string, setCode?: string, cn?: string): CardDefinition => {
        const setKey = setCode && cn ? `${setCode.toLowerCase()}:${cn.toLowerCase()}` : undefined;
        const found = (setKey ? cards.get(setKey) : undefined) ?? cards.get(normalizeCardId(entryName));
        if (found) {
          definitions[found.id] = found;
          return found;
        }
        const fb = createFallbackCardDefinition(entryName, setCode, cn);
        definitions[fb.id] = fb;
        return fb;
      };

      const mainMap = new Map<string, { definition: CardDefinition; quantity: number }>();
      for (const entry of parsed.mainboardEntries) {
        const def = resolveDef(entry.name, entry.setCode, entry.collectorNumber);
        const prev = mainMap.get(def.id);
        mainMap.set(def.id, {
          definition: def,
          quantity: (prev?.quantity ?? 0) + entry.quantity,
        });
      }

      const sbMap = new Map<string, { definition: CardDefinition; quantity: number }>();
      for (const entry of parsed.sideboardEntries) {
        const def = resolveDef(entry.name, entry.setCode, entry.collectorNumber);
        const prev = sbMap.get(def.id);
        sbMap.set(def.id, {
          definition: def,
          quantity: (prev?.quantity ?? 0) + entry.quantity,
        });
      }

      let commanderDef: CardDefinition | null = null;
      if (selectedFormat.usesCommander || selectedFormat.allowOptionalCommander) {
        const cmdEntry = parsed.commanderEntries[0] ?? null;
        commanderDef = cmdEntry
          ? resolveDef(cmdEntry.name, cmdEntry.setCode, cmdEntry.collectorNumber)
          : null;

        if (commanderDef) {
          const dup = mainMap.get(commanderDef.id);
          if (dup) {
            if (dup.quantity <= 1) mainMap.delete(commanderDef.id);
            else mainMap.set(commanderDef.id, { ...dup, quantity: dup.quantity - 1 });
          }
        } else if (selectedFormat.usesCommander) {
          const autoCmd = Array.from(mainMap.values()).find((m) => m.definition.canBeCommander);
          if (autoCmd) {
            commanderDef = autoCmd.definition;
            if (autoCmd.quantity <= 1) mainMap.delete(autoCmd.definition.id);
            else mainMap.set(autoCmd.definition.id, { ...autoCmd, quantity: autoCmd.quantity - 1 });
          }
        }
      }

      const mainEntries = Array.from(mainMap.values());
      const sideboardEntries = Array.from(sbMap.values());
      const val = validateDeck(commanderDef, mainEntries, selectedFormatId, sideboardEntries);
      setValidation(val);

      const fallbackName = commanderDef
        ? `Deck — ${commanderDef.name}`
        : `Deck ${selectedFormat.shortLabel}`;
      const draft: SavedDeck = {
        id: `custom-${Date.now()}`,
        name: deckName.trim() || fallbackName,
        formatId: selectedFormatId,
        archetype: selectedFormat.shortLabel,
        description: `Lista ${selectedFormat.label} com ${val.totalCards} carta(s)${sideboardEntries.length > 0 ? ` + ${val.sideboardCards ?? 0} SB` : ''}.`,
        isStarter: false,
        commanderId: commanderDef?.id ?? '',
        entries: mainEntries.map((m) => ({
          definitionId: m.definition.id,
          quantity: m.quantity,
        })),
        sideboardEntries: sideboardEntries.map((s) => ({
          definitionId: s.definition.id,
          quantity: s.quantity,
        })),
        definitions,
        updatedAt: Date.now(),
      };
      setPreviewDeck(draft);

      if (missingNames.length > 0) {
        setFeedback(
          `${missingNames.length} carta(s) não encontradas na Scryfall e criadas em modo texto: ${missingNames.slice(0, 5).join(', ')}${missingNames.length > 5 ? '...' : ''}.`,
        );
      } else {
        setFeedback('Lista carregada com imagens WebP da Scryfall!');
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erro ao importar lista.');
    } finally {
      setLoading(false);
    }
  };

  const handleCommanderChange = (nextCommanderId: string) => {
    if (!previewDeck) return;
    const prevCommanderId = previewDeck.commanderId;
    if (prevCommanderId === nextCommanderId) return;

    const qtyMap = new Map<string, number>();
    for (const e of previewDeck.entries) {
      qtyMap.set(e.definitionId, (qtyMap.get(e.definitionId) ?? 0) + e.quantity);
    }

    if (prevCommanderId && previewDeck.definitions[prevCommanderId]) {
      qtyMap.set(prevCommanderId, (qtyMap.get(prevCommanderId) ?? 0) + 1);
    }

    if (nextCommanderId && previewDeck.definitions[nextCommanderId]) {
      const current = qtyMap.get(nextCommanderId) ?? 0;
      if (current <= 1) qtyMap.delete(nextCommanderId);
      else qtyMap.set(nextCommanderId, current - 1);
    }

    const nextEntries = Array.from(qtyMap.entries()).map(([definitionId, quantity]) => ({
      definitionId,
      quantity,
    }));
    const nextCmdDef = nextCommanderId ? previewDeck.definitions[nextCommanderId] ?? null : null;
    const deckFormatId = previewDeck.formatId ?? selectedFormatId;
    const val = validateDeck(
      nextCmdDef,
      nextEntries.map((e) => ({
        definition: previewDeck.definitions[e.definitionId],
        quantity: e.quantity,
      })),
      deckFormatId,
      (previewDeck.sideboardEntries ?? [])
        .map((e) => ({
          definition: previewDeck.definitions[e.definitionId],
          quantity: e.quantity,
        }))
        .filter((e) => Boolean(e.definition)),
    );
    setValidation(val);
    setPreviewDeck({
      ...previewDeck,
      commanderId: nextCommanderId,
      entries: nextEntries,
      description: `Lista importada com ${val.totalCards} carta(s).`,
    });
  };

  const handleSave = () => {
    if (!previewDeck) return;
    const deckFormat = getFormatConfig(previewDeck.formatId ?? selectedFormatId);
    if (deckFormat.usesCommander && !previewDeck.commanderId) return;
    const toSave = {
      ...previewDeck,
      formatId: previewDeck.formatId ?? selectedFormatId,
      name: deckName.trim() || previewDeck.name,
    };
    upsertCustomDeck(toSave);
    setDecks(listAllDecks());
    setFeedback(`Deck "${toSave.name}" salvo no navegador!`);
  };

  const handleDelete = (deckId: string) => {
    if (confirmDeleteId !== deckId) {
      setConfirmDeleteId(deckId);
      window.setTimeout(() => setConfirmDeleteId((prev) => (prev === deckId ? null : prev)), 4000);
      return;
    }
    deleteCustomDeck(deckId);
    setConfirmDeleteId(null);
    setDecks(listAllDecks());
  };

  const handleDuplicate = (deck: SavedDeck) => {
    const copy: SavedDeck = {
      ...deck,
      id: `custom-${Date.now()}`,
      name: `${deck.name} (Cópia)`,
      isStarter: false,
      updatedAt: Date.now(),
    };
    upsertCustomDeck(copy);
    setDecks(listAllDecks());
    setFeedback(`Deck duplicado como "${copy.name}".`);
  };

  const handleExportText = (deck: SavedDeck) => {
    const lines: string[] = [];
    const cmd = deck.definitions[deck.commanderId];
    const partner = deck.partnerCommanderId ? deck.definitions[deck.partnerCommanderId] : undefined;
    if (cmd || partner) {
      lines.push('Commander');
      if (cmd) lines.push(`1 ${cmd.name}`);
      if (partner) lines.push(`1 ${partner.name}`);
      lines.push('');
    }
    lines.push('Deck');
    for (const entry of deck.entries) {
      const def = deck.definitions[entry.definitionId];
      if (def) lines.push(`${entry.quantity} ${def.name}`);
    }
    if (deck.sideboardEntries && deck.sideboardEntries.length > 0) {
      lines.push('');
      lines.push('Sideboard');
      for (const entry of deck.sideboardEntries) {
        const def = deck.definitions[entry.definitionId];
        if (def) lines.push(`${entry.quantity} ${def.name}`);
      }
    }
    const content = lines.join('\n');
    try {
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${deck.name.replace(/[^a-zA-Z0-9_-]+/g, '_')}.txt`;
      a.click();
      URL.revokeObjectURL(url);
      setFeedback(`Decklist "${deck.name}" exportada em texto.`);
    } catch {
      void navigator.clipboard?.writeText(content);
      setFeedback(`Decklist "${deck.name}" copiada para a área de transferência.`);
    }
  };

  const targetSizeText =
    selectedFormat.exactDeckSize !== undefined
      ? `${selectedFormat.exactDeckSize}`
      : `${selectedFormat.minDeckSize}+`;

  return (
    <div className="mesa-felt flex min-h-screen flex-col">
      <header className="border-b border-slate-800/70 bg-slate-950/60 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-200 transition hover:border-amber-400/50"
              aria-label="Voltar"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <h1 className="text-lg font-bold text-slate-100">Gerenciador de Decks</h1>
              <p className="text-xs text-slate-400">
                Commander, Standard, Pioneer, Modern, Pauper, Legacy e Casual
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-6 px-4 py-6 lg:grid-cols-[1.05fr_0.95fr]">
        {/* Importer */}
        <section className="mesa-panel space-y-4 rounded-2xl p-5">
          <div className="flex items-center gap-2">
            <Upload className="h-5 w-5 text-amber-400" />
            <h2 className="text-base font-bold text-slate-100">Importar Decklist</h2>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-400">Nome do deck</label>
              <input
                type="text"
                value={deckName}
                onChange={(e) => setDeckName(e.target.value)}
                placeholder={selectedFormat.usesCommander ? 'Ex: Atraxa Superfriends' : 'Ex: Mono Red Aggro'}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="deck-format-select" className="mb-1 block text-xs font-semibold text-slate-400">
                Formato
              </label>
              <select
                id="deck-format-select"
                value={selectedFormatId}
                onChange={(e) => setSelectedFormatId(e.target.value as MagicFormatId)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
              >
                {MAGIC_FORMAT_LIST.map((fmt) => (
                  <option key={fmt.id} value={fmt.id}>
                    {fmt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p className="text-[11px] text-slate-400">{selectedFormat.description}</p>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-400">
              {selectedFormat.usesCommander
                ? 'Lista (Commander / Deck / 1x Carta (SET) 123)'
                : 'Lista (Deck / Sideboard / 4x Carta (SET) 123)'}
            </label>
            <textarea
              value={rawList}
              onChange={(e) => setRawList(e.target.value)}
              rows={11}
              placeholder={
                selectedFormat.usesCommander
                  ? `Commander\n1 Krenko, Mob Boss (CMM) 235\n\nDeck\n1 Sol Ring (CMM) 410\n1 Arcane Signet (CMM) 365\n36 Mountain\n...`
                  : `Deck\n4 Lightning Strike\n20 Mountain\n...\n\nSideboard\n2 Abrade\n...`
              }
              className="w-full rounded-xl border border-slate-700 bg-slate-950/80 p-3 font-mono text-xs leading-relaxed text-slate-100 placeholder-slate-600 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void handleImport()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            {loading && progress
              ? `Importando da Scryfall (${progress.done}/${progress.total})...`
              : 'Importar e Validar'}
          </button>

          {feedback && (
            <div className="rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2 text-xs text-slate-200">
              {feedback}
            </div>
          )}

          {parseWarnings.length > 0 && (
            <ul className="space-y-1 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              {parseWarnings.map((w, idx) => (
                <li key={idx}>• {w}</li>
              ))}
            </ul>
          )}

          {validation && (
            <div
              className={`space-y-2 rounded-xl border p-3.5 text-xs ${
                validation.valid
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-100'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-bold">
                  {validation.valid ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <AlertCircle className="h-4 w-4 text-rose-400" />
                  )}
                  {validation.valid
                    ? `Deck válido para ${selectedFormat.label}!`
                    : 'Pendências encontradas'}
                </span>
                <span className="font-mono">
                  {validation.totalCards}/{targetSizeText} cartas
                  {(validation.sideboardCards ?? 0) > 0 ? ` • SB ${validation.sideboardCards}` : ''}
                </span>
              </div>
              {validation.commanderName && (
                <div className="flex items-center gap-2 text-slate-200">
                  <span>Comandante: {validation.commanderName}</span>
                  <ColorIdentityPips colors={validation.colorIdentity} />
                </div>
              )}
              {validation.issues.length > 0 && (
                <ul className="max-h-36 space-y-1 overflow-y-auto pt-1 text-[11px]">
                  {validation.issues.slice(0, 12).map((issue, idx) => (
                    <li key={idx}>• {issue.message}</li>
                  ))}
                </ul>
              )}
              {previewDeck && (
                <div className="space-y-1.5 rounded-lg border border-slate-700/80 bg-slate-950/70 p-2.5">
                  <label className="block text-[11px] font-semibold text-amber-300">
                    Comandante selecionado
                  </label>
                  <select
                    value={previewDeck.commanderId}
                    onChange={(e) => handleCommanderChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                  >
                    <option value="">— Selecione um comandante —</option>
                    {Object.values(previewDeck.definitions)
                      .sort((a, b) => Number(b.canBeCommander) - Number(a.canBeCommander) || a.name.localeCompare(b.name))
                      .map((def) => (
                        <option key={def.id} value={def.id}>
                          {def.canBeCommander ? `★ ${def.name} (Lendária)` : def.name}
                        </option>
                      ))}
                  </select>
                  {!previewDeck.commanderId && (
                    <p className="text-[11px] text-rose-300">
                      Escolha um comandante acima antes de salvar o deck.
                    </p>
                  )}
                </div>
              )}
              {previewDeck && (
                <button
                  type="button"
                  disabled={!previewDeck.commanderId}
                  onClick={handleSave}
                  className="mt-2 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-amber-300 ring-1 ring-amber-400/40 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Save className="h-3.5 w-3.5" />
                  Salvar deck mesmo assim
                </button>
              )}
            </div>
          )}
        </section>

        {/* Saved + Starter Decks */}
        <section className="space-y-3">
          <h2 className="text-base font-bold text-slate-100">Decks Disponíveis ({decks.length})</h2>
          <div className="grid gap-3">
            {decks.map((deck) => {
              const cmd = deck.definitions[deck.commanderId];
              const total = (cmd ? 1 : 0) + deck.entries.reduce((sum, e) => sum + e.quantity, 0);
              return (
                <div
                  key={deck.id}
                  className="mesa-panel flex flex-col justify-between gap-3 rounded-2xl p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-slate-100">{deck.name}</h3>
                      {deck.isStarter ? (
                        <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                          Inicial
                        </span>
                      ) : deck.isCommunity ? (
                        <span className="rounded-full border border-violet-500/40 bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-violet-300">
                          Comunidade • {getFormatConfig(deck.formatId).shortLabel}
                        </span>
                      ) : (
                        <span className="rounded-full border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                          Custom
                        </span>
                      )}
                      {cmd && <ColorIdentityPips colors={cmd.colorIdentity} />}
                    </div>
                    <p className="text-xs text-slate-400">
                      {cmd ? (
                        <>
                          Comandante: <span className="text-slate-200">{cmd.name}</span> • {total} cartas
                        </>
                      ) : (
                        <>
                          {getFormatConfig(deck.formatId).label} • {total} cartas
                        </>
                      )}
                    </p>
                    {deck.description && <p className="text-[11px] text-slate-500">{deck.description}</p>}
                    {deck.sourceLabel && <p className="text-[11px] text-slate-500">Fonte: {deck.sourceLabel}</p>}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onTestGoldfish(deck.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-amber-400"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Goldfish
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportText(deck)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-amber-400/50"
                      title="Exportar decklist (.txt)"
                      aria-label={`Exportar ${deck.name}`}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Exportar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(deck)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-sky-400/50"
                      title="Duplicar deck"
                      aria-label={`Duplicar ${deck.name}`}
                    >
                      <Save className="h-3.5 w-3.5" />
                      Duplicar
                    </button>
                    {!deck.isStarter && !deck.isCommunity && (
                      <button
                        type="button"
                        onClick={() => handleDelete(deck.id)}
                        className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                          confirmDeleteId === deck.id
                            ? 'border-rose-500 bg-rose-500 text-white'
                            : 'border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                        }`}
                        title={confirmDeleteId === deck.id ? 'Clique novamente para confirmar' : 'Remover deck'}
                        aria-label={confirmDeleteId === deck.id ? `Confirmar exclusão de ${deck.name}` : `Remover ${deck.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {confirmDeleteId === deck.id ? 'Confirmar?' : ''}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <FanContentFooter />
    </div>
  );
}
