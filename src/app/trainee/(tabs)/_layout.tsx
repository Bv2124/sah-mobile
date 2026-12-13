import { RoleTabs, type TabDef } from "@/components/RoleTabs";

const tabs: TabDef[] = [
    { name: "index", title: "Training", icon: "school-outline", iconActive: "school" },
    { name: "services", title: "Services", icon: "list-outline", iconActive: "list" },
    { name: "profile", title: "Profile", icon: "person-outline", iconActive: "person" },
];

export default function TraineeTabs() {
  return <RoleTabs tabs={tabs} />;
}
