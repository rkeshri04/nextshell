import { notFound } from "next/navigation";
import { getOrder } from "../../../lib/orders";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const order = await getOrder((await params).id);
  if (!order) notFound();
  return (
    <main>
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
    </main>
  );
}
