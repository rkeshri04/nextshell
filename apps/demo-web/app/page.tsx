import { Link } from "@nextshell/web";
import { orders } from "../lib/orders";

export default function OrdersPage() {
  return (
    <main>
      <nav>
        <h1>Orders</h1>
      </nav>
      <ul className="list">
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
