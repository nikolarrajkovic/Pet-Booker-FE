import React from 'react';
import { Text, View } from 'react-native';
import type { BadgeTone } from '../adoptionFormat';

const TONES: Record<BadgeTone, { bg: string; fg: string }> = {
  amber: { bg: '#FEF3C7', fg: '#92400E' },
  blue: { bg: '#DBEAFE', fg: '#1E40AF' },
  brand: { bg: '#D1FAE5', fg: '#047857' },
  grey: { bg: '#F3F4F6', fg: '#374151' },
  green: { bg: '#D1FAE5', fg: '#047857' },
  red: { bg: '#FEE2E2', fg: '#B91C1C' },
};

/** A small status pill (Reserved, Adopted, Requested, "Ready from …"): words, never colour alone. */
export default function BadgePill({ tone, label }: { tone: BadgeTone; label: string }) {
  const { bg, fg } = TONES[tone];
  return (
    <View
      style={{ backgroundColor: bg, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
      <Text style={{ color: fg, fontSize: 12, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}
