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
import {
  deleteCustomDeck,
  deleteCustomGundamDeck,
  deleteCustomLorcanaDeck,
  deleteCustomOpDeck,
  listAllDecks,
  listAllGundamDecks,
  listAllLorcanaDecks,
  listAllOpDecks,
  upsertCustomDeck,
  upsertCustomGundamDeck,
  upsertCustomLorcanaDeck,
  upsertCustomOpDeck,
} from '../lib/deckStorage.ts';
import { fetchGundamCardsByCodes } from '../lib/gundamClient.ts';
import { exportGundamDeckText, parseGundamDeckText } from '../../shared/games/gundam/deckParser.ts';
import { validateGundamSavedDeck } from '../../shared/games/gundam/rules.ts';
import {
  GUNDAM_COLOR_LABELS,
  type GundamDeckValidationResult,
  type GundamSavedDeck,
} from '../../shared/games/gundam/types.ts';
import { fetchLorcanaCards } from '../lib/lorcanaClient.ts';
import { fetchOpCardsByCodes } from '../lib/onePieceClient.ts';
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
import { OP_BUILTIN_CATALOG } from '../../shared/games/onepiece/cardCatalog.ts';
import { formatOpDecklistText, parseOpDecklist } from '../../shared/games/onepiece/deckParser.ts';
import { validateOpDeck, validateOpSavedDeck } from '../../shared/games/onepiece/rules.ts';
import type {
  OpCardDefinition,
  OpDeckValidationResult,
  OpSavedDeck,
} from '../../shared/games/onepiece/types.ts';
import { hasLorcanaAvifImages } from '../../shared/games/lorcana/cardCatalog.ts';
import {
  formatLorcanaDecklistText,
  parseLorcanaDecklist,
} from '../../shared/games/lorcana/deckParser.ts';
import {
  validateLorcanaDeck,
  validateLorcanaSavedDeck,
} from '../../shared/games/lorcana/rules.ts';
import {
  LORCANA_INK_LABELS,
  type LorcanaCardDefinition,
  type LorcanaDeckValidationResult,
  type LorcanaInk,
  type LorcanaSavedDeck,
} from '../../shared/games/lorcana/types.ts';
import type { GameType } from '../../shared/platform/types.ts';
import {
  resolveEdhDeckCover,
  resolveGundamDeckCover,
  resolveLorcanaDeckCover,
  resolveOpDeckCover,
} from '../lib/deckCover.ts';
import { deckShowcaseArt } from '../lib/visualThemes.ts';

