import React, { useCallback } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import ListState from '../../../components/shared/ListState';
import LoadMoreFooter, { isNearBottom } from '../../../components/shared/LoadMoreFooter';
import MemberLine from '../../../components/community/MemberLine';
import { useAuth } from '../../../context/AuthContext';
import { useLocale } from '../../../context/LocaleContext';
import { useToast } from '../../../context/ToastContext';
import { useAppNavigation } from '../../../hooks/useAppNavigation';
import { usePagedList } from '../../../hooks/usePagedList';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { useThemeColors } from '../../../hooks/useThemeColors';
import { formatShortDate } from '../../../i18n/dates';
import { showAlert } from '../../../services/alert';
import { getErrorMessage } from '../../../services/http';
import { getBlockedUsersPage, unblockUser, type UserBlockDto } from '../../../services/user-blocks';

/**
 * Blocked members (`/settings/blocked-users`, backend `docs/community/forum.md` §6.3): who the
 * member blocked, newest first, and Unblock after a confirmation.
 */
export default function BlockedUsersScreen() {
  const { leaveTo } = useAppNavigation();
  const { currentUser } = useAuth();
  const { t } = useLocale();
  const { showSuccess, showError } = useToast();
  const gutter = usePageGutter();
  const { hex, borderColor } = useThemeColors();
  const userId = currentUser?.id ?? 0;

  // The viewer's id keys the list, so another account never sees the last one's blocks.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const fetchPage = useCallback((page: number) => getBlockedUsersPage(page), [userId]);
  const list = usePagedList<UserBlockDto>(fetchPage, {
    resource: 'user-blocks',
    errorFallback: t('community.blockedLoadFailed'),
  });

  const unblock = (block: UserBlockDto) => {
    const name = block.blockedUser?.displayName?.trim() || t('community.member');
    showAlert(t('community.unblockTitle', { name }), t('community.unblockMessage'), [
      { text: t('community.cancel'), style: 'cancel' },
      {
        text: t('community.unblock'),
        onPress: async () => {
          try {
            await unblockUser(block.id);
            list.setItems((rows) => rows.filter((r) => r.id !== block.id));
            showSuccess(t('community.unblocked'));
          } catch (e) {
            showError(getErrorMessage(e, t('community.unblockFailed')));
          }
        },
      },
    ]);
  };

  return (
    <ScreenLayout
      narrow
      headerVariant="standard"
      showBackButton
      onBackPress={() => leaveTo('Settings')}
      headerTitle={t('community.blockedTitle')}>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: gutter.value,
          paddingTop: 16,
          paddingBottom: 32,
        }}
        scrollEventThrottle={16}
        onScroll={(e) => (isNearBottom(e) ? list.loadMore() : undefined)}>
        <ListState
          isLoading={list.isLoading}
          error={list.error}
          isEmpty={list.items.length === 0}
          emptyIcon="ban-outline"
          emptyMessage={t('community.blockedEmpty')}
          emptyHint={t('community.blockedEmptyHint')}>
          <View style={{ backgroundColor: hex.card, borderRadius: 16 }}>
            {list.items.map((block, i) => {
              const on = new Date(block.createdAt);
              return (
                <View
                  key={block.id}
                  className={i > 0 ? `border-t ${borderColor}` : undefined}
                  style={{ flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <MemberLine
                      member={block.blockedUser}
                      caption={
                        Number.isNaN(on.getTime())
                          ? undefined
                          : t('community.blockedOn', { date: formatShortDate(on) })
                      }
                    />
                  </View>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={`${t('community.unblock')}: ${block.blockedUser?.displayName ?? t('community.deletedMember')}`}
                    onPress={() => unblock(block)}
                    className={borderColor}
                    style={{
                      minHeight: 40,
                      paddingHorizontal: 14,
                      justifyContent: 'center',
                      borderRadius: 10,
                      borderWidth: 1,
                    }}>
                    <Text style={{ color: hex.text, fontWeight: '600', fontSize: 13 }}>
                      {t('community.unblock')}
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
          <LoadMoreFooter
            loaded={list.items.length}
            total={list.totalItems}
            hasMore={list.hasMore}
            isLoadingMore={list.isLoadingMore}
            onLoadMore={list.loadMore}
          />
        </ListState>
      </ScrollView>
    </ScreenLayout>
  );
}
