import { Link, NativeSession } from "@nextshell/web";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { orders } from "../lib/orders";
import { isSignedIn } from "../lib/session";
import { ListHeader } from "./list-header";
import { RefreshOrders } from "./orders/refresh-orders";

export default async function OrdersPage() {
  await connection(); // Orders can change, so this page isn't built in advance.
  if (!(await isSignedIn())) redirect("/login");
  return (
    <main>
      <NativeSession signedIn />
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
