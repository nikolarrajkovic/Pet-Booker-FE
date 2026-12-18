import React, { ReactNode } from 'react';
import { Text } from 'react-native';
import { useThemeColors } from '../../hooks/useThemeColors';

type SectionTitleProps = {
  children: ReactNode;
  /** Extra classes — spacing beside an icon, a different size. */
  className?: string;
};

/**
 * The title of a section within a page, and so its `h2`: the page title (`PageHeader` on the web
 * design, `AppHeader` on a phone) is the `h1`. A screen reader moves through a page by its
 * headings; with every title drawn as plain text there was nothing to move by (review 2026-12-16,
 * T22). `role="heading"` with `aria-level` renders an `<h2>` on the web and a header on a phone.
 */
export default function SectionTitle({ children, className = '' }: SectionTitleProps) {
  const { textColor } = useThemeColors();
  return (
    <Text
      role="heading"
      aria-level={2}
      className={`text-base font-semibold ${textColor} ${className}`}>
      {children}
    </Text>
  );
}
