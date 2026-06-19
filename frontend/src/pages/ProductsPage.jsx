import { useEffect, useState } from "react";
import { productsApi } from "../api/products";
import { useToast } from "../context/ToastContext";
import { mapFieldErrors } from "../utils/fieldErrors";
import Modal from "../components/Modal";
import ConfirmDialog from "../components/ConfirmDialog";
import FormField from "../components/FormField";
import StockBar from "../components/StockBar";
import EmptyState from "../components/EmptyState";
import Spinner from "../components/Spinner";

const LOW_STOCK_THRESHOLD = 10;

const emptyForm = { name: "", sku: "", price: "", quantity_in_stock: "" };

export default function ProductsPage() {
  const toast = useToast();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null); // product being edited, or null for "add"
  const [form, setForm] = useState(emptyForm);
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  async function loadProducts() {
    setLoading(true);
    try {
      const data = await productsApi.list();
      setProducts(data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProducts();
  }, []);

  function openAddModal() {
    setEditing(null);
    setForm(emptyForm);
    setFieldErrors({});
    setModalOpen(true);
  }

  function openEditModal(product) {
    setEditing(product);
    setForm({
      name: product.name,
      sku: product.sku,
      price: String(product.price),
      quantity_in_stock: String(product.quantity_in_stock),
    });
    setFieldErrors({});
    setModalOpen(true);
  }

  function validate() {
    const errors = {};
    if (!form.name.trim()) errors.name = "Product name is required.";
    if (!form.sku.trim()) errors.sku = "SKU is required.";
    if (form.price === "" || isNaN(Number(form.price)) || Number(form.price) < 0) {
      errors.price = "Price must be a number ≥ 0.";
    }
    if (
      form.quantity_in_stock === "" ||
      isNaN(Number(form.quantity_in_stock)) ||
      !Number.isInteger(Number(form.quantity_in_stock)) ||
      Number(form.quantity_in_stock) < 0
    ) {
      errors.quantity_in_stock = "Quantity must be a whole number ≥ 0.";
    }
    return errors;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const payload = {
      name: form.name.trim(),
      sku: form.sku.trim(),
      price: Number(form.price),
      quantity_in_stock: Number(form.quantity_in_stock),
    };

    setSaving(true);
    try {
      if (editing) {
        await productsApi.update(editing.id, payload);
        toast.success(`"${payload.name}" was updated.`);
      } else {
        await productsApi.create(payload);
        toast.success(`"${payload.name}" was added.`);
      }
      setModalOpen(false);
      await loadProducts();
    } catch (err) {
      if (err.status === 422) {
        setFieldErrors(mapFieldErrors(err.fieldErrors));
      } else {
        toast.error(err.message);
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await productsApi.remove(deleteTarget.id);
      toast.success(`"${deleteTarget.name}" was deleted.`);
      setDeleteTarget(null);
      await loadProducts();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleting(false);
    }
  }

  const filtered = products.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
  });

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Products</h1>
          <p className="page-subtitle">Manage your catalog and stock levels.</p>
        </div>
        <button className="btn btn-primary" onClick={openAddModal}>
          + Add product
        </button>
      </div>

      <div className="toolbar">
        <input
          type="text"
          placeholder="Search by name or SKU…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="search-input"
        />
      </div>

      {loading ? (
        <Spinner label="Loading products…" />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={products.length === 0 ? "No products yet" : "No matches"}
          message={
            products.length === 0
              ? "Add your first product to start tracking inventory."
              : "Try a different search term."
          }
          action={
            products.length === 0 ? (
              <button className="btn btn-primary" onClick={openAddModal}>
                + Add product
              </button>
            ) : null
          }
        />
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>SKU</th>
                <th className="num-col">Price</th>
                <th>Stock</th>
                <th aria-label="Actions"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id}>
                  <td className="cell-strong">{p.name}</td>
                  <td className="cell-mono">{p.sku}</td>
                  <td className="num-col cell-mono">${Number(p.price).toFixed(2)}</td>
                  <td>
                    <StockBar quantity={p.quantity_in_stock} lowStockThreshold={LOW_STOCK_THRESHOLD} />
                  </td>
                  <td className="actions-col">
                    <button className="btn-link" onClick={() => openEditModal(p)}>
                      Edit
                    </button>
                    <button className="btn-link btn-link-danger" onClick={() => setDeleteTarget(p)}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modalOpen && (
        <Modal title={editing ? "Edit product" : "Add product"} onClose={() => setModalOpen(false)}>
          <form onSubmit={handleSubmit}>
            <FormField label="Product name" name="name" error={fieldErrors.name} required>
              <input
                id="name"
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                autoFocus
              />
            </FormField>
            <FormField label="SKU / code" name="sku" error={fieldErrors.sku} required hint="Must be unique across all products.">
              <input
                id="sku"
                type="text"
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
              />
            </FormField>
            <div className="form-row">
              <FormField label="Price ($)" name="price" error={fieldErrors.price} required>
                <input
                  id="price"
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                />
              </FormField>
              <FormField label="Quantity in stock" name="quantity_in_stock" error={fieldErrors.quantity_in_stock} required>
                <input
                  id="quantity_in_stock"
                  type="number"
                  step="1"
                  min="0"
                  value={form.quantity_in_stock}
                  onChange={(e) => setForm({ ...form, quantity_in_stock: e.target.value })}
                />
              </FormField>
            </div>
            <div className="form-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setModalOpen(false)} disabled={saving}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? "Saving…" : editing ? "Save changes" : "Add product"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Delete product"
          message={`Delete "${deleteTarget.name}"? This can't be undone, and will fail if it's referenced by existing orders.`}
          confirmLabel="Delete"
          busy={deleting}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
