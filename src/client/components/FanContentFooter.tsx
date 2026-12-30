import type { GameType } from '../../shared/platform/types.ts';

const FOOTER_COPY: Record<
  GameType,
  { notice: string; creditLabel: string; creditUrl: string; creditNote: string }
> = {
  edh: {
    notice:
      'MesaTCG é um conteúdo não oficial de fã permitido pela Política de Conteúdo de Fã da Wizards of the Coast. Não aprovado/endossado pela Wizards. Partes dos materiais utilizados são propriedade da Wizards of the Coast. ©Wizards of the Coast LLC.',
    creditLabel: 'Scryfall API',
    creditUrl: 'https://scryfall.com',
    creditNote: ' (formato WebP).',
  },
  onepiece: {
    notice:
      'MesaTCG é um projeto de fã, não oficial e sem afiliação com a Bandai, a Toei Animation ou a Shueisha. One Piece Card Game e todos os nomes e imagens são propriedade de seus respectivos donos.',
    creditLabel: 'optcgapi.com',
    creditUrl: 'https://optcgapi.com',
    creditNote: '.',
  },
  gundam: {
    notice:
      'MesaTCG é um projeto de fã, não oficial e sem afiliação com a Bandai ou a Sunrise. Gundam Card Game e todos os nomes e imagens são propriedade de seus respectivos donos.',
    creditLabel: 'gcg-api (dados da lista oficial da Bandai)',
    creditUrl: 'https://gcgapi.com',
    creditNote: '.',
  },
  lorcana: {
    notice:
      'MesaTCG é um projeto de fã, não oficial e sem afiliação com a Disney ou a Ravensburger. Disney Lorcana e todos os nomes e imagens são propriedade de seus respectivos donos.',
    creditLabel: 'Lorcast API',
    creditUrl: 'https://lorcast.com',
    creditNote: '.',
  },
};

export function FanContentFooter({
  compact = false,
  game = 'edh',
}: {
  compact?: boolean;
  game?: GameType;
}) {
  const copy = FOOTER_COPY[game];
  return (
    <footer
      className={`border-t border-slate-800/80 text-center text-slate-400 ${
        compact ? 'px-3 py-2 text-[10px] leading-snug' : 'px-4 py-5 text-xs leading-relaxed'
      }`}
    >
      <p>{copy.notice}</p>
      <p className="mt-1 text-slate-500">
        Projeto 100% gratuito e sem fins comerciais. Imagens e metadados de cartas fornecidos via{' '}
        <a
          href={copy.creditUrl}
          target="_blank"
          rel="noreferrer"
          className="text-amber-400/90 underline decoration-amber-500/40 underline-offset-2 hover:text-amber-300"
        >
          {copy.creditLabel}
        </a>
        {copy.creditNote}
      </p>
    </footer>
  );
}
