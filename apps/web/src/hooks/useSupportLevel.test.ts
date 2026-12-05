import {describe, expect, it} from 'vitest';
import {defaultProfile} from '@lyricflow/shared';
import {
  acceptSupportSuggestion,
  applyLearningOutcome,
  applyScaffoldingToProfile,
  createSupportLevelState,
  dismissSupportSuggestion,
  resetSupportStreaks,
  resolveInitialScaffolding,
  setSupportLevelState
} from './useSupportLevel.js';

describe('useSupportLevel pure state machine', () => {
  it('resolveInitialScaffolding respeita prioridade preferredScaffolding > recommendedScaffolding > beginner', () => {
    const base = defaultProfile();
    expect(resolveInitialScaffolding(base)).toBe('beginner');
    expect(resolveInitialScaffolding(base, 'guided')).toBe('guided');
    expect(resolveInitialScaffolding({...base, preferredScaffolding: 'independent'}, 'beginner')).toBe('independent');
  });

  it('gera sugestão de fade (beginner -> guided -> independent) após 3 acertos seguidos sem pista', () => {
    let state = createSupportLevelState('beginner');

    state = applyLearningOutcome(state, {correct: true, usedHint: false});
    state = applyLearningOutcome(state, {correct: true, usedHint: false});
    expect(state.suggestion).toBeNull();
    expect(state.cleanSuccessStreak).toBe(2);

    // Acerto com pista zera streak limpo
    state = applyLearningOutcome(state, {correct: true, usedHint: true});
    expect(state.cleanSuccessStreak).toBe(0);
    expect(state.suggestion).toBeNull();

    // 3 acertos limpos seguidos disparam sugestão beginner -> guided
    state = applyLearningOutcome(state, {correct: true, usedHint: false});
    state = applyLearningOutcome(state, {correct: true, usedHint: false});
    state = applyLearningOutcome(state, {correct: true, usedHint: false});
    expect(state.suggestion).toMatchObject({
      direction: 'fade',
      fromLevel: 'beginner',
      targetLevel: 'guided'
    });

    // Aceitar aplica o nível e limpa streaks/sugestão
    state = acceptSupportSuggestion(state);
    expect(state.level).toBe('guided');
    expect(state.suggestion).toBeNull();
    expect(state.cleanSuccessStreak).toBe(0);

    // Mais 3 acertos limpos sugerem guided -> independent
    state = applyLearningOutcome(state, {correct: true, usedHint: false});
    state = applyLearningOutcome(state, {correct: true, usedHint: false});
    state = applyLearningOutcome(state, {correct: true, usedHint: false});
    expect(state.suggestion).toMatchObject({
      direction: 'fade',
      fromLevel: 'guided',
      targetLevel: 'independent'
    });

    state = acceptSupportSuggestion(state);
    expect(state.level).toBe('independent');

    // Já em independent, não sugere fade adicional
    state = applyLearningOutcome(state, {correct: true, usedHint: false});
    state = applyLearningOutcome(state, {correct: true, usedHint: false});
    state = applyLearningOutcome(state, {correct: true, usedHint: false});
    expect(state.suggestion).toBeNull();
  });

  it('gera sugestão de aumentar apoio após 2 erros seguidos (independent -> guided -> beginner)', () => {
    let state = createSupportLevelState('independent');

    state = applyLearningOutcome(state, {correct: false});
    expect(state.errorStreak).toBe(1);
    expect(state.suggestion).toBeNull();

    state = applyLearningOutcome(state, {correct: false});
    expect(state.errorStreak).toBe(2);
    expect(state.suggestion).toMatchObject({
      direction: 'increase',
      fromLevel: 'independent',
      targetLevel: 'guided'
    });

    state = acceptSupportSuggestion(state);
    expect(state.level).toBe('guided');
    expect(state.errorStreak).toBe(0);

    state = applyLearningOutcome(state, {correct: false});
    state = applyLearningOutcome(state, {correct: false});
    expect(state.suggestion).toMatchObject({
      direction: 'increase',
      fromLevel: 'guided',
      targetLevel: 'beginner'
    });

    state = acceptSupportSuggestion(state);
    expect(state.level).toBe('beginner');

    // Já em beginner, 2 erros seguidos não sugerem apoio além de beginner
    state = applyLearningOutcome(state, {correct: false});
    state = applyLearningOutcome(state, {correct: false});
    expect(state.suggestion).toBeNull();
  });

  it('dismissSuggestion dispensa sem insistir no mesmo alvo e resetStreaks/setSupportLevel limpam contadores', () => {
    let state = createSupportLevelState('beginner');
    state = applyLearningOutcome(state, {correct: true, usedHint: false});
    state = applyLearningOutcome(state, {correct: true, usedHint: false});
    state = applyLearningOutcome(state, {correct: true, usedHint: false});
    expect(state.suggestion?.targetLevel).toBe('guided');

    state = dismissSupportSuggestion(state);
    expect(state.suggestion).toBeNull();
    expect(state.dismissedTarget).toBe('guided');

    // Novos 3 acertos seguidos não reabrem a sugestão já dispensada para o mesmo alvo
    state = applyLearningOutcome(state, {correct: true, usedHint: false});
    state = applyLearningOutcome(state, {correct: true, usedHint: false});
    state = applyLearningOutcome(state, {correct: true, usedHint: false});
    expect(state.suggestion).toBeNull();

    // Reset limpa streaks mantendo o nível
    state = resetSupportStreaks(state);
    expect(state.cleanSuccessStreak).toBe(0);
    expect(state.errorStreak).toBe(0);

    // Troca manual de nível zera dismissedTarget
    state = setSupportLevelState(state, 'guided');
    expect(state.level).toBe('guided');
    expect(state.dismissedTarget).toBeNull();
  });

  it('applyScaffoldingToProfile atualiza preferredScaffolding via setPreferredScaffolding sem mutar perfil original', () => {
    const profile = defaultProfile();
    const updated = applyScaffoldingToProfile(profile, 'guided');
    expect(updated.preferredScaffolding).toBe('guided');
    expect(profile.preferredScaffolding).toBeUndefined();
  });
});
