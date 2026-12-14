import React from 'react';
import { Text, View } from 'react-native';
import { useLocale } from '../../../context/LocaleContext';
import { useThemeColors } from '../../../hooks/useThemeColors';
import type { TranslationKey } from '../../../i18n';
import type { AdoptionRequestDto } from '../../../services/adoption-requests';

/**
 * A request's questionnaire as a labelled list (backend `docs/community/adoption-frontend.md`
 * §6.3.6): the requester's city and home, the yes/no answers, experience and hours alone, the
 * confirmations, and for the lister how many animals the requester adopted here in the last year.
 * An offer of a temporary home starts with for how long the requester can take the animal (FE-FO2).
 * Free text is shown as written. The caller renders it only while the answers are readable.
 */
export default function RequestAnswers({ request }: { request: AdoptionRequestDto }) {
  const { t, tEnum, tPlural } = useLocale();
  const { textColor, subtextColor, borderColor } = useThemeColors();
  const yesNo = (value: boolean | null) =>
    value == null ? null : value ? t('adoption.triYes') : t('adoption.triNo');

  const rows: { label: TranslationKey; value: string | null }[] = [
    {
      label: 'adoption.answerFosterWeeks',
      value:
        request.fosterWeeksOffered == null
          ? null
          : tPlural(request.fosterWeeksOffered, {
              one: 'adoption.fosterAboutWeeksOne',
              few: 'adoption.fosterAboutWeeksFew',
              many: 'adoption.fosterAboutWeeks',
            }),
    },
    { label: 'adoption.answerCity', value: request.city },
    {
      label: 'adoption.housingType',
      value:
        request.housingType == null ? null : tEnum('adoptionHousingType', request.housingType, ''),
    },
    {
      label: 'adoption.yardType',
      value: request.yardType == null ? null : tEnum('adoptionYardType', request.yardType, ''),
    },
    { label: 'adoption.answerRenting', value: yesNo(request.isRenting) },
    {
      label: 'adoption.answerLandlord',
      value: request.isRenting ? yesNo(request.landlordAllowsPets) : null,
    },
    { label: 'adoption.answerChildren', value: yesNo(request.hasChildren) },
    { label: 'adoption.answerOtherPets', value: yesNo(request.hasOtherPets) },
    {
      label: 'adoption.otherPetsDetailsLabel',
      value: request.hasOtherPets ? request.otherPetsDetails : null,
    },
    { label: 'adoption.experience', value: request.experience },
    {
      label: 'adoption.hoursAlone',
      value:
        request.hoursAlonePerDay == null
          ? null
          : t('adoption.hoursAloneValue', { n: request.hoursAlonePerDay }),
    },
  ];
  const confirmations = [
    request.confirmsAdult ? t('adoption.adultConfirmed') : null,
    request.acceptsAgreement
      ? request.agreementVersion
        ? `${t('adoption.agreementWilling')} (${t('adoption.agreementWillingVersion', {
            version: request.agreementVersion,
          })})`
        : t('adoption.agreementWilling')
      : null,
  ].filter((line): line is string => !!line);

  const adoptions = request.requesterAdoptionsLastYear;
  const adoptionsLine =
    !request.isForMyListing || adoptions == null
      ? null
      : adoptions === 0
        ? t('adoption.noAdoptionsLastYear')
        : tPlural(adoptions, {
            one: 'adoption.adoptionsLastYearOne',
            few: 'adoption.adoptionsLastYearFew',
            many: 'adoption.adoptionsLastYear',
          });

  return (
    <View testID="adoption-request-answers">
      {rows
        .filter((row) => row.value != null && row.value !== '')
        .map((row) => (
          <View key={row.label} className={`border-b py-2 ${borderColor}`}>
            <Text className={`text-xs font-semibold uppercase ${subtextColor}`}>
              {t(row.label)}
            </Text>
            <Text selectable className={`mt-0.5 text-sm ${textColor}`}>
              {row.value}
            </Text>
          </View>
        ))}
      {confirmations.map((line) => (
        <Text key={line} className={`mt-2 text-sm ${textColor}`}>
          ✓ {line}
        </Text>
      ))}
      {adoptionsLine ? (
        <Text className={`mt-3 text-sm ${subtextColor}`}>{adoptionsLine}</Text>
      ) : null}
    </View>
  );
}
