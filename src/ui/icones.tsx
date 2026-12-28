const D = {
  agora: <><path d="M3 15c3 0 3-7 6-7s3 9 6 9 3-6 6-6" /><circle cx="9" cy="8" r="1.6" fill="currentColor" /></>,
  painel: <path d="M5 20v-7M12 20V4M19 20v-10" />,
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
  abre: <path d="M6 9l6 6 6-6" />,
};
export type NomeIcone = keyof typeof D;
export const Icone = ({ n, s = 22 }: { n: NomeIcone; s?: number }) => (
  <svg class="ic" width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{D[n]}</svg>
);
