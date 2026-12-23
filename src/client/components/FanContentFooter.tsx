export function FanContentFooter({ compact = false }: { compact?: boolean }) {
  return (
    <footer
      className={`border-t border-slate-800/80 text-center text-slate-400 ${
        compact ? 'px-3 py-2 text-[10px] leading-snug' : 'px-4 py-5 text-xs leading-relaxed'
      }`}
    >
      <p>
        MesaTCG é um conteúdo não oficial de fã permitido pela{' '}
        <span className="text-slate-300">Política de Conteúdo de Fã da Wizards of the Coast</span>.
        Não aprovado/endossado pela Wizards. Partes dos materiais utilizados são propriedade da
        Wizards of the Coast. ©Wizards of the Coast LLC.
      </p>
      <p className="mt-1 text-slate-500">
        Projeto 100% gratuito e sem fins comerciais. Imagens e metadados de cartas fornecidos via{' '}
        <a
          href="https://scryfall.com"
          target="_blank"
          rel="noreferrer"
          className="text-amber-400/90 underline decoration-amber-500/40 underline-offset-2 hover:text-amber-300"
        >
          Scryfall API
        </a>{' '}
        (formato WebP).
      </p>
    </footer>
  );
}
