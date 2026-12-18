import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, Modal, FlatList, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COUNTRIES, Country, DEFAULT_COUNTRY, detectCountry, parsePhone } from './countries';
import CountryFlag from './CountryFlag';
import { useLocale } from '../../context/LocaleContext';

import { BRAND_GREEN } from '../../hooks/useThemeColors';
import { useResponsive } from '../../hooks/useResponsive';
import { useEscapeToClose } from '../../hooks/useEscapeToClose';
import { usePageGutter } from '../../hooks/usePageGutter';
import AnchoredPopover from './AnchoredPopover';
interface PhoneInputProps {
  /** The field's visible label, which a screen reader announces as the number field's name. */
  label: string;
  /** Stored phone value (dial code + national number, e.g. "+38164 123 4567"). */
  value: string;
  /** Emits the combined phone string whenever the country or number changes. */
  onChangeText: (value: string) => void;
  /** Emits the selected country's ISO code whenever it resolves or changes. */
  onChangeCountry?: (iso: string) => void;
  /** Auto-detect the user's country on mount when no value is set. Default true. */
  autoDetect?: boolean;
  isDarkMode: boolean;
  textColor: string;
  subtextColor: string;
  inputBg: string;
  inputText: string;
  borderColor: string;
  placeholderColor: string;
  cardBg: string;
}

/**
 * Combines a country dial code with the national number into the stored/sent
 * value. No space between the dial code and the number (e.g. "+38164 123 4567")
 * — any spacing the user typed inside the national part is preserved as-is.
 */
function buildPhone(country: Country, national: string): string {
  const n = national.trim();
  return n ? `${country.dialCode}${n}` : country.dialCode;
}

/**
 * Phone number input with a searchable country dial-code picker. Self-contained:
 * it owns the selected country + national number and emits the combined value
 * via `onChangeText`. On mount it seeds from `value` (parsing the dial code) or,
 * when empty, auto-detects the user's country from their current location.
 */
