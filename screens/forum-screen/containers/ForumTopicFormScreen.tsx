import React, { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import FormCard from '../../../components/shared/FormCard';
import FormIssues from '../../../components/shared/FormIssues';
import { ChoiceChips } from '../../../components/shared/ChoiceChips';
import { LoadingState, MessageState } from '../../../components/shared/ListState';
import { useAuth } from '../../../context/AuthContext';
import { useLocale } from '../../../context/LocaleContext';
import { useToast } from '../../../context/ToastContext';
import { useAppNavigation } from '../../../hooks/useAppNavigation';
import { useCommunityGuidelinesGate } from '../../../hooks/useCommunityGuidelinesGate';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { useResource } from '../../../hooks/useResource';
import { ON_BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { linkTo } from '../../../navigation/links';
import { ApiError, getErrorMessage } from '../../../services/http';
import {
  FORUM_BODY_MAX,
  FORUM_CATEGORIES,
  FORUM_TITLE_MAX,
  createForumTopic,
  getForumTopic,
  updateForumTopic,
  type ForumTopicDto,
} from '../../../services/forum';
import { needsGuidelines, serverFieldErrors } from '../../adoption-screen/adoptionErrors';
import TopicPhotosField from '../components/TopicPhotosField';
import {
  counterFrom,
  showsAdoptionHint,
  toTopicDraft,
  topicChanged,
  topicFormValues,
  validateTopic,
  type TopicField,
  type TopicFormValues,
} from '../forumTopicForm';

/**
 * A new topic, or an edit of one (backend `docs/community/forum.md` §6.3, FE-F1). One container for
 * `CreateForumTopic` (`community/forum/new`, optional `category`) and `EditForumTopic`
 * (`community/forum/:topicId/edit`, the topic as a head start kept out of the URL). Signed in
 * only. Photos upload at submit. A post the filter holds comes back hidden: the member is told it
 * appears once a moderator has looked.
 */
export default function ForumTopicFormScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { leaveTo } = useAppNavigation();
  const { isProviderProfile } = useAuth();
  const { t } = useLocale();
  const rawId = route.params?.topicId;
  const topicId = rawId != null ? Number(rawId) : null;
  const isEdit = topicId != null && Number.isFinite(topicId);
  const headStart: ForumTopicDto | undefined = route.params?.topic;
  const rawCategory = route.params?.category;
  const startCategory =
    rawCategory == null || Number.isNaN(Number(rawCategory)) ? null : Number(rawCategory);

  // The form seeds itself once, so an edit waits for the stored topic (or its head start).
  const stored = useResource<ForumTopicDto>(
    ['forum-topics', topicId, 'edit'],
    () => getForumTopic(topicId!),
    {
      enabled: isEdit && !headStart,
      revalidate: false,
      errorFallback: t('forum.topicLoadFailed'),
    }
  );
  const editing = headStart ?? stored.data;
  const back = () => (isEdit ? leaveTo('ForumTopic', { topicId }) : leaveTo('Forum'));

  let body: React.ReactNode = null;
  if (isProviderProfile) {
    body = <MessageState icon="person-outline" message={t('forum.businessCantPost')} />;
  } else if (isEdit && !editing) {
    body = stored.error ? (
      <MessageState
        icon="alert-circle-outline"
        tone="error"
        message={stored.error}
        action={{ label: t('forum.refresh'), onPress: stored.refresh }}
      />
    ) : (
      <LoadingState />
    );
  } else if (editing && !editing.isMine) {
    body = <MessageState icon="lock-closed-outline" message={t('forum.notYours')} />;
  } else if (editing && !editing.canEdit) {
    body = <MessageState icon="lock-closed-outline" message={t('forum.cantEditNow')} />;
  }

  return (
    <ScreenLayout
      narrow
      headerVariant="standard"
      showBackButton
      onBackPress={back}
      headerTitle={isEdit ? t('forum.formEditTitle') : t('forum.formNewTitle')}>
      {body ?? (
        <TopicForm
          key={editing?.id ?? 'new'}
          original={editing}
          startCategory={startCategory}
          onSaved={(saved) =>
            isEdit
              ? leaveTo('ForumTopic', { topicId })
              : navigation.replace('ForumTopic', { topicId: saved.id })
          }
        />
      )}
    </ScreenLayout>
  );
}

type FormProps = {
  original?: ForumTopicDto;
  startCategory: number | null;
  onSaved: (saved: ForumTopicDto) => void;
};

function TopicForm({ original, startCategory, onSaved }: FormProps) {
  const navigation = useNavigation<any>();
  const { t, tEnum } = useLocale();
  const { showError, showSuccess, showInfo } = useToast();
  const { hex, inputBg, inputText, borderColor, placeholderColor } = useThemeColors();
  const gutter = usePageGutter();
  const scrollRef = useRef<ScrollView>(null);
  const initial = useMemo(
    () => topicFormValues(original, startCategory),
    [original, startCategory]
  );
  const [values, setValues] = useState<TopicFormValues>(initial);
  const [attempted, setAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // The server's word on a field (the content filter), until the field changes.
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const gate = useCommunityGuidelinesGate();
  const set = <K extends keyof TopicFormValues>(key: K, value: TopicFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setServerErrors((e) => (e[key] ? { ...e, [key]: '' } : e));
  };

  const allErrors = validateTopic(values);
  const errors = attempted ? allErrors : {};
  const err = (field: TopicField) =>
    errors[field] ? t(errors[field]!) : serverErrors[field] || undefined;
  const unchanged = !!original && !topicChanged(values, original);

  const save = async () => {
    setAttempted(true);
    if (Object.keys(allErrors).length > 0) {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    // The Community guidelines, before a member's first post.
    if (!(await gate.ensureAccepted())) return;
    setSubmitting(true);
    try {
      const draft = toTopicDraft(values, original);
      const saved = original
        ? await updateForumTopic(original.id, draft)
        : await createForumTopic(draft);
      if (saved.isHidden) showInfo(t('forum.pendingReviewToast'));
      else showSuccess(original ? t('forum.savedToast') : t('forum.postedToast'));
      onSaved(saved);
    } catch (error) {
      if (error instanceof ApiError && error.status === 413) showError(t('forum.photosTooLarge'));
      else showError(getErrorMessage(error, t('forum.saveFailed')));
      setServerErrors(serverFieldErrors(error));
      if (needsGuidelines(error)) void gate.reopen();
    } finally {
      setSubmitting(false);
    }
  };

  const text = (
    key: 'title' | 'body',
    label: string,
    opts: { max: number; multiline?: boolean; placeholder: string }
  ) => {
    const error = err(key);
    return (
      <View style={{ marginBottom: 16 }}>
        <Text style={{ fontSize: 14, fontWeight: '600', color: hex.text, marginBottom: 8 }}>
          {label}
          <Text style={{ color: '#EF4444' }}> *</Text>
        </Text>
        <TextInput
          accessibilityLabel={label}
          value={values[key]}
          onChangeText={(v) => set(key, v)}
          maxLength={opts.max}
          placeholder={opts.placeholder}
          placeholderTextColor={placeholderColor}
          multiline={opts.multiline}
          numberOfLines={opts.multiline ? 8 : undefined}
          textAlignVertical={opts.multiline ? 'top' : undefined}
          style={opts.multiline ? { minHeight: 180 } : undefined}
          className={`${inputBg} rounded-xl border px-4 py-3 ${inputText} ${error ? 'border-red-500' : borderColor}`}
        />
        {values[key].length >= counterFrom(opts.max) ? (
          <Text style={{ alignSelf: 'flex-end', fontSize: 11, color: hex.subtext, marginTop: 2 }}>
            {t('forum.charsLeft', { n: opts.max - values[key].length })}
          </Text>
        ) : null}
        {error ? (
          <Text className="mt-1 text-xs text-red-500" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
      </View>
    );
  };

  const issues = (Object.keys(errors) as TopicField[]).map((field) => ({
    message: t(errors[field]!),
  }));

  return (
    <ScrollView
      ref={scrollRef}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        paddingHorizontal: gutter.value,
        paddingTop: 16,
        paddingBottom: 32,
      }}>
      <FormCard>
        <View style={{ marginBottom: 16 }}>
          <ChoiceChips<number>
            label={t('forum.category')}
            required
            value={values.category}
            onChange={(c) => set('category', c)}
            options={FORUM_CATEGORIES.map((c) => ({ value: c, label: tEnum('forumCategory', c) }))}
            error={err('category')}
          />
        </View>
        {showsAdoptionHint(values.category) ? (
          <View className="mb-4 rounded-xl p-3" style={{ backgroundColor: hex.inputBg }}>
            <Text style={{ fontSize: 13, color: hex.text }}>{t('forum.adoptionHint')}</Text>
            <Text
              accessibilityRole="link"
              {...linkTo(navigation, 'CreateAdoptionListing')}
              style={{ color: hex.link, fontWeight: '600', fontSize: 13, marginTop: 4 }}>
              {t('forum.adoptionHintLink')}
            </Text>
          </View>
        ) : null}
        {text('title', t('forum.titleLabel'), {
          max: FORUM_TITLE_MAX,
          placeholder: t('forum.titlePlaceholder'),
        })}
        {text('body', t('forum.body'), {
          max: FORUM_BODY_MAX,
          multiline: true,
          placeholder: t('forum.bodyPlaceholder'),
        })}
        <TopicPhotosField
          photos={values.photos}
          onChange={(photos) => set('photos', photos)}
          onTooBig={() => showError(t('forum.photoTooBig'))}
          disabled={submitting}
        />
        <FormIssues compact issues={issues} className="mb-3 mt-2" />
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: submitting || unchanged }}
          disabled={submitting || unchanged}
          onPress={save}
          style={{ opacity: submitting || unchanged ? 0.6 : 1 }}
          className="mt-2 items-center rounded-2xl bg-brand-500 py-4">
          {submitting ? (
            <ActivityIndicator color={ON_BRAND_GREEN} />
          ) : (
            <Text className="text-lg font-bold text-brand-900">
              {original ? t('forum.saveChanges') : t('forum.post')}
            </Text>
          )}
        </Pressable>
      </FormCard>
      {gate.modal}
    </ScrollView>
  );
}
