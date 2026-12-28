const D = {
  agora: <><path d="M3 15c3 0 3-7 6-7s3 9 6 9 3-6 6-6" /><circle cx="9" cy="8" r="1.6" fill="currentColor" /></>,
  painel: <path d="M5 20v-7M12 20V4M19 20v-10" />,
  compromissos: <><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M4 10h16M8.5 3v4M15.500 3v4M8 15h5" /></>,
  patrimonio: <><path d="M3 19l6-8 4 5 3-4 5 7z" /><circle cx="16" cy="6" r="2" /></>,
  cadeado: <><rect x="5" y="11" width="14" height="10" rx="3" /><path d="M8 11V8a4 4 0 018 0v3" /></>,
  conta: <path d="M4 11l8-7 8 7v9H4z" />,
  fatura: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M3 10h18" /></>,
  salario: <path d="M12 4v13M6 11l6 6 6-6M5 21h14" />,
  extra: <path d="M12 4v13M6 11l6 6 6-6M5 21h14" />,
  meta: <path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5" />,
  gasto: <path d="M5 8h14l-1.5 12h-11zM9 8a3 3 0 016 0" />,
  enviar: <path d="M12 19V5M6 11l6-6 6 6" />,
  fechar: <path d="M6 6l12 12M18 6L6 18" />,
  antes: <path d="M15 5l-7 7 7 7" />,
  depois: <path d="M9 5l7 7-7 7" />,
  ajuste: <path d="M4 8h16M4 16h16M9 5v6M15 13v6" />,
  ajustes: <><path d="M4 7h9M19 7h1M4 17h1M11 17h9" /><circle cx="16" cy="7" r="3" /><circle cx="8" cy="17" r="3" /></>,
  compartilhar: <path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2" />,
  abre: <path d="M6 9l6 6 6-6" />,
};
export type NomeIcone = keyof typeof D;
export const Icone = ({ n, s = 22 }: { n: NomeIcone; s?: number }) => (
  <svg class="ic" width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{D[n]}</svg>
);
