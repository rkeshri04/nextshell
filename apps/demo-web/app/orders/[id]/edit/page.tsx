import { notFound } from "next/navigation";
import { getOrder } from "../../../../lib/orders";
import { OrderForm } from "../../order-form";

export default async function EditOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const order = await getOrder((await params).id);
  if (!order) notFound();
  return <OrderForm order={order} />;
}
