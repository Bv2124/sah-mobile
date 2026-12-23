import { useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { errorMessage } from "@/api/errors";
import type { ServiceScope } from "@/api/services";
import { OfflineNotice } from "@/components/OfflineNotice";
import { ServiceCard } from "@/components/service/ServiceCard";
import { traineeServiceRows, type TraineeRow } from "@/components/service/viewHelpers";
import { ErrorState, Loading, Screen, SkeletonList, SegmentedControl, Text } from "@/components/ui";
import { colors, spacing } from "@/constants/theme";
import { useMeta } from "@/hooks/useMeta";
import { useSyncLabels } from "@/hooks/useOffline";
import { useServices } from "@/hooks/useServices";
import type { ServiceListItem } from "@/types/api";

const SCOPES: { value: ServiceScope; label: string }[] = [
  { value: "upcoming", label: "Upcoming" },
  { value: "past", label: "Past" },
];

const Separator = () => <View style={{ height: spacing.md }} />;

/**
 * The trainee's Services tab, in two parts: sample services they lead (the whole service day, like a technician) and
 * services where they are the co-technician (read-only). Which part a service goes in comes from the API (`myRole`).
 */
export function TraineeServicesView() {
  const router = useRouter();
  const [scope, setScope] = useState<ServiceScope>("upcoming");
  const services = useServices(scope);
  const { data: meta } = useMeta(); // loaded once here; every card gets its labels from it
  const syncLabel = useSyncLabels();
  const open = useCallback((id: string) => router.push(`/trainee/service/${id}`), [router]);

  const rows = useMemo(() => traineeServiceRows(services.items, scope, !services.hasNextPage), [services.items, scope, services.hasNextPage]);

  const renderRow = ({ item: row }: { item: TraineeRow<ServiceListItem> }) => {
    if (row.kind === "header") {
      return (
        <Text variant="title" accessibilityRole="header" style={{ marginTop: spacing.sm }}>
          {row.title}
        </Text>
      );
    }
    if (row.kind === "empty") return <Text variant="small">{row.message}</Text>;
    return <ServiceCard variant="work" service={row.item} meta={meta} syncLabel={syncLabel(row.item.id)} onOpen={open} />;
  };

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
            data={rows}
            keyExtractor={(row) => row.key}
            renderItem={renderRow}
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
            ListFooterComponent={services.isFetchingNextPage ? <Loading label="Loading more…" /> : undefined}
          />
        </>
      )}
    </Screen>
  );
}
