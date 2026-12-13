import { RoleTabs, type TabDef } from "@/components/RoleTabs";

const tabs: TabDef[] = [
    { name: "index", title: "Today", icon: "today-outline", iconActive: "today" },
    { name: "services", title: "Services", icon: "list-outline", iconActive: "list" },
    { name: "payments", title: "Payouts", icon: "wallet-outline", iconActive: "wallet" },
    { name: "profile", title: "Profile", icon: "person-outline", iconActive: "person" },
];

export default function TechnicianTabs() {
  return <RoleTabs tabs={tabs} />;
}
