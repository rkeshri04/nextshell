import { Link } from "@nextshell/web";
import { notFound } from "next/navigation";
import { getOrder, orders } from "../../../lib/orders";
import { RefreshOrders } from "../refresh-orders";
import { BackButton } from "./back-button";
import { OrderHeader } from "./order-header";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const order = await getOrder((await params).id);
  if (!order) notFound();
  return (
    <main>
      <OrderHeader id={order.id} nextId={orders[orders.indexOf(order) + 1]?.id} />
      <RefreshOrders />
      <div className="detail">
        <h1>{order.customer}</h1>
        <p className="muted">
          Order #{order.id} · {order.status}
        </p>
        <h2>{order.total}</h2>
      </div>
      <ul className="list">
        {order.items.map((item) => (
          <li className="row" key={item}>
            {item}
          </li>
        ))}
      </ul>
      <Link className="row browser-only" href={`/orders/${order.id}/edit`}>
        Edit order
      </Link>
      <BackButton />
    </main>
  );
}
