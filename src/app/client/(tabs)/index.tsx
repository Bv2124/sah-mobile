import { useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import type { ServiceScope } from "@/api/services";
import { errorMessage } from "@/api/errors";
import { ServiceCard } from "@/components/service/ServiceCard";
import { EmptyState, ErrorState, Loading, Screen, SkeletonList, SegmentedControl, Text } from "@/components/ui";
import { colors, spacing } from "@/constants/theme";
import { useMeta } from "@/hooks/useMeta";
import { useServices } from "@/hooks/useServices";

const SCOPES: { value: ServiceScope; label: string }[] = [
  { value: "upcoming", label: "Upcoming" },
  { value: "past", label: "Past" },
];

/** "My services": upcoming and past bookings. */
export default function ClientHome() {
  const router = useRouter();
  const [scope, setScope] = useState<ServiceScope>("upcoming");
  const services = useServices(scope);
  const { data: meta } = useMeta(); // loaded once here (the booking form needs it too); every card gets its labels from it
  const open = useCallback((id: string) => router.push(`/client/service/${id}`), [router]);

  return (
    <Screen scroll={false} edges={["left", "right"]}>
      <SegmentedControl options={SCOPES} value={scope} onChange={setScope} />
      {services.isPending ? (
        <SkeletonList label="Loading your services…" />
      ) : services.isError && services.data === undefined ? (
        <ErrorState message={errorMessage(services.error)} onRetry={() => void services.refetch()} />
      ) : (
        <>
        {services.isError ? <Text variant="error">{errorMessage(services.error) + " Pull down to try again."}</Text> : null}
        <FlatList
          data={services.items}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <ServiceCard service={item} meta={meta} onOpen={open} />}
          ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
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
                message="Book a service and it will appear here."
                actionLabel="Book a service"
                onAction={() => router.push("/client/book")}
              />
            ) : (
              <EmptyState art="hourglass" title="No past services yet" message="Completed and cancelled services will appear here." />
            )
          }
          ListFooterComponent={services.isFetchingNextPage ? <Loading label="Loading more…" /> : undefined}
        />
        </>
      )}
    </Screen>
  );
}
