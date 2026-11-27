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
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200'
  },
  informal: {
    dot: '🟡',
    label: 'Informal / jovem',
    hint: 'Amigos, redes sociais e ambientes descontraídos.',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200'
  },
  nicho: {
    dot: '🔴',
    label: 'Gíria de nicho',
    hint: 'Bom entender, mas evite em contexto formal.',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200'
  }
};
