import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs } from "expo-router";
import type { ComponentProps } from "react";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { colors, fontSize } from "@/constants/theme";

type IconName = ComponentProps<typeof Ionicons>["name"];

export interface TabDef {
  /** Route file name inside (tabs), e.g. "index" or "book". */
  name: string;
  /** The word shown under the icon and in the header. */
  title: string;
  icon: IconName;
  iconActive: IconName;
}

/** Bottom tabs with brand colours; every tab shows its name in words. */
export function RoleTabs({ tabs }: { tabs: TabDef[] }) {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.paper },
        headerTintColor: colors.ink,
        headerTitleStyle: { fontWeight: "700" },
        headerRight: () => <NotificationBell />,
        tabBarActiveTintColor: colors.ink,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.white, borderTopColor: colors.lightSage },
        tabBarLabelStyle: { fontSize: fontSize.small },
      }}
    >
      {tabs.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarIcon: ({ color, size, focused }) => (
              <Ionicons name={focused ? tab.iconActive : tab.icon} size={size} color={String(color)} />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
