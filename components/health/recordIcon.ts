import type { Ionicons } from '@expo/vector-icons';
import { PetHealthRecordType } from '../../services/pet-health-records';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

const ICONS: Record<number, IoniconName> = {
  [PetHealthRecordType.VetVisit]: 'medkit-outline',
  [PetHealthRecordType.Vaccination]: 'shield-checkmark-outline',
  [PetHealthRecordType.Deworming]: 'bug-outline',
  [PetHealthRecordType.FleaTick]: 'water-outline',
  [PetHealthRecordType.Medication]: 'medical-outline',
  [PetHealthRecordType.Surgery]: 'cut-outline',
  [PetHealthRecordType.LabResult]: 'flask-outline',
  [PetHealthRecordType.Allergy]: 'alert-circle-outline',
  [PetHealthRecordType.ChronicCondition]: 'pulse-outline',
  [PetHealthRecordType.Weight]: 'barbell-outline',
  [PetHealthRecordType.Other]: 'document-text-outline',
};

/** The icon for a kind of health record. */
export function recordIcon(type: number): IoniconName {
  return ICONS[type] ?? 'document-text-outline';
}
