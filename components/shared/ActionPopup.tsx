import React, { useEffect, useState } from 'react';
import { Modal, View, Text, TouchableOpacity, TouchableWithoutFeedback } from 'react-native';
import { useThemeColors } from '../../hooks/useThemeColors';
import { useEscapeToClose } from '../../hooks/useEscapeToClose';

export type ActionPopupMode = 'confirmation' | 'warning' | 'error';

interface ActionPopupProps {
  visible: boolean;
  mode: ActionPopupMode;
  text: string;
  buttonText: string;
  onConfirm: () => void;
  onCancel: () => void;
}

const actionButtonColor: Record<ActionPopupMode, string> = {
  confirmation: 'bg-brand-500',
  warning: 'bg-orange-500',
  error: 'bg-red-500',
};

const actionTextColor: Record<ActionPopupMode, string> = {
  // Dark green on the brand green: white was 2.2:1 (review 2026-12-16, T22).
  confirmation: 'text-brand-900',
  warning: 'text-white',
  error: 'text-white',
};

export default function ActionPopup({
  visible,
  mode,
  text,
  buttonText,
  onConfirm,
  onCancel,
}: ActionPopupProps) {
  const { isDarkMode, cardBg, textColor } = useThemeColors();

  // Freeze displayed content while the modal is fading out so text/buttons
  // don't change mid-animation when the parent clears its state on cancel.
  const [frozenText, setFrozenText] = useState(text);
  const [frozenButtonText, setFrozenButtonText] = useState(buttonText);
  const [frozenMode, setFrozenMode] = useState(mode);

  useEffect(() => {
    if (visible) {
      setFrozenText(text);
      setFrozenButtonText(buttonText);
      setFrozenMode(mode);
    }
  }, [visible, text, buttonText, mode]);

  const overlayBg = isDarkMode ? 'bg-black/70' : 'bg-black/50';
  const cancelBg = isDarkMode ? 'bg-[#243447]' : 'bg-gray-100';
  const cancelText = isDarkMode ? 'text-gray-300' : 'text-gray-700';

  useEscapeToClose(visible, onCancel);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent>
      <TouchableWithoutFeedback accessible={false} focusable={false} onPress={onCancel}>
        <View className={`flex-1 items-center justify-center ${overlayBg}`}>
          <TouchableWithoutFeedback>
            <View className={`${cardBg} mx-8 w-80 rounded-2xl p-6`}>
              <Text className={`text-base ${textColor} mb-6 text-center leading-6`}>
                {frozenText}
              </Text>

              <View className="flex-row gap-3">
                <TouchableOpacity
                  accessible={false}
                  focusable={false}
                  onPress={onCancel}
                  className={`flex-1 items-center justify-center rounded-xl py-3 ${cancelBg}`}
                  activeOpacity={0.7}>
                  <Text className={`text-sm font-semibold ${cancelText}`}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={onConfirm}
                  className={`flex-1 items-center justify-center rounded-xl py-3 ${actionButtonColor[frozenMode]}`}
                  activeOpacity={0.7}>
                  <Text className={`text-sm font-semibold ${actionTextColor[frozenMode]}`}>
                    {frozenButtonText}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}