export default function PhoneInput({
  label,
  value,
  onChangeText,
  onChangeCountry,
  autoDetect = true,
  isDarkMode,
  textColor,
  subtextColor,
  inputBg,
  inputText,
  borderColor,
  placeholderColor,
  cardBg,
}: PhoneInputProps) {
  const { t } = useLocale();
  const parsed = parsePhone(value);
  const [country, setCountry] = useState<Country>(parsed.country ?? DEFAULT_COUNTRY);
  const [national, setNational] = useState<string>(parsed.national);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [search, setSearch] = useState('');
  const didInit = useRef(false);

  // One-time seed: report the country (from an existing value or by detecting it
  // from the user's location) and, when empty, push the dial-code prefix up too.
  useEffect(() => {
    if (didInit.current) return;
    didInit.current = true;
    if (parsed.country || parsed.national) {
      if (parsed.country) onChangeCountry?.(parsed.country.iso);
      return; // already seeded from value
    }
    if (!autoDetect) {
      onChangeText(buildPhone(DEFAULT_COUNTRY, ''));
      onChangeCountry?.(DEFAULT_COUNTRY.iso);
      return;
    }
    let cancelled = false;
    (async () => {
      const detected = await detectCountry();
      if (cancelled) return;
      setCountry(detected);
      onChangeText(buildPhone(detected, ''));
      onChangeCountry?.(detected.iso);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-sync internal state when the `value` prop changes from the outside
  // (e.g. a "prefill from my account" action, or a record loaded after mount).
  // Skips no-op updates so typing — which round-trips through the parent — never
  // fights this effect.
  useEffect(() => {
    if (!value) return;
    const current = buildPhone(country, national);
    if (value === current) return;
    const next = parsePhone(value);
    if (next.country) {
      setCountry(next.country);
      onChangeCountry?.(next.country.iso);
    }
    setNational(next.national);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const selectCountry = (next: Country) => {
    setCountry(next);
    setPickerVisible(false);
    setSearch('');
    onChangeText(buildPhone(next, national));
    onChangeCountry?.(next.iso);
  };

  const onChangeNational = (text: string) => {
    setNational(text);
    onChangeText(buildPhone(country, text));
  };

  const query = search.trim().toLowerCase();
  const filtered = query
    ? COUNTRIES.filter((c) => c.name.toLowerCase().includes(query) || c.dialCode.includes(query))
    : COUNTRIES;

  const { isWebLayout } = useResponsive();
  const gutter = usePageGutter();
  // The phone's country list is a bottom sheet the width of the screen, so it takes the page
  // gutter; the web dropdown keeps its own inset.
  const sheetPx = isWebLayout ? 'px-5' : gutter.px;
  useEscapeToClose(pickerVisible && !isWebLayout, () => setPickerVisible(false));
  // The whole field: on the web design the country list opens under it (feedback 2026-10-21).
  const fieldRef = useRef<View>(null);

  const countryList = (
    <>
      {/* Search */}
      <View className={`${sheetPx} pb-3`}>
        <View
          className={`flex-row items-center ${inputBg} rounded-xl border px-4 py-2.5 ${borderColor}`}>
          <Ionicons name="search" size={18} color={placeholderColor} style={{ marginRight: 8 }} />
          <TextInput
            accessibilityLabel={t('shared.searchCountry')}
            className={`flex-1 ${inputText}`}
            placeholder={t('shared.searchCountry')}
            // The desktop dropdown opens ready to type a country into.
            autoFocus={isWebLayout}
            placeholderTextColor={placeholderColor}
            value={search}
            onChangeText={setSearch}
            autoCorrect={false}
          />
        </View>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(c) => c.iso}
        // The dropdown has a fixed height to scroll within; the phone sheet sizes itself.
        style={isWebLayout ? { maxHeight: 300 } : undefined}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => {
          const selected = item.iso === country.iso;
          return (
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => selectCountry(item)}
              className={`flex-row items-center ${sheetPx} py-3`}>
              <CountryFlag iso={item.iso} width={30} />
              <Text className={`ml-3 flex-1 ${textColor}`}>{item.name}</Text>
              <Text className={`${subtextColor} mr-2`}>{item.dialCode}</Text>
              {selected && <Ionicons name="checkmark" size={18} color={BRAND_GREEN} />}
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          <Text className={`py-8 text-center ${subtextColor}`}>{t('common.noResults')}</Text>
        }
      />
    </>
  );

  return (
    <View>
      <View
        ref={fieldRef}
        collapsable={false}
        className={`flex-row items-center ${inputBg} rounded-xl border ${borderColor}`}>
        {/* Country selector */}
        <TouchableOpacity
          onPress={() => setPickerVisible(true)}
          className="flex-row items-center py-3 pl-4 pr-3"
          accessibilityRole="button"
          accessibilityLabel={t('shared.selectCallingCode')}>
          <CountryFlag iso={country.iso} width={26} />
          <Text className={`ml-2 font-semibold ${inputText}`}>{country.dialCode}</Text>
          <Ionicons
            name="chevron-down"
            size={16}
            color={placeholderColor}
            style={{ marginLeft: 4 }}
          />
        </TouchableOpacity>

        <View className={`my-2 self-stretch border-l ${borderColor}`} />

        {/* National number */}
        <TextInput
          accessibilityLabel={label}
          className={`flex-1 px-3 py-3 ${inputText}`}
          placeholder="64 123 4567"
          placeholderTextColor={placeholderColor}
          keyboardType="phone-pad"
          value={national}
          onChangeText={onChangeNational}
        />
      </View>

      {isWebLayout ? (
        <AnchoredPopover
          visible={pickerVisible}
          onClose={() => setPickerVisible(false)}
          anchor={fieldRef}
          minWidth={320}
          maxHeight={380}
          scroll={false}>
          <View className="pt-3">{countryList}</View>
        </AnchoredPopover>
      ) : (
        <Modal
          visible={pickerVisible}
          animationType="slide"
          transparent
          onRequestClose={() => setPickerVisible(false)}>
          {/* A bottom sheet on a phone. The web design opens the list under the field instead (above):
            pinned to the bottom of a monitor it was a phone artefact, and even as a centred dialog
            it covered the form to choose one value. */}
          <Pressable
            accessible={false}
            focusable={false}
            tabIndex={-1}
            className="flex-1 justify-end"
            style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
            onPress={() => setPickerVisible(false)}>
            <Pressable
              accessible={false}
              focusable={false}
              tabIndex={-1}
              className={`${cardBg} rounded-t-3xl`}
              style={{ maxHeight: '80%' }}
              onPress={(e) => e.stopPropagation()}>
              {/* Header */}
              <View className={`flex-row items-center justify-between ${sheetPx} pb-3 pt-5`}>
                <Text className={`text-lg font-bold ${textColor}`}>
                  {t('shared.selectCountry')}
                </Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={t('common.close')}
                  onPress={() => setPickerVisible(false)}>
                  <Ionicons name="close" size={24} color={placeholderColor} />
                </TouchableOpacity>
              </View>

              {countryList}
            </Pressable>
          </Pressable>
        </Modal>
      )}
    </View>
  );
}
