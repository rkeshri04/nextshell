import { Link } from "@nextshell/web";
import { connection } from "next/server";
import { orders } from "../lib/orders";
import { ListHeader } from "./list-header";
import { RefreshOrders } from "./orders/refresh-orders";

export default async function OrdersPage() {
  await connection(); // Orders can change, so this page isn't built in advance.
  return (
    <main>
      <ListHeader />
      <RefreshOrders />
      <ul className="list">
        <li className="browser-only">
          <Link className="row" href="/orders/new">
            New order
          </Link>
        </li>
        {orders.map((order) => (
          <li key={order.id}>
            <Link className="row" href={`/orders/${order.id}`} nativeTitle={`Order ${order.id}`}>
              <span>
                {order.customer}
                <span className="muted"> #{order.id}</span>
              </span>
              <span className="muted">{order.total}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
