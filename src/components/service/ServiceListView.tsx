import { useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { errorMessage } from "@/api/errors";
import type { ServiceScope } from "@/api/services";
import { OfflineNotice } from "@/components/OfflineNotice";
import { ServiceCard } from "@/components/service/ServiceCard";
import { EmptyState, ErrorState, Loading, Screen, SkeletonList, SegmentedControl, Text } from "@/components/ui";
import { colors, spacing } from "@/constants/theme";
import { useMeta } from "@/hooks/useMeta";
import { useSyncLabels } from "@/hooks/useOffline";
import { useServices } from "@/hooks/useServices";

const SCOPES: { value: ServiceScope; label: string }[] = [
  { value: "upcoming", label: "Upcoming" },
  { value: "past", label: "Past" },
];

const Separator = () => <View style={{ height: spacing.md }} />;

/** The "Services" tab for technicians and trainees: my upcoming and past services. */
export function ServiceListView({ basePath }: { basePath: "/technician" | "/trainee" }) {
  const router = useRouter();
  const [scope, setScope] = useState<ServiceScope>("upcoming");
  const services = useServices(scope);
  const { data: meta } = useMeta(); // loaded once here; every card gets its labels from it
  const syncLabel = useSyncLabels();
  const open = useCallback((id: string) => router.push(`${basePath}/service/${id}`), [router, basePath]);

  return (
    <Screen scroll={false} edges={["left", "right"]}>
      <SegmentedControl options={SCOPES} value={scope} onChange={setScope} />
      {services.isPending ? (
        <SkeletonList label="Loading your services…" />
      ) : services.isError && services.data === undefined ? (
        <ErrorState message={errorMessage(services.error)} onRetry={() => void services.refetch()} />
      ) : (
        <>
        <OfflineNotice savedAt={services.savedAt} />
        {services.isError ? <Text variant="error">{errorMessage(services.error) + " Pull down to try again."}</Text> : null}
        <FlatList
          data={services.items}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <ServiceCard variant="work" service={item} meta={meta} syncLabel={syncLabel(item.id)} onOpen={open} />}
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
            scope === "upcoming" ? (
              <EmptyState
                art="armchair"
                title="No upcoming services"
                message="When a coordinator assigns you a service, it appears here."
              />
            ) : (
              <EmptyState art="hourglass" title="No past services yet" message="Completed and cancelled services appear here." />
            )
          }
          ListFooterComponent={services.isFetchingNextPage ? <Loading label="Loading more…" /> : undefined}
        />
        </>
      )}
    </Screen>
  );
}
