import { useEffect, useState } from "react";
import { customersApi } from "../api/customers";
import { useToast } from "../context/ToastContext";
import { mapFieldErrors } from "../utils/fieldErrors";
import Modal from "../components/Modal";
import ConfirmDialog from "../components/ConfirmDialog";
import FormField from "../components/FormField";
import EmptyState from "../components/EmptyState";
import Spinner from "../components/Spinner";

const emptyForm = { full_name: "", email: "", phone_number: "" };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function CustomersPage() {
  const toast = useToast();
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  async function loadCustomers() {
    setLoading(true);
    try {
      const data = await customersApi.list();
      setCustomers(data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCustomers();
  }, []);

  function openAddModal() {
    setForm(emptyForm);
    setFieldErrors({});
    setModalOpen(true);
  }

  function validate() {
    const errors = {};
    if (!form.full_name.trim()) errors.full_name = "Full name is required.";
    if (!form.email.trim()) {
      errors.email = "Email is required.";
    } else if (!EMAIL_RE.test(form.email.trim())) {
      errors.email = "Enter a valid email address.";
    }
    if (!form.phone_number.trim()) errors.phone_number = "Phone number is required.";
    return errors;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const payload = {
      full_name: form.full_name.trim(),
      email: form.email.trim(),
      phone_number: form.phone_number.trim(),
    };

    setSaving(true);
    try {
      await customersApi.create(payload);
      toast.success(`"${payload.full_name}" was added.`);
      setModalOpen(false);
      await loadCustomers();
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
      await customersApi.remove(deleteTarget.id);
      toast.success(`"${deleteTarget.full_name}" was deleted.`);
      setDeleteTarget(null);
      await loadCustomers();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleting(false);
    }
  }

  const filtered = customers.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return c.full_name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q);
  });

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Customers</h1>
          <p className="page-subtitle">Everyone who's placed or might place an order.</p>
        </div>
        <button className="btn btn-primary" onClick={openAddModal}>
          + Add customer
        </button>
      </div>

      <div className="toolbar">
        <input
          type="text"
          placeholder="Search by name or email…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="search-input"
        />
      </div>

      {loading ? (
        <Spinner label="Loading customers…" />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={customers.length === 0 ? "No customers yet" : "No matches"}
          message={
            customers.length === 0
              ? "Add a customer before creating their first order."
              : "Try a different search term."
          }
          action={
            customers.length === 0 ? (
              <button className="btn btn-primary" onClick={openAddModal}>
                + Add customer
              </button>
            ) : null
          }
        />
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Full name</th>
                <th>Email</th>
                <th>Phone</th>
                <th aria-label="Actions"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.id}>
                  <td className="cell-strong">{c.full_name}</td>
                  <td className="cell-mono">{c.email}</td>
                  <td className="cell-mono">{c.phone_number}</td>
                  <td className="actions-col">
                    <button className="btn-link btn-link-danger" onClick={() => setDeleteTarget(c)}>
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
        <Modal title="Add customer" onClose={() => setModalOpen(false)}>
          <form onSubmit={handleSubmit}>
            <FormField label="Full name" name="full_name" error={fieldErrors.full_name} required>
              <input
                id="full_name"
                type="text"
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                autoFocus
              />
            </FormField>
            <FormField label="Email address" name="email" error={fieldErrors.email} required hint="Must be unique across all customers.">
              <input
                id="email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </FormField>
            <FormField label="Phone number" name="phone_number" error={fieldErrors.phone_number} required>
              <input
                id="phone_number"
                type="tel"
                value={form.phone_number}
                onChange={(e) => setForm({ ...form, phone_number: e.target.value })}
              />
            </FormField>
            <div className="form-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setModalOpen(false)} disabled={saving}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? "Saving…" : "Add customer"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Delete customer"
          message={`Delete "${deleteTarget.full_name}"? This can't be undone, and will fail if they have existing orders.`}
          confirmLabel="Delete"
          busy={deleting}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
