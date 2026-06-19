import { api } from "./client";

export const ordersApi = {
  list: () => api.get("/orders"),
  get: (id) => api.get(`/orders/${id}`),
  create: (data) => api.post("/orders", data),
  cancel: (id) => api.delete(`/orders/${id}`),
};
