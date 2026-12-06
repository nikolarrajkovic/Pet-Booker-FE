import React from 'react';
import { ChoiceChips } from '../../../components/shared/ChoiceChips';
import { useLocale } from '../../../context/LocaleContext';
import type { TranslationKey } from '../../../i18n';

type Props = {
  label: string;
  value: boolean | null;
  onChange: (value: boolean | null) => void;
  /** What "neither" means here: "Not tested" (temperament) or "Unknown" (health). */
  unknownKey: TranslationKey;
  disabled?: boolean;
};

/** Yes / No / Not tested (or Unknown), as one row of choice chips. */
export default function TriStateChips({ label, value, onChange, unknownKey, disabled }: Props) {
  const { t } = useLocale();
  const asKey = value === true ? 'yes' : value === false ? 'no' : 'unknown';
  return (
    <ChoiceChips
      label={label}
      disabled={disabled}
      options={[
        { value: 'yes', label: t('adoption.triYes') },
        { value: 'no', label: t('adoption.triNo') },
        { value: 'unknown', label: t(unknownKey) },
      ]}
      value={asKey}
      onChange={(next) => onChange(next === 'yes' ? true : next === 'no' ? false : null)}
    />
  );
}
