import type {RegisterLevel} from '@lyricflow/shared';

export interface LevelMeta {
  dotClass: string;
  label: string;
  hint: string;
  badgeClass: string;
}

export const LEVELS: Record<RegisterLevel, LevelMeta> = {
  cotidiano: {
    dotClass: 'bg-emerald-600',
    label: 'Cotidiano geral',
    hint: 'Uso seguro e natural no dia a dia.',
    badgeClass: 'bg-brand-mint/20 text-brand-navy border-brand-mint/60'
  },
  informal: {
    dotClass: 'bg-brand-royal',
    label: 'Informal / jovem',
    hint: 'Amigos, redes sociais e ambientes descontraídos.',
    badgeClass: 'bg-brand-azure/15 text-brand-ocean border-brand-azure/40'
  },
  nicho: {
    dotClass: 'bg-rose-600',
    label: 'Gíria de nicho',
    hint: 'Bom entender, mas evite em contexto formal.',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200'
  }
};
