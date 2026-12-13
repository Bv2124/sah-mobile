import { useLocalSearchParams } from "expo-router";
import { PayScreen } from "@/components/pay/PayScreen";

/** Pay for one service (Razorpay Checkout, test mode). Reached from the service screen and from the Payments tab. */
export default function PayRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PayScreen serviceId={id ?? ""} />;
}