/** Deck-box cover thumbnail: automatic cover art, named placeholder fallback. */
function DeckCoverThumb({ src, name }: { src?: string | null; name: string }) {
  if (!src) {
    return (
      <span className="flex h-16 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-slate-700 via-slate-800 to-slate-950 px-2 text-center text-[10px] font-black tracking-wide text-slate-300 uppercase">
        {name}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      draggable={false}
      onError={(e) => {
        e.currentTarget.style.opacity = '0';
      }}
      className="card-gloss h-16 w-24 shrink-0 rounded-xl bg-slate-800 object-cover object-[50%_16%]"
    />
  );
}

const LORCANA_INK_BADGE: Record<LorcanaInk, string> = {
  Amber: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
  Amethyst: 'border-purple-400/50 bg-purple-500/20 text-purple-200',
  Emerald: 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200',
  Ruby: 'border-rose-400/50 bg-rose-500/20 text-rose-200',
  Sapphire: 'border-sky-400/50 bg-sky-500/20 text-sky-200',
  Steel: 'border-slate-400/50 bg-slate-500/20 text-slate-200',
};

interface DecksPageProps {
  onNavigate: (path: string) => void;
  onTestGoldfish: (deckId: string) => void;
  onTestOpGame?: (mode: 'goldfish' | 'bots', deckId: string) => void;
  onTestLorcanaGame?: (mode: 'goldfish' | 'bots', deckId: string) => void;
  onTestGundamGame?: (mode: 'goldfish' | 'bots', deckId: string) => void;
}

export function DecksPage({
  onNavigate,
  onTestGoldfish,
  onTestOpGame,
  onTestLorcanaGame,
  onTestGundamGame,
}: DecksPageProps) {
  const [selectedGame, setSelectedGame] = useState<GameType>('edh');
  const [decks, setDecks] = useState<SavedDeck[]>(() => listAllDecks());
  const [opDecks, setOpDecks] = useState<OpSavedDeck[]>(() => listAllOpDecks());
  const [opDeckName, setOpDeckName] = useState('');
  const [opRawList, setOpRawList] = useState('');
  const [opLoading, setOpLoading] = useState(false);
  const [opWarnings, setOpWarnings] = useState<string[]>([]);
  const [opPreviewDeck, setOpPreviewDeck] = useState<OpSavedDeck | null>(null);
  const [opValidation, setOpValidation] = useState<OpDeckValidationResult | null>(null);
  const [opFeedback, setOpFeedback] = useState<string | null>(null);
  const [opConfirmDeleteId, setOpConfirmDeleteId] = useState<string | null>(null);
  const [lorDecks, setLorDecks] = useState<LorcanaSavedDeck[]>(() => listAllLorcanaDecks());
  const [lorDeckName, setLorDeckName] = useState('');
  const [lorRawList, setLorRawList] = useState('');
  const [lorLoading, setLorLoading] = useState(false);
  const [lorProgress, setLorProgress] = useState<{ done: number; total: number } | null>(null);
  const [lorWarnings, setLorWarnings] = useState<string[]>([]);
  const [lorPreviewDeck, setLorPreviewDeck] = useState<LorcanaSavedDeck | null>(null);
  const [lorValidation, setLorValidation] = useState<LorcanaDeckValidationResult | null>(null);
  const [lorFeedback, setLorFeedback] = useState<string | null>(null);
  const [lorConfirmDeleteId, setLorConfirmDeleteId] = useState<string | null>(null);
  const [gundamDecks, setGundamDecks] = useState<GundamSavedDeck[]>(() => listAllGundamDecks());
  const [gundamDeckName, setGundamDeckName] = useState('');
  const [gundamRawList, setGundamRawList] = useState('');
  const [gundamLoading, setGundamLoading] = useState(false);
  const [gundamPreviewDeck, setGundamPreviewDeck] = useState<GundamSavedDeck | null>(null);
  const [gundamValidation, setGundamValidation] = useState<GundamDeckValidationResult | null>(null);
  const [gundamFeedback, setGundamFeedback] = useState<string | null>(null);
  const [gundamConfirmDeleteId, setGundamConfirmDeleteId] = useState<string | null>(null);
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


  const handleImportGundam = async () => {
    setGundamFeedback(null);
    setGundamPreviewDeck(null);
    setGundamValidation(null);
    if (!gundamRawList.trim()) {
      setGundamFeedback('Cole uma decklist antes de importar.');
      return;
    }
    const parsed = parseGundamDeckText(gundamRawList);
    if (parsed.entries.length === 0) {
      setGundamFeedback('Nenhum código de carta reconhecido (ex.: 4 GD05-002).');
      return;
    }
    setGundamLoading(true);
    try {
      const { cards, missingCodes } = await fetchGundamCardsByCodes(
        parsed.entries.map((e) => ({ code: e.code })),
      );
      const colors = new Set<string>();
      for (const entry of parsed.entries) {
        const color = cards[entry.code]?.color;
        if (color) colors.add(color);
      }
      const draft: GundamSavedDeck = {
        id: `gundam-custom-${Date.now()}`,
        name: gundamDeckName.trim() || 'Deck Gundam importado',
        description: `Lista importada com ${parsed.total} carta(s).`,
        isStarter: false,
        colors: [...colors] as GundamSavedDeck['colors'],
        entries: parsed.entries,
        definitions: cards,
        updatedAt: Date.now(),
      };
      const validation = validateGundamSavedDeck(draft);
      setGundamValidation(validation);
      setGundamPreviewDeck(draft);
      if (missingCodes.length > 0) {
        setGundamFeedback(`Códigos não encontrados na base: ${missingCodes.join(', ')}.`);
      }
    } finally {
      setGundamLoading(false);
    }
  };

  const handleSaveGundam = () => {
    if (!gundamPreviewDeck) return;
    try {
      upsertCustomGundamDeck(gundamPreviewDeck);
      setGundamDecks(listAllGundamDecks());
      setGundamFeedback(`Deck "${gundamPreviewDeck.name}" salvo.`);
      setGundamPreviewDeck(null);
      setGundamValidation(null);
    } catch (err) {
      setGundamFeedback(err instanceof Error ? err.message : 'Deck inválido.');
    }
  };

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

  const handleOpImport = async () => {
    setOpFeedback(null);
    setOpPreviewDeck(null);
    setOpValidation(null);
    if (!opRawList.trim()) {
      setOpFeedback('Cole uma decklist de One Piece antes de importar.');
      return;
    }

    const parsed = parseOpDecklist(opRawList, OP_BUILTIN_CATALOG);
    setOpWarnings(parsed.warnings);

    const requestItems: Array<{ code: string; nameHint?: string; isLeader?: boolean }> = [];
    if (parsed.leaderCode) {
      requestItems.push({ code: parsed.leaderCode, isLeader: true });
    }
    for (const e of parsed.entries) {
      requestItems.push({ code: e.code, nameHint: e.nameHint });
    }
    if (requestItems.length === 0) {
      setOpFeedback('Nenhuma carta reconhecida na lista.');
      return;
    }

    setOpLoading(true);
    try {
      const { cards, missingCodes } = await fetchOpCardsByCodes(requestItems);
      const leaderCode = parsed.leaderCode ?? '';
      const leaderDef = leaderCode ? cards[leaderCode] ?? null : null;
      const valEntries = parsed.entries.map((e) => ({
        definition: cards[e.code] ?? null,
        quantity: e.quantity,
        code: e.code,
      }));
      const val = validateOpDeck(leaderDef, valEntries);
      setOpValidation(val);

      const fallbackName = leaderDef ? `Deck — ${leaderDef.name}` : 'Deck One Piece';
      setOpPreviewDeck({
        id: `op-custom-${Date.now()}`,
        name: opDeckName.trim() || fallbackName,
        archetype: leaderDef?.colors.join('/') || 'Importado',
        description: `Lista One Piece com ${val.totalCards} carta(s).`,
        isStarter: false,
        leaderCode,
        entries: parsed.entries.map((e) => ({ code: e.code, quantity: e.quantity })),
        definitions: cards,
        updatedAt: Date.now(),
      });

      if (missingCodes.length > 0) {
        setOpFeedback(
          `${missingCodes.length} carta(s) indisponíveis remotamente — criadas em modo texto: ${missingCodes.slice(0, 6).join(', ')}${missingCodes.length > 6 ? '...' : ''}.`,
        );
      } else {
        setOpFeedback('Lista de One Piece carregada com cache local!');
      }
    } catch (err) {
      setOpFeedback(err instanceof Error ? err.message : 'Erro ao importar lista.');
    } finally {
      setOpLoading(false);
    }
  };

  const handleOpLeaderChange = (nextLeaderCode: string) => {
    if (!opPreviewDeck) return;
    const prevLeaderCode = opPreviewDeck.leaderCode;
    if (prevLeaderCode === nextLeaderCode) return;
    const qtyMap = new Map<string, number>();
    for (const e of opPreviewDeck.entries) {
      qtyMap.set(e.code, (qtyMap.get(e.code) ?? 0) + e.quantity);
    }
    if (prevLeaderCode && opPreviewDeck.definitions[prevLeaderCode]) {
      qtyMap.set(prevLeaderCode, (qtyMap.get(prevLeaderCode) ?? 0) + 1);
    }
    if (nextLeaderCode && opPreviewDeck.definitions[nextLeaderCode]) {
      const cur = qtyMap.get(nextLeaderCode) ?? 0;
      if (cur <= 1) qtyMap.delete(nextLeaderCode);
      else qtyMap.set(nextLeaderCode, cur - 1);
    }
    const nextEntries = Array.from(qtyMap.entries()).map(([code, quantity]) => ({ code, quantity }));
    const nextLeader = nextLeaderCode ? opPreviewDeck.definitions[nextLeaderCode] ?? null : null;
    const val = validateOpDeck(
      nextLeader,
      nextEntries.map((e) => ({
        definition: opPreviewDeck.definitions[e.code] ?? null,
        quantity: e.quantity,
        code: e.code,
      })),
    );
    setOpValidation(val);
    setOpPreviewDeck({
      ...opPreviewDeck,
      leaderCode: nextLeaderCode,
      entries: nextEntries,
      description: `Lista One Piece com ${val.totalCards} carta(s).`,
    });
  };

  const handleSaveOpDeck = () => {
    if (!opPreviewDeck || !opPreviewDeck.leaderCode) return;
    const toSave: OpSavedDeck = {
      ...opPreviewDeck,
      name: opDeckName.trim() || opPreviewDeck.name,
    };
    const validation = validateOpSavedDeck(toSave);
    setOpValidation(validation);
    if (!validation.valid) {
      const reasons = validation.issues
        .filter((i) => i.level === 'error')
        .map((i) => i.message)
        .join(' ');
      setOpFeedback(`Deck não salvo — corrija antes: ${reasons}`);
      return;
    }
    upsertCustomOpDeck(toSave);
    setOpDecks(listAllOpDecks());
    setOpFeedback(`Deck "${toSave.name}" salvo no navegador!`);
  };

  const handleDuplicateOpDeck = (deck: OpSavedDeck) => {
    const validation = validateOpSavedDeck(deck);
    if (!validation.valid) {
      const reasons = validation.issues
        .filter((i) => i.level === 'error')
        .map((i) => i.message)
        .join(' ');
      setOpFeedback(`Deck "${deck.name}" está inválido e não foi duplicado: ${reasons}`);
      return;
    }
    const copy: OpSavedDeck = {
      ...deck,
      id: `op-custom-${Date.now()}`,
      name: `${deck.name} (Cópia)`,
      isStarter: false,
      updatedAt: Date.now(),
    };
    upsertCustomOpDeck(copy);
    setOpDecks(listAllOpDecks());
    setOpFeedback(`Deck duplicado como "${copy.name}".`);
  };

  const handleDeleteOpDeck = (deckId: string) => {
    if (opConfirmDeleteId !== deckId) {
      setOpConfirmDeleteId(deckId);
      window.setTimeout(() => setOpConfirmDeleteId((prev) => (prev === deckId ? null : prev)), 4000);
      return;
    }
    deleteCustomOpDeck(deckId);
    setOpConfirmDeleteId(null);
    setOpDecks(listAllOpDecks());
  };

  const handleExportOpText = (deck: OpSavedDeck) => {
    const content = formatOpDecklistText(deck);
    try {
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${deck.name.replace(/[^a-zA-Z0-9_-]+/g, '_')}.txt`;
      a.click();
      URL.revokeObjectURL(url);
      setOpFeedback(`Decklist "${deck.name}" exportada no formato OPTCGSim (.txt).`);
    } catch {
      void navigator.clipboard?.writeText(content);
      setOpFeedback(`Decklist "${deck.name}" copiada para a área de transferência.`);
    }
  };

  const handleLorImport = async () => {
    setLorFeedback(null);
    setLorPreviewDeck(null);
    setLorValidation(null);
    setLorProgress(null);

    if (!lorRawList.trim()) {
      setLorFeedback('Cole uma decklist de Disney Lorcana antes de importar.');
      return;
    }

    const parsed = parseLorcanaDecklist(lorRawList);
    setLorWarnings(parsed.warnings);

    if (parsed.entries.length === 0) {
      setLorFeedback('Nenhuma carta reconhecida na lista.');
      return;
    }

    setLorLoading(true);
    setLorProgress({ done: 0, total: parsed.entries.length });
    try {
      const { cards, missingNames } = await fetchLorcanaCards(parsed.entries, (done, total) => {
        setLorProgress({ done, total });
      });

      const definitions: Record<string, LorcanaCardDefinition> = {};
      const entriesMap = new Map<string, { definition: LorcanaCardDefinition; quantity: number }>();

      for (const entry of parsed.entries) {
        const key = entry.fullName
          .trim()
          .toLowerCase()
          .replace(/\s+[–—-]\s+/g, ' - ')
          .replace(/\s+/g, ' ');
        const def = cards[key];
        if (!def) continue;
        definitions[def.id] = def;
        const prev = entriesMap.get(def.id);
        entriesMap.set(def.id, {
          definition: def,
          quantity: (prev?.quantity ?? 0) + entry.quantity,
        });
      }

      const valEntries = Array.from(entriesMap.values());
      const val = validateLorcanaDeck(valEntries);
      setLorValidation(val);

      const inksLabel =
        val.inks.length > 0
          ? val.inks.map((ink) => LORCANA_INK_LABELS[ink]).join(' / ')
          : 'Custom';
      setLorPreviewDeck({
        id: `lor-custom-${Date.now()}`,
        name: lorDeckName.trim() || `Deck Lorcana (${inksLabel})`,
        archetype: inksLabel,
        description: `Lista Lorcana com ${val.totalCards} carta(s) · ${val.inkableCount} Inkable / ${val.uninkableCount} Uninkable.`,
        isStarter: false,
        entries: valEntries.map((item) => ({
          definitionId: item.definition.id,
          quantity: item.quantity,
        })),
        definitions,
        updatedAt: Date.now(),
      });

      const withImages = Object.values(definitions).filter((d) => hasLorcanaAvifImages(d)).length;
      if (missingNames.length > 0) {
        setLorFeedback(
          `${missingNames.length} carta(s) indisponíveis na Lorcast — criadas em modo texto: ${missingNames.slice(0, 5).join(', ')}${missingNames.length > 5 ? '...' : ''}.`,
        );
      } else {
        setLorFeedback(
          `Lista carregada (${withImages}/${Object.keys(definitions).length} cartas com imagem AVIF)!`,
        );
      }
    } catch (err) {
      setLorFeedback(err instanceof Error ? err.message : 'Erro ao importar lista de Lorcana.');
    } finally {
      setLorLoading(false);
    }
  };

  const handleSaveLorDeck = () => {
    if (!lorPreviewDeck) return;
    const toSave: LorcanaSavedDeck = {
      ...lorPreviewDeck,
      name: lorDeckName.trim() || lorPreviewDeck.name,
    };
    const validation = validateLorcanaSavedDeck(toSave);
    setLorValidation(validation);
    if (!validation.valid) {
      const reasons = validation.issues
        .filter((i) => i.level === 'error')
        .map((i) => i.message)
        .join(' ');
      setLorFeedback(`Deck não salvo — corrija antes: ${reasons}`);
      return;
    }
    upsertCustomLorcanaDeck(toSave);
    setLorDecks(listAllLorcanaDecks());
    setLorFeedback(`Deck "${toSave.name}" salvo no navegador!`);
  };

  const handleDuplicateLorDeck = (deck: LorcanaSavedDeck) => {
    const validation = validateLorcanaSavedDeck(deck);
    if (!validation.valid) {
      const reasons = validation.issues
        .filter((i) => i.level === 'error')
        .map((i) => i.message)
        .join(' ');
      setLorFeedback(`Deck "${deck.name}" está inválido e não foi duplicado: ${reasons}`);
      return;
    }
    const copy: LorcanaSavedDeck = {
      ...deck,
      id: `lor-custom-${Date.now()}`,
      name: `${deck.name} (Cópia)`,
      isStarter: false,
      updatedAt: Date.now(),
    };
    upsertCustomLorcanaDeck(copy);
    setLorDecks(listAllLorcanaDecks());
    setLorFeedback(`Deck duplicado como "${copy.name}".`);
  };

  const handleDeleteLorDeck = (deckId: string) => {
    if (lorConfirmDeleteId !== deckId) {
      setLorConfirmDeleteId(deckId);
      window.setTimeout(
        () => setLorConfirmDeleteId((prev) => (prev === deckId ? null : prev)),
        4000,
      );
      return;
    }
    deleteCustomLorcanaDeck(deckId);
    setLorConfirmDeleteId(null);
    setLorDecks(listAllLorcanaDecks());
  };

  const handleExportLorText = (deck: LorcanaSavedDeck) => {
    const content = formatLorcanaDecklistText(deck);
    try {
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${deck.name.replace(/[^a-zA-Z0-9_-]+/g, '_')}.txt`;
      a.click();
      URL.revokeObjectURL(url);
      setLorFeedback(`Decklist "${deck.name}" exportada em texto (.txt).`);
    } catch {
      void navigator.clipboard?.writeText(content);
      setLorFeedback(`Decklist "${deck.name}" copiada para a área de transferência.`);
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
                {selectedGame === 'onepiece'
                  ? 'One Piece Card Game · 1 Líder + 50 cartas (OPTCGSim / Limitless)'
                  : selectedGame === 'lorcana'
                    ? 'Disney Lorcana · 60+ cartas · até 2 tintas · máx. 4 cópias (Dreamborn / Lorcania)'
                    : selectedGame === 'gundam'
                      ? 'Gundam Card Game · 50 cartas · 1–2 cores · máx. 4 cópias'
                      : 'Commander, Standard, Pioneer, Modern, Pauper, Legacy e Casual'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-800 bg-slate-950/80 p-1">
            <button
              type="button"
              onClick={() => setSelectedGame('edh')}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                selectedGame === 'edh'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              Magic: The Gathering
            </button>
            <button
              type="button"
              onClick={() => setSelectedGame('onepiece')}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                selectedGame === 'onepiece'
                  ? 'bg-rose-500 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              One Piece CG
            </button>
            <button
              type="button"
              onClick={() => setSelectedGame('gundam')}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                selectedGame === 'gundam'
                  ? 'bg-sky-500 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              Gundam CG
            </button>
            <button
              type="button"
              onClick={() => setSelectedGame('lorcana')}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                selectedGame === 'lorcana'
                  ? 'bg-purple-500 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              Disney Lorcana
            </button>
          </div>
        </div>
      </header>

      {selectedGame === 'gundam' ? (
        <main className="mx-auto grid w-full max-w-6xl flex-1 gap-6 px-4 py-6 lg:grid-cols-[1.05fr_0.95fr]">
          <section className="mesa-panel space-y-4 rounded-2xl p-5">
            <div className="flex items-center gap-2">
              <Upload className="h-5 w-5 text-sky-400" />
              <h2 className="text-base font-bold text-slate-100">Importar Decklist Gundam</h2>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-400">Nome do deck</label>
              <input
                type="text"
                value={gundamDeckName}
                onChange={(e) => setGundamDeckName(e.target.value)}
                placeholder="Ex: Strike Freedom Blockers"
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-sky-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-400">
                Lista (50 cartas, códigos GD/ST)
              </label>
              <textarea
                value={gundamRawList}
                onChange={(e) => setGundamRawList(e.target.value)}
                rows={11}
                placeholder={'4 GD05-002 Strike Freedom Gundam\n4 GD05-081 Kira Yamato\n...'}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 p-3 font-mono text-xs leading-relaxed text-slate-100 placeholder-slate-600 focus:border-sky-400 focus:outline-none"
              />
            </div>
            <button
              type="button"
              disabled={gundamLoading}
              onClick={() => void handleImportGundam()}
              className="w-full rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-sky-400 disabled:opacity-60"
            >
              {gundamLoading ? 'Buscando cartas...' : 'Importar e validar'}
            </button>
            {gundamFeedback && (
              <div role="alert" className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                {gundamFeedback}
              </div>
            )}
            {gundamPreviewDeck && gundamValidation && (
              <div className="space-y-2 rounded-xl border border-slate-700 bg-slate-950/60 p-3 text-xs">
                <p className="flex items-center gap-1.5 font-bold text-slate-100">
                  {gundamValidation.valid ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <AlertCircle className="h-4 w-4 text-rose-400" />
                  )}
                  {gundamPreviewDeck.name} — {gundamValidation.totalCards} cartas ·{' '}
                  {gundamValidation.colors.map((c) => GUNDAM_COLOR_LABELS[c]).join('/')}
                </p>
                {gundamValidation.issues.map((issue) => (
                  <p key={issue.message} className={issue.level === 'error' ? 'text-rose-300' : 'text-amber-300'}>
                    {issue.message}
                  </p>
                ))}
                <button
                  type="button"
                  disabled={!gundamValidation.valid}
                  onClick={handleSaveGundam}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Save className="h-3.5 w-3.5" /> Salvar deck
                </button>
                {!gundamValidation.valid && (
                  <p className="text-slate-400">Deck inválido não é salvo — corrija a lista e importe de novo.</p>
                )}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-base font-bold text-slate-100">Decks Gundam ({gundamDecks.length})</h2>
            {gundamDecks.map((deck) => {
              const validation = validateGundamSavedDeck(deck);
              return (
                <article key={deck.id} className="mesa-panel rounded-2xl p-4">
                  <div className="flex flex-wrap items-start gap-3">
                    <DeckCoverThumb src={deckShowcaseArt(deck.id) ?? resolveGundamDeckCover(deck)} name={deck.name} />
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-bold text-slate-100">{deck.name}</h3>
                      <p className="mt-0.5 text-xs text-slate-400">{deck.description}</p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {validation.totalCards} cartas · {deck.colors.map((c) => GUNDAM_COLOR_LABELS[c]).join('/')}
                        {deck.source && (
                          <>
                            {' · '}
                            <a href={deck.source} target="_blank" rel="noreferrer" className="text-sky-300 underline">
                              fonte da lista
                            </a>
                          </>
                        )}
                      </p>
                      {!validation.valid && (
                        <p className="mt-1 text-[11px] text-rose-300">
                          {validation.issues.filter((i) => i.level === 'error').map((i) => i.message).join(' ')}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {onTestGundamGame && (
                      <>
                        <button type="button" disabled={!validation.valid} onClick={() => onTestGundamGame('bots', deck.id)} className="inline-flex items-center gap-1 rounded-xl bg-sky-500 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-sky-400 disabled:opacity-40">
                          <Play className="h-3.5 w-3.5" /> vs Bot
                        </button>
                        <button type="button" disabled={!validation.valid} onClick={() => onTestGundamGame('goldfish', deck.id)} className="inline-flex items-center gap-1 rounded-xl border border-slate-600 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-100 hover:bg-slate-700 disabled:opacity-40">
                          Goldfish
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setGundamDeckName(`${deck.name} (cópia)`);
                        setGundamRawList(exportGundamDeckText(deck));
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-600 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-100 hover:bg-slate-700"
                    >
                      <Download className="h-3.5 w-3.5" /> Exportar / duplicar
                    </button>
                    {!deck.isStarter && deck.id.startsWith('gundam-custom-') && (
                      gundamConfirmDeleteId === deck.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            deleteCustomGundamDeck(deck.id);
                            setGundamDecks(listAllGundamDecks());
                            setGundamConfirmDeleteId(null);
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-rose-500"
                        >
                          Confirmar exclusão
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setGundamConfirmDeleteId(deck.id)}
                          className="inline-flex items-center gap-1 rounded-xl border border-rose-700 bg-rose-950/50 px-2.5 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-900/50"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Excluir
                        </button>
                      )
                    )}
                  </div>
                </article>
              );
            })}
          </section>
        </main>
      ) : selectedGame === 'lorcana' ? (
        <main className="mx-auto grid w-full max-w-6xl flex-1 gap-6 px-4 py-6 lg:grid-cols-[1.05fr_0.95fr]">
          <section className="mesa-panel space-y-4 rounded-2xl p-5">
            <div className="flex items-center gap-2">
              <Upload className="h-5 w-5 text-purple-400" />
              <h2 className="text-base font-bold text-slate-100">Importar Decklist Lorcana</h2>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-400">Nome do deck</label>
              <input
                type="text"
                value={lorDeckName}
                onChange={(e) => setLorDeckName(e.target.value)}
                placeholder="Ex: Amber/Amethyst Bounce Control"
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-purple-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-400">
                Lista (Dreamborn.ink / Lorcania / texto)
              </label>
              <textarea
                value={lorRawList}
                onChange={(e) => setLorRawList(e.target.value)}
                rows={11}
                placeholder={`# Characters\n4 Mickey Mouse - Brave Little Tailor\n4x Elsa - Spirit of Winter\n4 Aladdin - Heroic Outlaw (1-104)\n...`}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 p-3 font-mono text-xs leading-relaxed text-slate-100 placeholder-slate-600 focus:border-purple-400 focus:outline-none"
              />
            </div>

            <button
              type="button"
              disabled={lorLoading}
              onClick={() => void handleLorImport()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-purple-500 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-purple-400 disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              {lorLoading && lorProgress
                ? `Importando da Lorcast (${lorProgress.done}/${lorProgress.total})...`
                : 'Importar e Validar'}
            </button>

            {lorLoading && lorProgress && lorProgress.total > 0 && (
              <div className="space-y-1">
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-purple-500 to-fuchsia-400 transition-all duration-200"
                    style={{
                      width: `${Math.min(100, Math.round((lorProgress.done / lorProgress.total) * 100))}%`,
                    }}
                  />
                </div>
                <p className="text-right font-mono text-[10px] text-slate-400">
                  {lorProgress.done}/{lorProgress.total} cartas verificadas
                </p>
              </div>
            )}

            {lorFeedback && (
              <div className="rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2 text-xs text-slate-200">
                {lorFeedback}
              </div>
            )}

            {lorWarnings.length > 0 && (
              <ul className="space-y-1 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                {lorWarnings.map((w, idx) => (
                  <li key={idx}>• {w}</li>
                ))}
              </ul>
            )}

            {lorValidation && (
              <div
                className={`space-y-2.5 rounded-xl border p-3.5 text-xs ${
                  lorValidation.valid
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
                    : 'border-rose-500/40 bg-rose-500/10 text-rose-100'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-bold">
                    {lorValidation.valid ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <AlertCircle className="h-4 w-4 text-rose-400" />
                    )}
                    {lorValidation.valid
                      ? 'Deck válido para Disney Lorcana!'
                      : 'Pendências encontradas'}
                  </span>
                  <span className="font-mono">{lorValidation.totalCards}/60+ cartas</span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {lorValidation.inks.map((ink) => (
                    <span
                      key={ink}
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${LORCANA_INK_BADGE[ink]}`}
                    >
                      {LORCANA_INK_LABELS[ink]}
                    </span>
                  ))}
                  <span className="rounded-full border border-emerald-400/40 bg-slate-950/60 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                    Inkable: {lorValidation.inkableCount}
                  </span>
                  <span className="rounded-full border border-slate-600 bg-slate-950/60 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                    Uninkable: {lorValidation.uninkableCount}
                  </span>
                </div>

                {lorValidation.issues.length > 0 && (
                  <ul className="max-h-36 space-y-1 overflow-y-auto pt-1 text-[11px]">
                    {lorValidation.issues.slice(0, 14).map((issue, idx) => (
                      <li
                        key={idx}
                        className={
                          issue.level === 'warning' ? 'text-amber-200' : 'text-rose-100'
                        }
                      >
                        • {issue.message}
                      </li>
                    ))}
                  </ul>
                )}

                {lorPreviewDeck && (
                  <button
                    type="button"
                    onClick={handleSaveLorDeck}
                    className="mt-1 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-purple-200 ring-1 ring-purple-400/40 transition hover:bg-slate-800"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Salvar deck Lorcana
                  </button>
                )}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-base font-bold text-slate-100">
              Decks Lorcana ({lorDecks.length})
            </h2>
            <div className="grid gap-3">
              {lorDecks.map((deck) => {
                const inks = Array.from(
                  new Set(
                    deck.entries
                      .map((e) => deck.definitions[e.definitionId]?.ink)
                      .filter((ink): ink is LorcanaInk => Boolean(ink)),
                  ),
                );
                let total = 0;
                let inkableCount = 0;
                let uninkableCount = 0;
                for (const e of deck.entries) {
                  const def = deck.definitions[e.definitionId];
                  total += e.quantity;
                  if (def?.inkable) inkableCount += e.quantity;
                  else uninkableCount += e.quantity;
                }

                return (
                  <div
                    key={deck.id}
                    className="mesa-panel flex flex-col justify-between gap-3 rounded-2xl p-4 sm:flex-row sm:items-center"
                  >
                    <DeckCoverThumb src={deckShowcaseArt(deck.id) ?? resolveLorcanaDeckCover(deck)} name={deck.name} />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-slate-100">{deck.name}</h3>
                        {deck.isBuiltin ? (
                          <span className="rounded-full border border-purple-500/40 bg-purple-500/15 px-2 py-0.5 text-[10px] font-semibold text-purple-200">
                            Meta Core
                          </span>
                        ) : deck.isStarter ? (
                          <span className="rounded-full border border-purple-500/40 bg-purple-500/15 px-2 py-0.5 text-[10px] font-semibold text-purple-200">
                            Inicial
                          </span>
                        ) : (
                          <span className="rounded-full border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                            Custom
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {inks.map((ink) => (
                          <span
                            key={ink}
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${LORCANA_INK_BADGE[ink]}`}
                          >
                            {LORCANA_INK_LABELS[ink]}
                          </span>
                        ))}
                        <span className="text-[11px] text-slate-400">
                          {total} cartas · {inkableCount} Inkable / {uninkableCount} Uninkable
                        </span>
                      </div>
                      {deck.description && (
                        <p className="text-[11px] text-slate-500">{deck.description}</p>
                      )}
                      {deck.source && (
                        <p className="text-[11px] text-slate-500">
                          Fonte:{' '}
                          <a href={deck.source} target="_blank" rel="noreferrer" className="text-sky-300 underline">
                            {deck.sourceLabel ?? 'lista do torneio'}
                          </a>
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      {onTestLorcanaGame && (
                        <>
                          <button
                            type="button"
                            onClick={() => onTestLorcanaGame('goldfish', deck.id)}
                            className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-2.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
                          >
                            <Play className="h-3.5 w-3.5" /> Goldfish
                          </button>
                          <button
                            type="button"
                            onClick={() => onTestLorcanaGame('bots', deck.id)}
                            className="inline-flex items-center gap-1 rounded-xl bg-purple-500 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-purple-400"
                          >
                            1×1 vs Bot
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => handleExportLorText(deck)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-amber-400/50"
                      >
                        <Download className="h-3.5 w-3.5" /> .txt
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateLorDeck(deck)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-400/50"
                      >
                        <Save className="h-3.5 w-3.5" /> Duplicar
                      </button>
                      {!deck.isStarter && !deck.isBuiltin && (
                        <button
                          type="button"
                          onClick={() => handleDeleteLorDeck(deck.id)}
                          className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                            lorConfirmDeleteId === deck.id
                              ? 'border-rose-500 bg-rose-500 text-white'
                              : 'border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                          }`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {lorConfirmDeleteId === deck.id ? 'Confirmar?' : ''}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </main>
      ) : selectedGame === 'onepiece' ? (
        <main className="mx-auto grid w-full max-w-6xl flex-1 gap-6 px-4 py-6 lg:grid-cols-[1.05fr_0.95fr]">
          <section className="mesa-panel space-y-4 rounded-2xl p-5">
            <div className="flex items-center gap-2">
              <Upload className="h-5 w-5 text-rose-400" />
              <h2 className="text-base font-bold text-slate-100">Importar Decklist One Piece</h2>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-400">Nome do deck</label>
              <input
                type="text"
                value={opDeckName}
                onChange={(e) => setOpDeckName(e.target.value)}
                placeholder="Ex: Red Luffy Aggro"
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-rose-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-400">
                Lista (OPTCGSim `4xOP01-016` ou Limitless `4 OP01-016 Nami`)
              </label>
              <textarea
                value={opRawList}
                onChange={(e) => setOpRawList(e.target.value)}
                rows={11}
                placeholder={`# Leader\n1xST01-001\n\n# Deck (50)\n4xST01-006\n4xST01-007\n4 OP01-016 Nami\n...`}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 p-3 font-mono text-xs leading-relaxed text-slate-100 placeholder-slate-600 focus:border-rose-400 focus:outline-none"
              />
            </div>

            <button
              type="button"
              disabled={opLoading}
              onClick={() => void handleOpImport()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-rose-500 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-rose-400 disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              {opLoading ? 'Buscando cartas e cacheando...' : 'Importar e Validar'}
            </button>

            {opFeedback && (
              <div className="rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2 text-xs text-slate-200">
                {opFeedback}
              </div>
            )}

            {opWarnings.length > 0 && (
              <ul className="space-y-1 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                {opWarnings.map((w, idx) => (
                  <li key={idx}>• {w}</li>
                ))}
              </ul>
            )}

            {opValidation && (
              <div
                className={`space-y-2 rounded-xl border p-3.5 text-xs ${
                  opValidation.valid
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
                    : 'border-rose-500/40 bg-rose-500/10 text-rose-100'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-bold">
                    {opValidation.valid ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <AlertCircle className="h-4 w-4 text-rose-400" />
                    )}
                    {opValidation.valid ? 'Deck válido para One Piece!' : 'Pendências encontradas'}
                  </span>
                  <span className="font-mono">{opValidation.totalCards}/50 cartas</span>
                </div>
                {opValidation.leaderName && (
                  <p className="text-slate-200">
                    Líder: <strong>{opValidation.leaderName}</strong> ({opValidation.colors.join('/')})
                  </p>
                )}
                {opValidation.issues.length > 0 && (
                  <ul className="max-h-36 space-y-1 overflow-y-auto pt-1 text-[11px]">
                    {opValidation.issues.slice(0, 12).map((issue, idx) => (
                      <li key={idx}>• {issue.message}</li>
                    ))}
                  </ul>
                )}
                {opPreviewDeck && (
                  <div className="space-y-1.5 rounded-lg border border-slate-700/80 bg-slate-950/70 p-2.5">
                    <label className="block text-[11px] font-semibold text-amber-300">
                      Líder selecionado
                    </label>
                    <select
                      value={opPreviewDeck.leaderCode}
                      onChange={(e) => handleOpLeaderChange(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 focus:border-rose-400 focus:outline-none"
                    >
                      <option value="">— Selecione um Líder —</option>
                      {Object.values(opPreviewDeck.definitions)
                        .sort(
                          (a: OpCardDefinition, b: OpCardDefinition) =>
                            Number(b.category === 'leader') - Number(a.category === 'leader') ||
                            a.code.localeCompare(b.code),
                        )
                        .map((def) => (
                          <option key={def.code} value={def.code}>
                            {def.category === 'leader' ? '★ ' : ''}
                            {def.code} — {def.name} ({def.colors.join('/')})
                          </option>
                        ))}
                    </select>
                  </div>
                )}
                {opPreviewDeck && (
                  <button
                    type="button"
                    disabled={!opPreviewDeck.leaderCode || (opValidation !== null && !opValidation.valid)}
                    title={
                      opValidation && !opValidation.valid
                        ? 'Corrija as pendências acima para salvar'
                        : undefined
                    }
                    onClick={handleSaveOpDeck}
                    className="mt-2 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-rose-200 ring-1 ring-rose-400/40 transition hover:bg-slate-800 disabled:opacity-45"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Salvar deck One Piece
                  </button>
                )}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-base font-bold text-slate-100">Decks One Piece ({opDecks.length})</h2>
            <div className="grid gap-3">
              {opDecks.map((deck) => {
                const leader = deck.definitions[deck.leaderCode];
                const total = deck.entries.reduce((sum, e) => sum + e.quantity, 0);
                return (
                  <div
                    key={deck.id}
                    className="mesa-panel flex flex-col justify-between gap-3 rounded-2xl p-4 sm:flex-row sm:items-center"
                  >
                    <DeckCoverThumb src={deckShowcaseArt(deck.id) ?? resolveOpDeckCover(deck)} name={deck.name} />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-slate-100">{deck.name}</h3>
                        {deck.isBuiltin ? (
                          <span className="rounded-full border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-200">
                            Meta OP-18
                          </span>
                        ) : deck.isStarter ? (
                          <span className="rounded-full border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-200">
                            Inicial
                          </span>
                        ) : (
                          <span className="rounded-full border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                            Custom
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400">
                        Líder: <span className="text-slate-200">{leader?.name ?? deck.leaderCode}</span>{' '}
                        ({leader?.colors.join('/') ?? '—'}) • {total} cartas
                      </p>
                      {deck.description && <p className="text-[11px] text-slate-500">{deck.description}</p>}
                      {deck.source && (
                        <p className="text-[11px] text-slate-500">
                          Fonte:{' '}
                          <a href={deck.source} target="_blank" rel="noreferrer" className="text-sky-300 underline">
                            {deck.sourceLabel ?? 'lista do torneio'}
                          </a>
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      {onTestOpGame && (
                        <>
                          <button
                            type="button"
                            onClick={() => onTestOpGame('goldfish', deck.id)}
                            className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-2.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
                          >
                            <Play className="h-3.5 w-3.5" /> Goldfish
                          </button>
                          <button
                            type="button"
                            onClick={() => onTestOpGame('bots', deck.id)}
                            className="inline-flex items-center gap-1 rounded-xl bg-rose-500 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-rose-400"
                          >
                            1×1 vs Bot
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => handleExportOpText(deck)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-amber-400/50"
                      >
                        <Download className="h-3.5 w-3.5" /> .txt
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateOpDeck(deck)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-400/50"
                      >
                        <Save className="h-3.5 w-3.5" /> Duplicar
                      </button>
                      {!deck.isStarter && !deck.isBuiltin && (
                        <button
                          type="button"
                          onClick={() => handleDeleteOpDeck(deck.id)}
                          className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                            opConfirmDeleteId === deck.id
                              ? 'border-rose-500 bg-rose-500 text-white'
                              : 'border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                          }`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {opConfirmDeleteId === deck.id ? 'Confirmar?' : ''}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </main>
      ) : (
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
                  <DeckCoverThumb src={deckShowcaseArt(deck.id) ?? resolveEdhDeckCover(deck)} name={deck.name} />
                  <div className="min-w-0 flex-1 space-y-1">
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
      )}

      <FanContentFooter />
    </div>
  );
}
