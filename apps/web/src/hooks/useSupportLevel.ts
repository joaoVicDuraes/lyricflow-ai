import {useCallback, useEffect, useRef, useState} from 'react';
import {setPreferredScaffolding, type ScaffoldingLevel, type UserProfile} from '@lyricflow/shared';

export const FADE_SUCCESS_THRESHOLD = 3;
export const INCREASE_ERROR_THRESHOLD = 2;

export const SCAFFOLDING_LABELS: Record<ScaffoldingLevel, string> = {
  beginner: 'Iniciante',
  guided: 'Guiado',
  independent: 'Autônomo'
};

export interface SupportSuggestion {
  direction: 'fade' | 'increase';
  fromLevel: ScaffoldingLevel;
  targetLevel: ScaffoldingLevel;
  reasonPt: string;
}

export interface SupportLevelState {
  level: ScaffoldingLevel;
  cleanSuccessStreak: number;
  errorStreak: number;
  suggestion: SupportSuggestion | null;
  dismissedTarget: ScaffoldingLevel | null;
}

export interface LearningOutcomeInput {
  correct: boolean;
  usedHint?: boolean;
}

export function resolveInitialScaffolding(
  profile?: Pick<UserProfile, 'preferredScaffolding'> | null,
  recommendedScaffolding?: ScaffoldingLevel
): ScaffoldingLevel {
  return profile?.preferredScaffolding ?? recommendedScaffolding ?? 'beginner';
}

export function getNextFadedLevel(level: ScaffoldingLevel): ScaffoldingLevel | null {
  if (level === 'beginner') return 'guided';
  if (level === 'guided') return 'independent';
  return null;
}

export function getNextIncreasedLevel(level: ScaffoldingLevel): ScaffoldingLevel | null {
  if (level === 'independent') return 'guided';
  if (level === 'guided') return 'beginner';
  return null;
}

export function createSupportLevelState(level: ScaffoldingLevel): SupportLevelState {
  return {
    level,
    cleanSuccessStreak: 0,
    errorStreak: 0,
    suggestion: null,
    dismissedTarget: null
  };
}

export function applyLearningOutcome(
  state: SupportLevelState,
  outcome: LearningOutcomeInput
): SupportLevelState {
  const usedHint = Boolean(outcome.usedHint);

  if (outcome.correct) {
    if (usedHint) {
      return {
        ...state,
        cleanSuccessStreak: 0,
        errorStreak: 0
      };
    }

    const nextCleanStreak = state.cleanSuccessStreak + 1;
    let nextSuggestion = state.suggestion;

    if (nextCleanStreak >= FADE_SUCCESS_THRESHOLD) {
      const target = getNextFadedLevel(state.level);
      if (target && state.dismissedTarget !== target) {
        nextSuggestion = {
          direction: 'fade',
          fromLevel: state.level,
          targetLevel: target,
          reasonPt: `Você acertou ${FADE_SUCCESS_THRESHOLD} seguidas sem pista! Quer passar para o modo ${SCAFFOLDING_LABELS[target]}?`
        };
      }
    }

    return {
      ...state,
      cleanSuccessStreak: nextCleanStreak,
      errorStreak: 0,
      suggestion: nextSuggestion
    };
  }

  const nextErrorStreak = state.errorStreak + 1;
  let nextSuggestion = state.suggestion;

  if (nextErrorStreak >= INCREASE_ERROR_THRESHOLD) {
    const target = getNextIncreasedLevel(state.level);
    if (target && state.dismissedTarget !== target) {
      nextSuggestion = {
        direction: 'increase',
        fromLevel: state.level,
        targetLevel: target,
        reasonPt: `Notamos ${INCREASE_ERROR_THRESHOLD} erros seguidos. Quer ativar o apoio ${SCAFFOLDING_LABELS[target]} para reforçar este trecho?`
      };
    }
  }

  return {
    ...state,
    cleanSuccessStreak: 0,
    errorStreak: nextErrorStreak,
    suggestion: nextSuggestion
  };
}

