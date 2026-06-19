import { useEffect, useMemo, useState } from "react";
import { ordersApi } from "../api/orders";
import { customersApi } from "../api/customers";
import { productsApi } from "../api/products";
import { useToast } from "../context/ToastContext";
import Modal from "../components/Modal";
import ConfirmDialog from "../components/ConfirmDialog";
import FormField from "../components/FormField";
import StatusBadge from "../components/StatusBadge";
import EmptyState from "../components/EmptyState";
import Spinner from "../components/Spinner";

function newLineItem() {
  return { key: crypto.randomUUID(), product_id: "", quantity: "1" };
}

export default function OrdersPage() {
  const toast = useToast();
  const [orders, setOrders] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [lineItems, setLineItems] = useState([newLineItem()]);
  const [formError, setFormError] = useState("");
  const [creating, setCreating] = useState(false);

  const [viewOrder, setViewOrder] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  async function loadAll() {
    setLoading(true);
    try {
      const [ordersData, customersData, productsData] = await Promise.all([
        ordersApi.list(),
        customersApi.list(),
        productsApi.list(),
      ]);
      setOrders(ordersData);
      setCustomers(customersData);
      setProducts(productsData);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  const productById = useMemo(() => {
    const map = {};
    for (const p of products) map[p.id] = p;
    return map;
  }, [products]);

  const customerById = useMemo(() => {
    const map = {};
    for (const c of customers) map[c.id] = c;
    return map;
  }, [customers]);

  function openCreateModal() {
    setCustomerId("");
    setLineItems([newLineItem()]);
    setFormError("");
    setCreateOpen(true);
  }

  function updateLineItem(key, patch) {
    setLineItems((items) => items.map((it) => (it.key === key ? { ...it, ...patch } : it)));
  }

  function addLineItem() {
    setLineItems((items) => [...items, newLineItem()]);
  }

  function removeLineItem(key) {
    setLineItems((items) => (items.length > 1 ? items.filter((it) => it.key !== key) : items));
  }

  const estimatedTotal = useMemo(() => {
    return lineItems.reduce((sum, item) => {
      const product = productById[Number(item.product_id)];
      const qty = Number(item.quantity);
      if (!product || !qty || qty <= 0) return sum;
      return sum + Number(product.price) * qty;
    }, 0);
  }, [lineItems, productById]);

  async function handleCreateOrder(e) {
    e.preventDefault();
    setFormError("");

    if (!customerId) {
      setFormError("Select a customer.");
      return;
    }
    const cleanedItems = lineItems
      .filter((it) => it.product_id)
      .map((it) => ({ product_id: Number(it.product_id), quantity: Number(it.quantity) }));

    if (cleanedItems.length === 0) {
      setFormError("Add at least one product to the order.");
      return;
    }
    for (const it of cleanedItems) {
      if (!it.quantity || it.quantity <= 0 || !Number.isInteger(it.quantity)) {
        setFormError("Each line item needs a quantity of at least 1.");
        return;
      }
    }

    setCreating(true);
    try {
      const order = await ordersApi.create({ customer_id: Number(customerId), items: cleanedItems });
      toast.success(`Order #${order.id} created — $${Number(order.total_amount).toFixed(2)}.`);
      setCreateOpen(false);
      await loadAll();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setCreating(false);
    }
  }

  async function handleCancelOrder() {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await ordersApi.cancel(cancelTarget.id);
      toast.success(`Order #${cancelTarget.id} was cancelled and stock restored.`);
      setCancelTarget(null);
      setViewOrder(null);
      await loadAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setCancelling(false);
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Orders</h1>
          <p className="page-subtitle">Create orders and track fulfillment.</p>
        </div>
        <button className="btn btn-primary" onClick={openCreateModal}>
          + New order
        </button>
      </div>

      {loading ? (
        <Spinner label="Loading orders…" />
      ) : orders.length === 0 ? (
        <EmptyState
          title="No orders yet"
          message="Create your first order once you have products and customers set up."
          action={
            <button className="btn btn-primary" onClick={openCreateModal}>
              + New order
            </button>
          }
        />
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Items</th>
                <th className="num-col">Total</th>
                <th>Status</th>
                <th aria-label="Actions"></th>
              </tr>
            </thead>
            <tbody>
              {orders
                .slice()
                .sort((a, b) => b.id - a.id)
                .map((o) => (
                  <tr key={o.id}>
                    <td className="cell-mono cell-strong">#{o.id}</td>
                    <td>{customerById[o.customer_id]?.full_name || `Customer #${o.customer_id}`}</td>
                    <td>{o.items.length} item{o.items.length !== 1 ? "s" : ""}</td>
                    <td className="num-col cell-mono">${Number(o.total_amount).toFixed(2)}</td>
                    <td>
                      <StatusBadge status={o.status} />
                    </td>
                    <td className="actions-col">
                      <button className="btn-link" onClick={() => setViewOrder(o)}>
                        View
                      </button>
                      {o.status !== "cancelled" && (
                        <button className="btn-link btn-link-danger" onClick={() => setCancelTarget(o)}>
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}

      {createOpen && (
        <Modal title="New order" onClose={() => setCreateOpen(false)} width={620}>
          <form onSubmit={handleCreateOrder}>
            <FormField label="Customer" name="customer_id" required>
              <select id="customer_id" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">Select a customer…</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name} ({c.email})
                  </option>
                ))}
              </select>
            </FormField>

            <div className="line-items">
              <div className="line-items-header">
                <span>Product</span>
                <span>Quantity</span>
                <span aria-hidden="true"></span>
              </div>
              {lineItems.map((item) => {
                const product = productById[Number(item.product_id)];
                return (
                  <div className="line-item-row" key={item.key}>
                    <select
                      value={item.product_id}
                      onChange={(e) => updateLineItem(item.key, { product_id: e.target.value })}
                    >
                      <option value="">Select a product…</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} — ${Number(p.price).toFixed(2)} ({p.quantity_in_stock} in stock)
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={item.quantity}
                      onChange={(e) => updateLineItem(item.key, { quantity: e.target.value })}
                    />
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => removeLineItem(item.key)}
                      disabled={lineItems.length === 1}
                      aria-label="Remove line item"
                    >
                      ×
                    </button>
                    {product && Number(item.quantity) > product.quantity_in_stock && (
                      <span className="field-error line-item-warning">
                        Only {product.quantity_in_stock} in stock.
                      </span>
                    )}
                  </div>
                );
              })}
              <button type="button" className="btn-link" onClick={addLineItem}>
                + Add another product
              </button>
            </div>

            <div className="order-total-row">
              <span>Estimated total</span>
              <strong className="cell-mono">${estimatedTotal.toFixed(2)}</strong>
            </div>

            {formError && <p className="field-error form-level-error">{formError}</p>}

            <div className="form-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setCreateOpen(false)} disabled={creating}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={creating}>
                {creating ? "Placing order…" : "Place order"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {viewOrder && (
        <Modal title={`Order #${viewOrder.id}`} onClose={() => setViewOrder(null)} width={560}>
          <div className="order-detail">
            <div className="order-detail-meta">
              <div>
                <span className="meta-label">Customer</span>
                <span>{customerById[viewOrder.customer_id]?.full_name || `Customer #${viewOrder.customer_id}`}</span>
              </div>
              <div>
                <span className="meta-label">Status</span>
                <StatusBadge status={viewOrder.status} />
              </div>
              <div>
                <span className="meta-label">Placed</span>
                <span>{new Date(viewOrder.created_at).toLocaleString()}</span>
              </div>
            </div>

            <table className="data-table order-items-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th className="num-col">Qty</th>
                  <th className="num-col">Unit price</th>
                  <th className="num-col">Line total</th>
                </tr>
              </thead>
              <tbody>
                {viewOrder.items.map((item) => (
                  <tr key={item.id}>
                    <td>{productById[item.product_id]?.name || `Product #${item.product_id}`}</td>
                    <td className="num-col cell-mono">{item.quantity}</td>
                    <td className="num-col cell-mono">${Number(item.unit_price).toFixed(2)}</td>
                    <td className="num-col cell-mono">${Number(item.line_total).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="order-total-row">
              <span>Order total</span>
              <strong className="cell-mono">${Number(viewOrder.total_amount).toFixed(2)}</strong>
            </div>

            <div className="form-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setViewOrder(null)}>
                Close
              </button>
              {viewOrder.status !== "cancelled" && (
                <button type="button" className="btn btn-danger" onClick={() => setCancelTarget(viewOrder)}>
                  Cancel order
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}

      {cancelTarget && (
        <ConfirmDialog
          title="Cancel order"
          message={`Cancel order #${cancelTarget.id}? This will restore the reserved stock for all items in this order.`}
          confirmLabel="Cancel order"
          busy={cancelling}
          onConfirm={handleCancelOrder}
          onCancel={() => setCancelTarget(null)}
        />
      )}
    </div>
  );
}
