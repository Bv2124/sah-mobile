import { useRouter } from "expo-router";
import { useCallback } from "react";
import { RefreshControl, SectionList, View } from "react-native";
import { errorMessage } from "@/api/errors";
import { OfflineNotice } from "@/components/OfflineNotice";
import { ServiceCard } from "@/components/service/ServiceCard";
import { groupByDay } from "@/components/service/viewHelpers";
import { EmptyState, ErrorState, Loading, Screen, SkeletonList, Text } from "@/components/ui";
import { colors, spacing } from "@/constants/theme";
import { useMeta } from "@/hooks/useMeta";
import { useSyncLabels } from "@/hooks/useOffline";
import { useTodayServices } from "@/hooks/useServices";

const Separator = () => <View style={{ height: spacing.md }} />;

/** The "Today" tab for technicians and trainees: services from now to the end of the next 7 days, one heading per day. */
export function TodayView({ basePath }: { basePath: "/technician" | "/trainee" }) {
  const router = useRouter();
  const services = useTodayServices();
  const { data: meta } = useMeta(); // loaded once here; every card gets its labels from it
  const syncLabel = useSyncLabels();
  const open = useCallback((id: string) => router.push(`${basePath}/service/${id}`), [router, basePath]);
  const sections = groupByDay(services.items);

  return (
    <Screen scroll={false} edges={["left", "right"]}>
      {services.isPending ? (
        <SkeletonList label="Loading your services…" />
      ) : services.isError && services.data === undefined ? (
        <ErrorState message={errorMessage(services.error)} onRetry={() => void services.refetch()} />
      ) : (
        <>
        <OfflineNotice savedAt={services.savedAt} />
        {services.isError ? <Text variant="error">{errorMessage(services.error) + " Pull down to try again."}</Text> : null}
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <ServiceCard variant="work" service={item} meta={meta} syncLabel={syncLabel(item.id)} onOpen={open} />}
          renderSectionHeader={({ section }) => (
            <Text variant="title" accessibilityRole="header" style={{ paddingTop: spacing.md, paddingBottom: spacing.sm }}>
              {section.title}
            </Text>
          )}
          stickySectionHeadersEnabled={false}
          ItemSeparatorComponent={Separator}
          contentContainerStyle={{ flexGrow: 1, paddingBottom: spacing.xl }}
          refreshControl={
            <RefreshControl
              refreshing={services.isRefetching && !services.isFetchingNextPage}
              onRefresh={() => void services.refetch()}
              tintColor={colors.teal}
              colors={[colors.teal]}
            />
          }
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (services.hasNextPage && !services.isFetchingNextPage) void services.fetchNextPage();
          }}
          ListEmptyComponent={
            <EmptyState
              art="armchair"
              title="Nothing scheduled for the next 7 days"
              message="When a coordinator assigns you a service, it appears here."
            />
          }
          ListFooterComponent={services.isFetchingNextPage ? <Loading label="Loading more…" /> : undefined}
        />
        </>
      )}
    </Screen>
  );
}