export function acceptSupportSuggestion(state: SupportLevelState): SupportLevelState {
  if (!state.suggestion) return state;
  return {
    level: state.suggestion.targetLevel,
    cleanSuccessStreak: 0,
    errorStreak: 0,
    suggestion: null,
    dismissedTarget: null
  };
}

export function dismissSupportSuggestion(state: SupportLevelState): SupportLevelState {
  if (!state.suggestion) return state;
  return {
    ...state,
    cleanSuccessStreak: 0,
    errorStreak: 0,
    suggestion: null,
    dismissedTarget: state.suggestion.targetLevel
  };
}

export function setSupportLevelState(
  _state: SupportLevelState,
  nextLevel: ScaffoldingLevel
): SupportLevelState {
  return createSupportLevelState(nextLevel);
}

export function resetSupportStreaks(state: SupportLevelState): SupportLevelState {
  return {
    ...state,
    cleanSuccessStreak: 0,
    errorStreak: 0,
    suggestion: null
  };
}

export function applyScaffoldingToProfile(
  profile: UserProfile,
  level: ScaffoldingLevel
): UserProfile {
  return setPreferredScaffolding(profile, level);
}

export interface UseSupportLevelOptions {
  profile: UserProfile;
  recommendedScaffolding?: ScaffoldingLevel;
  onProfileChange?: (nextProfile: UserProfile) => void;
}

export interface UseSupportLevelReturn {
  level: ScaffoldingLevel;
  setLevel: (nextLevel: ScaffoldingLevel) => void;
  suggestion: SupportSuggestion | null;
  cleanSuccessStreak: number;
  errorStreak: number;
  recordLearningOutcome: (outcome: LearningOutcomeInput) => void;
  acceptSuggestion: () => void;
  dismissSuggestion: () => void;
  resetStreaks: () => void;
}

export function useSupportLevel({
  profile,
  recommendedScaffolding,
  onProfileChange
}: UseSupportLevelOptions): UseSupportLevelReturn {
  const initialLevel = resolveInitialScaffolding(profile, recommendedScaffolding);
  const [state, setState] = useState<SupportLevelState>(() => createSupportLevelState(initialLevel));

  const stateRef = useRef(state);
  stateRef.current = state;

  const profileRef = useRef(profile);
  profileRef.current = profile;

  const onProfileChangeRef = useRef(onProfileChange);
  onProfileChangeRef.current = onProfileChange;

  // Se o usuário ainda não fixou preferência explícita, acompanha a recomendação da fase
  useEffect(() => {
    const resolved = resolveInitialScaffolding(profile, recommendedScaffolding);
    if (resolved !== stateRef.current.level) {
      setState(createSupportLevelState(resolved));
    }
  }, [profile.preferredScaffolding, recommendedScaffolding]);

  const setLevel = useCallback((nextLevel: ScaffoldingLevel) => {
    setState(prev => setSupportLevelState(prev, nextLevel));
    onProfileChangeRef.current?.(applyScaffoldingToProfile(profileRef.current, nextLevel));
  }, []);

  const recordLearningOutcome = useCallback((outcome: LearningOutcomeInput) => {
    setState(prev => applyLearningOutcome(prev, outcome));
  }, []);

  const acceptSuggestion = useCallback(() => {
    const currentSuggestion = stateRef.current.suggestion;
    if (!currentSuggestion) return;
    setState(prev => acceptSupportSuggestion(prev));
    onProfileChangeRef.current?.(applyScaffoldingToProfile(profileRef.current, currentSuggestion.targetLevel));
  }, []);

  const dismissSuggestion = useCallback(() => {
    setState(prev => dismissSupportSuggestion(prev));
  }, []);

  const resetStreaks = useCallback(() => {
    setState(prev => resetSupportStreaks(prev));
  }, []);

  return {
    level: state.level,
    setLevel,
    suggestion: state.suggestion,
    cleanSuccessStreak: state.cleanSuccessStreak,
    errorStreak: state.errorStreak,
    recordLearningOutcome,
    acceptSuggestion,
    dismissSuggestion,
    resetStreaks
  };
}
