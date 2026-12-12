import React, { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import ResponsiveModal from '../../../components/shared/ResponsiveModal';
import Button from '../../../components/shared/Button';
import { useLocale } from '../../../context/LocaleContext';
import { useThemeColors } from '../../../hooks/useThemeColors';
import { FORUM_REPLY_MAX, type ForumReplyDto } from '../../../services/forum';
import { validateReply } from '../forumTopicForm';

type Props = {
  reply: ForumReplyDto | null;
  onClose: () => void;
  /** Resolves true once saved (the dialog then closes). The caller shows any refusal. */
  onSave: (reply: ForumReplyDto, body: string) => Promise<boolean>;
  /** The server's word on the text (the content filter). */
  error?: string;
};

/** Edits the author's own reply (forum.md §6.3). */
export default function EditReplyDialog({ reply, onClose, onSave, error }: Props) {
  const { t } = useLocale();
  const { textColor, inputBg, inputText, borderColor, placeholderColor } = useThemeColors();
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [attempted, setAttempted] = useState(false);

  useEffect(() => {
    setBody(reply?.body ?? '');
    setAttempted(false);
  }, [reply?.id, reply?.body]);

  const invalid = validateReply(body);
  const shown = attempted && invalid ? t(invalid) : error;

  const save = async () => {
    setAttempted(true);
    if (!reply || invalid) return;
    setSaving(true);
    try {
      if (await onSave(reply, body)) onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveModal
      visible={!!reply}
      onClose={onClose}
      dialogWidth={520}
      mobilePresentation="centered">
      <View style={{ padding: 20 }}>
        <Text className={`mb-3 text-lg font-bold ${textColor}`}>{t('forum.editReply')}</Text>
        <TextInput
          accessibilityLabel={t('forum.editReply')}
          value={body}
          onChangeText={setBody}
          multiline
          maxLength={FORUM_REPLY_MAX}
          placeholderTextColor={placeholderColor}
          className={`rounded-2xl border px-4 py-3 text-base ${inputBg} ${inputText} ${
            shown ? 'border-red-500' : borderColor
          }`}
          style={{ minHeight: 120, textAlignVertical: 'top' }}
        />
        {shown ? (
          <Text style={{ marginTop: 4, fontSize: 12, color: '#EF4444' }}>{shown}</Text>
        ) : null}
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
          <Button text={t('common.cancel')} variant="outline" onPress={onClose} />
          <Button text={t('forum.save')} onPress={save} disabled={saving} />
        </View>
      </View>
    </ResponsiveModal>
  );
}
