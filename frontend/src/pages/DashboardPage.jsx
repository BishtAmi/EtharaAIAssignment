import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { productsApi } from "../api/products";
import { customersApi } from "../api/customers";
import { ordersApi } from "../api/orders";
import { useToast } from "../context/ToastContext";
import Spinner from "../components/Spinner";
import EmptyState from "../components/EmptyState";
import StockBar from "../components/StockBar";

const LOW_STOCK_THRESHOLD = 10;

export default function DashboardPage() {
  const toast = useToast();
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const [p, c, o] = await Promise.all([
          productsApi.list(),
          customersApi.list(),
          ordersApi.list(),
        ]);
        setProducts(p);
        setCustomers(c);
        setOrders(o);
      } catch (err) {
        toast.error(err.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const lowStockProducts = useMemo(
    () =>
      products
        .filter((p) => p.quantity_in_stock <= LOW_STOCK_THRESHOLD)
        .sort((a, b) => a.quantity_in_stock - b.quantity_in_stock),
    [products]
  );

  const activeOrders = orders.filter((o) => o.status !== "cancelled");
  const revenue = activeOrders.reduce((sum, o) => sum + Number(o.total_amount), 0);

  if (loading) {
    return (
      <div className="page">
        <Spinner label="Loading dashboard…" />
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Dashboard</h1>
          <p className="page-subtitle">A snapshot of your inventory and order activity.</p>
        </div>
      </div>

      <div className="stat-grid">
        <StatCard label="Total products" value={products.length} to="/products" />
        <StatCard label="Total customers" value={customers.length} to="/customers" />
        <StatCard label="Total orders" value={orders.length} to="/orders" />
        <StatCard
          label="Low stock products"
          value={lowStockProducts.length}
          to="/products"
          tone={lowStockProducts.length > 0 ? "warning" : "default"}
        />
      </div>

      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-header">
            <h2>Low stock products</h2>
            <span className="panel-subtitle">At or below {LOW_STOCK_THRESHOLD} units</span>
          </div>
          {lowStockProducts.length === 0 ? (
            <EmptyState
              title="All stocked up"
              message="No products are running low right now."
            />
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>SKU</th>
                  <th>Stock</th>
                </tr>
              </thead>
              <tbody>
                {lowStockProducts.slice(0, 8).map((p) => (
                  <tr key={p.id}>
                    <td className="cell-strong">{p.name}</td>
                    <td className="cell-mono">{p.sku}</td>
                    <td>
                      <StockBar quantity={p.quantity_in_stock} lowStockThreshold={LOW_STOCK_THRESHOLD} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="panel">
          <div className="panel-header">
            <h2>Recent orders</h2>
            <span className="panel-subtitle">Across all customers</span>
          </div>
          {orders.length === 0 ? (
            <EmptyState title="No orders yet" message="Orders you create will show up here." />
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th className="num-col">Total</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {orders
                  .slice()
                  .sort((a, b) => b.id - a.id)
                  .slice(0, 8)
                  .map((o) => (
                    <tr key={o.id}>
                      <td className="cell-mono cell-strong">
                        <Link to="/orders" className="table-link">
                          #{o.id}
                        </Link>
                      </td>
                      <td className="num-col cell-mono">${Number(o.total_amount).toFixed(2)}</td>
                      <td>
                        <span className={`badge badge-${o.status === "cancelled" ? "cancelled" : "confirmed"}`}>
                          {o.status}
                        </span>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
          <div className="panel-footer-stat">
            <span>Revenue from active orders</span>
            <strong className="cell-mono">${revenue.toFixed(2)}</strong>
          </div>
        </section>
      </div>
    </div>
  );
}

function StatCard({ label, value, to, tone = "default" }) {
  return (
    <Link to={to} className={`stat-card stat-card-${tone}`}>
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </Link>
  );
}
