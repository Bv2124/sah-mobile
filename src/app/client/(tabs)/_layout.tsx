import { RoleTabs, type TabDef } from "@/components/RoleTabs";

const tabs: TabDef[] = [
    { name: "index", title: "Home", icon: "home-outline", iconActive: "home" },
    { name: "book", title: "Book", icon: "calendar-outline", iconActive: "calendar" },
    { name: "payments", title: "Payments", icon: "card-outline", iconActive: "card" },
    { name: "profile", title: "Profile", icon: "person-outline", iconActive: "person" },
];

export default function ClientTabs() {
  return <RoleTabs tabs={tabs} />;
}
