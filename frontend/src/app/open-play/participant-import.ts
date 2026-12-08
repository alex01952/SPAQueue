import { normalizeImportName } from './open-play-import-presets';

export interface ParticipantMatch<T> {
  name: string;
  matches: T[];
}

/** Pairs each participant name with the members whose Reclub name matches it. */
export function matchParticipantsToMembers<T extends { reClubId?: string }>(
  names: readonly string[],
  members: readonly T[],
): ParticipantMatch<T>[] {
  const byReclubName = new Map<string, T[]>();
  for (const member of members) {
    const key = member.reClubId?.trim() ? normalizeImportName(member.reClubId) : '';
    if (key) byReclubName.set(key, [...(byReclubName.get(key) ?? []), member]);
  }
  return names.map((name) => ({ name, matches: byReclubName.get(normalizeImportName(name)) ?? [] }));
}
