export const workshopSkillFields = [
  ['serve', 'Serve'], ['return', 'Return'], ['drive', 'Drive'], ['drop', 'Drop'],
  ['dink', 'Dink'], ['volley', 'Volley'], ['lob', 'Lob'], ['overhead', 'Overhead'],
  ['reset', 'Reset'], ['block', 'Block'], ['speedUp', 'Speed-up'], ['counter', 'Counter'],
  ['flick', 'Flick'], ['roll', 'Roll'], ['attack', 'Attack'], ['defense', 'Defense'],
  ['footwork', 'Footwork'], ['positioning', 'Positioning'], ['courtCoverage', 'Court Coverage'],
  ['consistency', 'Consistency'], ['accuracy', 'Accuracy'], ['shotPlacement', 'Shot Placement'],
  ['shotSelection', 'Shot Selection'], ['courtAwareness', 'Court Awareness'],
  ['communication', 'Communication'],
] as const;

export const workshopLevels = ['Novice', 'Low Intermediate', 'Intermediate', 'High Intermediate', 'Advanced'] as const;

export type WorkshopStatus = 'Active' | 'Completed';
export type WorkshopEnrollmentStatus = 'Pending' | 'Approved' | 'Declined';

export interface Workshop {
  workshopId: string;
  name: string;
  description: string;
  startDate: string;
  endDate: string;
  status: WorkshopStatus;
  createdAt: string;
}

export interface WorkshopAssessment {
  skills: Record<string, number | null>;
  generalFeedback: string;
  areasOfImprovement: string;
  level: string;
  ratedAt: string | null;
}

export function ratedSkills(skills: Record<string, number | null>) {
  return workshopSkillFields
    .filter(([key]) => typeof skills[key] === 'number')
    .map(([key, label]) => ({ key, label, value: skills[key] as number }));
}
