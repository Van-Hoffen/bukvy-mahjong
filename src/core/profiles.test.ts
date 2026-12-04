import { describe, expect, it } from 'vitest';
import {
  MAX_PROFILES,
  PROFILE_AVATARS,
  addProfile,
  createProfile,
  deleteProfile,
  renameProfile,
  setActiveProfile,
  spendPoints,
  type ProfilesState,
} from './profiles';

function stateWith(count: number): ProfilesState {
  let state: ProfilesState = {
    version: 1,
    activeChildId: '',
    children: [],
  };
  for (let index = 0; index < count; index += 1) {
    state = addProfile(state, `Ребёнок ${index + 1}`, PROFILE_AVATARS[index]);
  }
  return state;
}

describe('профили детей', () => {
  it('создаёт профиль с именем и аватаркой', () => {
    const child = createProfile('  Саша  ', '🦊');
    expect(child.name).toBe('Саша');
    expect(child.avatar).toBe('🦊');
    expect(child.progress.alphabet.points).toBe(0);
  });

  it('добавляет до 6 профилей и делает нового активным', () => {
    const state = stateWith(MAX_PROFILES);
    expect(state.children).toHaveLength(MAX_PROFILES);
    expect(state.activeChildId).toBe(state.children[MAX_PROFILES - 1].id);

    const extra = addProfile(state, 'Лишний', '🐼');
    expect(extra.children).toHaveLength(MAX_PROFILES);
  });

  it('списывает очки только при достаточном балансе', () => {
    const state = stateWith(1);
    state.children[0].progress.alphabet.points = 7;

    expect(spendPoints(state, 8)).toBeNull();
    const paid = spendPoints(state, 5);
    expect(paid).not.toBeNull();
    expect(paid?.children[0].progress.alphabet.points).toBe(2);
    expect(state.children[0].progress.alphabet.points).toBe(7);
  });

  it('переименовывает профиль, сохраняя прогресс', () => {
    const state = stateWith(2);
    const child = state.children[0];
    child.progress.alphabet.points = 9;

    const renamed = renameProfile(state, child.id, '  Маша  ');
    expect(renamed.children[0].name).toBe('Маша');
    expect(renamed.children[0].progress.alphabet.points).toBe(9);
    expect(renameProfile(state, child.id, '   ')).toBe(state);
  });

  it('переключает активный профиль и не даёт удалить последний', () => {
    const state = stateWith(3);
    const first = state.children[0];
    const switched = setActiveProfile(state, first.id);
    expect(switched.activeChildId).toBe(first.id);

    const one = stateWith(1);
    const stillOne = deleteProfile(one, one.children[0].id);
    expect(stillOne.children).toHaveLength(1);

    const two = stateWith(2);
    const afterDelete = deleteProfile(two, two.activeChildId);
    expect(afterDelete.children).toHaveLength(1);
    expect(afterDelete.activeChildId).toBe(afterDelete.children[0].id);
  });
});
