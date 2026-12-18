import React, { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocale } from '../../../context/LocaleContext';
import { BRAND_GREEN, ON_BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { FORUM_REPLY_MAX, FORUM_REPLY_MIN } from '../../../services/forum';
import { counterFrom } from '../forumTopicForm';

type Props = {
  /** Resolves true once the reply is posted (the field then empties). */
  onSend: (body: string) => Promise<boolean>;
  /** The server's word on the text (the content filter), until the text changes. */
  error?: string;
  onChangeText?: () => void;
};

/**
 * The reply field and its 40px Send (forum.md §6.3): one row even at 360px, a counter in the last
 * tenth of the 5,000 characters. Docked in the footer on the phone, in the flow under the replies
 * on the web (B24); the screen decides where.
 */
export default function ReplyComposer({ onSend, error, onChangeText }: Props) {
  const { t } = useLocale();
  const { hex, inputBg, inputText, borderColor, placeholderColor } = useThemeColors();
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const length = body.trim().length;
  const canSend = !sending && length >= FORUM_REPLY_MIN && length <= FORUM_REPLY_MAX;

  const send = async () => {
    if (!canSend) return;
    setSending(true);
    try {
      if (await onSend(body)) setBody('');
    } finally {
      setSending(false);
    }
  };

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
        <TextInput
          accessibilityLabel={t('forum.replyPlaceholder')}
          value={body}
          onChangeText={(v) => {
            setBody(v);
            onChangeText?.();
          }}
          placeholder={t('forum.replyPlaceholder')}
          placeholderTextColor={placeholderColor}
          multiline
          maxLength={FORUM_REPLY_MAX}
          editable={!sending}
          className={`flex-1 rounded-2xl border px-4 py-2.5 text-base ${inputBg} ${inputText} ${
            error ? 'border-red-500' : borderColor
          }`}
          style={{ maxHeight: 140, minHeight: 44 }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('forum.send')}
          accessibilityState={{ disabled: !canSend }}
          disabled={!canSend}
          onPress={send}
          style={({ hovered }: any) => ({
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: canSend ? BRAND_GREEN : hex.inputBg,
            opacity: hovered && canSend ? 0.85 : 1,
          })}>
          {sending ? (
            <ActivityIndicator color={ON_BRAND_GREEN} />
          ) : (
            <Ionicons name="send" size={18} color={canSend ? ON_BRAND_GREEN : hex.subtext} />
          )}
        </Pressable>
      </View>
      {error ? <Text style={{ marginTop: 4, fontSize: 12, color: '#EF4444' }}>{error}</Text> : null}
      {body.length >= counterFrom(FORUM_REPLY_MAX) ? (
        <Text style={{ marginTop: 4, fontSize: 12, color: hex.subtext }}>
          {t('forum.charsLeft', { n: FORUM_REPLY_MAX - body.length })}
        </Text>
      ) : null}
    </View>
  );
}
