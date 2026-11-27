import type {RegisterLevel} from '@lyricflow/shared';

export interface LevelMeta {
  dot: string;
  label: string;
  hint: string;
  badgeClass: string;
}

export const LEVELS: Record<RegisterLevel, LevelMeta> = {
  cotidiano: {
    dot: '🟢',
    label: 'Cotidiano geral',
    hint: 'Uso seguro e natural no dia a dia.',
    badgeClass: 'bg-brand-mint/15 text-brand-deep-teal border-brand-mint/50'
  },
  informal: {
    dot: '🟡',
    label: 'Informal / jovem',
    hint: 'Amigos, redes sociais e ambientes descontraídos.',
    badgeClass: 'bg-brand-azure/12 text-brand-ocean border-brand-azure/40'
  },
  nicho: {
    dot: '🔴',
    label: 'Gíria de nicho',
    hint: 'Bom entender, mas evite em contexto formal.',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200'
  }
};
