import type {Trail} from '@lyricflow/shared';

// Catálogo inicial da Trilha de Desafios — basta editar esta lista para usar a sua playlist personalizada.
export const TRAILS: Trail[] = [
  {
    id: 'trail-core-en',
    name: 'Trilha 1 · Inglês Real com Música',
    subtitle: 'Evolua do vocabulário cotidiano até reduções rápidas da fala cantada em 5 fases progressivas.',
    badge: 'Gratuita · A2 → B2',
    stages: [
      {
        id: 'core-1',
        order: 1,
        title: 'Count on Me',
        artist: 'Bruno Mars',
        focus: 'Ritmo calmo, promessas e vocabulário do dia a dia',
        levelLabel: 'A2 · Base',
        minAccuracy: 70,
        searchQuery: 'Count on Me Bruno Mars',
        recommendedScaffolding: 'beginner'
      },
      {
        id: 'core-2',
        order: 2,
        title: 'Someone Like You',
        artist: 'Adele',
        focus: 'Passado simples, emoções e pronúncia clara',
        levelLabel: 'A2+ · Escuta',
        minAccuracy: 70,
        searchQuery: 'Someone Like You Adele',
        recommendedScaffolding: 'beginner'
      },
      {
        id: 'core-3',
        order: 3,
        title: 'Blinding Lights',
        artist: 'The Weeknd',
        focus: 'Linking entre palavras e ritmo pop contínuo',
        levelLabel: 'B1 · Fluência',
        minAccuracy: 70,
        searchQuery: 'Blinding Lights The Weeknd',
        recommendedScaffolding: 'guided'
      },
      {
        id: 'core-4',
        order: 4,
        title: 'Counting Stars',
        artist: 'OneRepublic',
        focus: 'Phrasal verbs, expressões idiomáticas e velocidade',
        levelLabel: 'B1+ · Expressões',
        minAccuracy: 70,
        searchQuery: 'Counting Stars OneRepublic',
        recommendedScaffolding: 'guided'
      },
      {
        id: 'core-5',
        order: 5,
        title: 'Lose Yourself',
        artist: 'Eminem',
        focus: 'Connected speech avançado, reduções e gírias',
        levelLabel: 'B2 · Desafio Final',
        minAccuracy: 70,
        searchQuery: 'Lose Yourself Eminem',
        recommendedScaffolding: 'independent'
      }
    ]
  },
  {
    id: 'trail-hiphop-pro',
    name: 'Trilha 2 · Connected Speech & Hip-Hop',
    subtitle: 'Contrações rápidas (wanna, gonna, ain’t), gírias culturais e ritmo acelerado com curadoria focada em escuta.',
    badge: 'Plano Pro · B2 → C1',
    lockedPro: true,
    stages: []
  }
];
